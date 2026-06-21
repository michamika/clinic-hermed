const express = require('express');
const router = express.Router();
const pool = require('../db');
const { authenticateToken, checkRole } = require('../auth.middleware');

router.use(authenticateToken);
router.use(checkRole(['doctor']));

// Получить ID врача по user_id
async function getDoctorId(userId) {
    const [rows] = await pool.query(
        'SELECT id FROM doctors WHERE user_id = ?',
        [userId]
    );
    return rows[0]?.id;
}

// GET /api/doctor-cabinet/appointments?date=YYYY-MM-DD
router.get('/appointments', async (req, res) => {
    try {
        const doctorId = await getDoctorId(req.user.userId);
        if (!doctorId) {
            return res.status(404).json({ success: false, error: 'Врач не найден' });
        }

        const { date } = req.query;
        if (!date) {
            return res.status(400).json({ success: false, error: 'Дата не указана' });
        }

        const startOfDay = `${date} 00:00:00`;
        const endOfDay = `${date} 23:59:59`;

        const [appointments] = await pool.query(
            `SELECT a.id, a.appointment_datetime, a.status, a.notes,
                    COALESCE(p.full_name, a.client_name) AS patient_name,
                    COALESCE(p.phone, a.client_phone) AS phone,
                    COALESCE(p.dob, a.birth_date) AS birth_date,
                    p.id AS patient_id,
                    s.name AS service_name, s.price
             FROM appointments a
             LEFT JOIN patients p ON a.patient_id = p.id
             LEFT JOIN services s ON a.service_id = s.id
             WHERE a.doctor_id = ? AND a.appointment_datetime BETWEEN ? AND ?
             ORDER BY a.appointment_datetime ASC`,
            [doctorId, startOfDay, endOfDay]
        );

        res.json({ success: true, appointments });
    } catch (error) {
        console.error('Ошибка в /appointments:', error);
        res.status(500).json({ success: false, error: 'Ошибка загрузки записей' });
    }
});

// GET /api/doctor-cabinet/appointment/:appointmentId
router.get('/appointment/:appointmentId', async (req, res) => {
    try {
        const [appointment] = await pool.query(
            `SELECT 
                a.id,
                COALESCE(p.full_name, a.client_name) AS patient_name,
                COALESCE(p.phone, a.client_phone) AS phone,
                COALESCE(p.dob, a.birth_date) AS birth_date,
                p.email AS patient_email,
                a.notes,
                a.client_name, a.client_phone, a.birth_date,
                p.id AS patient_id
             FROM appointments a
             LEFT JOIN patients p ON a.patient_id = p.id
             WHERE a.id = ?`,
            [req.params.appointmentId]
        );
        
        res.json({ success: true, appointment: appointment[0] || null });
    } catch (error) {
        console.error('Ошибка в /appointment:', error);
        res.status(500).json({ success: false, error: 'Ошибка загрузки данных пациента' });
    }
});

// GET /api/doctor-cabinet/protocol/:appointmentId
router.get('/protocol/:appointmentId', async (req, res) => {
    try {
        const doctorId = await getDoctorId(req.user.userId);
        const [records] = await pool.query(
            `SELECT * FROM medical_records 
             WHERE appointment_id = ? AND doctor_id = ?`,
            [req.params.appointmentId, doctorId]
        );
        res.json({ success: true, protocol: records[0] || null });
    } catch (error) {
        console.error('Ошибка в GET /protocol:', error);
        res.status(500).json({ success: false, error: 'Ошибка загрузки протокола' });
    }
});

// POST /api/doctor-cabinet/protocol (с автоматическим обновлением статуса)
router.post('/protocol', async (req, res) => {
    try {
        const doctorId = await getDoctorId(req.user.userId);
        const {
            appointment_id, patient_id, complaints, anamnesis, past_illnesses,
            allergic_history, objective_status, examinations, diagnosis_code,
            diagnosis_desc, recommendations
        } = req.body;

        let actualPatientId = patient_id;
        
        const [appointment] = await pool.query(
            `SELECT a.id, a.client_name, a.client_phone, a.birth_date, a.patient_id,
                    COALESCE(p.full_name, a.client_name) AS full_name,
                    p.phone, p.dob
             FROM appointments a
             LEFT JOIN patients p ON a.patient_id = p.id
             WHERE a.id = ?`,
            [appointment_id]
        );
        
        if (appointment.length === 0) {
            return res.status(404).json({ success: false, error: 'Запись не найдена' });
        }
        
        const appointmentData = appointment[0];
        
        // Создаём или находим пациента
        if (!actualPatientId || actualPatientId === 'null' || actualPatientId === 0 || actualPatientId === 'undefined') {
            let existingPatient = null;
            
            if (appointmentData.client_phone) {
                [existingPatient] = await pool.query(
                    'SELECT id FROM patients WHERE phone = ?',
                    [appointmentData.client_phone]
                );
            }
            
            if (existingPatient && existingPatient.length > 0) {
                actualPatientId = existingPatient[0].id;
            } else {
                const [result] = await pool.query(
                    `INSERT INTO patients (full_name, phone, dob, email, created_at) 
                     VALUES (?, ?, ?, ?, NOW())`,
                    [
                        appointmentData.client_name || 'Неизвестный пациент',
                        appointmentData.client_phone || null,
                        appointmentData.birth_date || null,
                        null
                    ]
                );
                actualPatientId = result.insertId;
            }
            
            await pool.query(
                'UPDATE appointments SET patient_id = ? WHERE id = ?',
                [actualPatientId, appointment_id]
            );
        } else {
            // Обновляем данные пациента, если они изменились
            const updateFields = [];
            const updateValues = [];
            
            if (appointmentData.client_phone) {
                updateFields.push('phone = ?');
                updateValues.push(appointmentData.client_phone);
            }
            if (appointmentData.birth_date) {
                updateFields.push('dob = ?');
                updateValues.push(appointmentData.birth_date);
            }
            if (appointmentData.client_name && !appointmentData.full_name) {
                updateFields.push('full_name = ?');
                updateValues.push(appointmentData.client_name);
            }
            
            if (updateFields.length > 0) {
                updateValues.push(actualPatientId);
                await pool.query(
                    `UPDATE patients SET ${updateFields.join(', ')} WHERE id = ?`,
                    updateValues
                );
            }
        }

        // Сохраняем или обновляем протокол
        const [existing] = await pool.query(
            'SELECT id FROM medical_records WHERE appointment_id = ?',
            [appointment_id]
        );

        if (existing.length > 0) {
            await pool.query(
                `UPDATE medical_records SET
                    complaints = ?, anamnesis = ?, past_illnesses = ?,
                    allergic_history = ?, objective_status = ?, examinations = ?,
                    diagnosis_code = ?, diagnosis_desc = ?, recommendations = ?,
                    updated_at = NOW()
                 WHERE appointment_id = ?`,
                [complaints, anamnesis, past_illnesses, allergic_history,
                 objective_status, examinations, diagnosis_code, diagnosis_desc,
                 recommendations, appointment_id]
            );
        } else {
            await pool.query(
                `INSERT INTO medical_records 
                 (appointment_id, patient_id, doctor_id, complaints, anamnesis,
                  past_illnesses, allergic_history, objective_status, examinations,
                  diagnosis_code, diagnosis_desc, recommendations, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
                [appointment_id, actualPatientId, doctorId, complaints, anamnesis,
                 past_illnesses, allergic_history, objective_status, examinations,
                 diagnosis_code, diagnosis_desc, recommendations]
            );
        }

        // Автоматически обновляем статус записи на "выполнена"
        await pool.query(
            `UPDATE appointments SET status = 'завершена' WHERE id = ? AND status != 'отменена'`,
            [appointment_id]
        );

        res.json({ 
            success: true, 
            message: 'Протокол сохранён, статус записи обновлён на "выполнена"',
            patient_id: actualPatientId 
        });
        
    } catch (error) {
        console.error('Ошибка в POST /protocol:', error);
        res.status(500).json({ success: false, error: 'Ошибка сохранения протокола' });
    }
});

// GET /api/doctor-cabinet/patient-history/:patientId
router.get('/patient-history/:patientId', async (req, res) => {
    try {
        const doctorId = await getDoctorId(req.user.userId);
        const [history] = await pool.query(
            `SELECT a.id as appointment_id, a.appointment_datetime,
                    mr.id as record_id, mr.diagnosis_desc, mr.recommendations,
                    mr.complaints, mr.examinations, mr.diagnosis_code,
                    s.name as service_name
             FROM appointments a
             LEFT JOIN medical_records mr ON a.id = mr.appointment_id
             LEFT JOIN services s ON a.service_id = s.id
             WHERE a.patient_id = ? AND a.doctor_id = ?
             ORDER BY a.appointment_datetime DESC`,
            [req.params.patientId, doctorId]
        );
        
        res.json({ success: true, history: history || [] });
    } catch (error) {
        console.error('Ошибка в /patient-history:', error);
        res.json({ success: true, history: [] });
    }
});

// GET /api/doctor-cabinet/icd10
router.get('/icd10', async (req, res) => {
    try {
        const [codes] = await pool.query(
            'SELECT id, code, name FROM icd10_codes ORDER BY code'
        );
        res.json({ success: true, codes: codes || [] });
    } catch (error) {
        console.error('Ошибка в /icd10:', error);
        res.json({ success: true, codes: [] });
    }
});

// GET /api/doctor-cabinet/common-diagnoses
router.get('/common-diagnoses', async (req, res) => {
    try {
        const doctorId = await getDoctorId(req.user.userId);
        const [diagnoses] = await pool.query(
            `SELECT diagnosis_desc, diagnosis_code, COUNT(*) as count
             FROM medical_records
             WHERE doctor_id = ? AND diagnosis_desc IS NOT NULL AND diagnosis_desc != ''
             GROUP BY diagnosis_desc, diagnosis_code
             ORDER BY count DESC
             LIMIT 10`,
            [doctorId]
        );
        res.json({ success: true, diagnoses: diagnoses || [] });
    } catch (error) {
        console.error('Ошибка в /common-diagnoses:', error);
        res.json({ success: true, diagnoses: [] });
    }
});

module.exports = router;