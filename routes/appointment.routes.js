const express = require('express');
const router = express.Router();
const pool = require('../db');
const { authenticateToken, checkRole } = require('../auth.middleware');
const { sendEmail, getAppointmentConfirmationTemplate } = require('../config/email');

//  POST /api/appointments/public (Для гостей)
router.post('/public', async (req, res) => {
    const { 
        client_name, birth_date, client_phone, 
        appointment_datetime, doctor_id, service_id 
    } = req.body;

    if (!client_name || !client_phone || !appointment_datetime || !doctor_id || !service_id) {
        return res.status(400).json({ success: false, message: 'Необходимо заполнить все поля записи.' });
    }

    try {
        const [result] = await pool.query(
            `INSERT INTO appointments 
            (doctor_id, service_id, client_name, client_phone, birth_date, appointment_datetime, status, patient_id) 
            VALUES (?, ?, ?, ?, ?, ?, 'запланирована', NULL)`, 
            [doctor_id, service_id, client_name, client_phone, birth_date, appointment_datetime]
        );

        // Для гостей email не отправляем (у гостя нет email в форме)
        
        res.status(201).json({ 
            success: true, 
            message: 'Ваша запись успешно создана. Ожидайте звонка для подтверждения.',
            appointmentId: result.insertId
        });
    } catch (err) {
        console.error('Ошибка при сохранении публичной записи (SQL):', err);
        res.status(500).json({ 
            success: false, 
            message: 'Ошибка сервера при сохранении записи.',
            error: err.sqlMessage || err.message
        });
    }
});


// POST /api/appointments (Для авторизованных)
router.post('/', authenticateToken, async (req, res) => {
    const { 
        doctor_id, service_id, appointment_datetime, notes,
        client_name, client_phone, birth_date, 
        patient_id: receivedPatientId 
    } = req.body;
    
    const userRole = req.user.role;
    let patientIdToUse = null;
    
    if (userRole === 'patient') {
        // Логика: Если пользователь Пациент, используем его ID из БД (через users)
        const [patientRows] = await pool.query('SELECT id FROM patients WHERE email = (SELECT email FROM users WHERE id = ?)', [req.user.userId]);
        patientIdToUse = patientRows[0]?.id;
        
        if (!patientIdToUse) {
            return res.status(400).json({ success: false, message: 'Ошибка: Ваш аккаунт не привязан к пациенту.' });
        }
    } else if (userRole === 'admin' || userRole === 'doctor') {
        // Логика: Если Администратор/Врач, он может создать запись для существующего пациента (receivedPatientId) или для гостя (null)
        patientIdToUse = receivedPatientId || null;
    }

    if (!doctor_id || !service_id || !appointment_datetime) {
        return res.status(400).json({ success: false, message: 'Необходимо указать врача, услугу и дату.' });
    }
    
    try {
        let sql, params;
        
        if (patientIdToUse) {
            // Запись для авторизованного пациента 
            sql = `INSERT INTO appointments (patient_id, doctor_id, service_id, appointment_datetime, status, notes) 
                   VALUES (?, ?, ?, ?, 'запланирована', ?)`;
            params = [patientIdToUse, doctor_id, service_id, appointment_datetime, notes || null];
            
        } else {
            // Запись для гостя, созданная админом/врачом
            if (!client_name || !client_phone) {
                return res.status(400).json({ success: false, message: 'Необходимо указать ФИО и телефон клиента.' });
            }
            
            sql = `INSERT INTO appointments 
                   (doctor_id, service_id, client_name, client_phone, birth_date, appointment_datetime, status, patient_id, notes) 
                   VALUES (?, ?, ?, ?, ?, ?, 'запланирована', NULL, ?)`;
            params = [doctor_id, service_id, client_name, client_phone, birth_date || null, appointment_datetime, notes || null];
        }
        
        const [result] = await pool.query(sql, params);

        // Отправляем email-подтверждение авторизованному пациенту
        if (patientIdToUse && userRole === 'patient') {
            try {
                // Получаем email и имя пациента
                const [patientData] = await pool.query('SELECT email, full_name FROM patients WHERE id = ?', [patientIdToUse]);
                const [doctor] = await pool.query('SELECT full_name, specialization FROM doctors WHERE id = ?', [doctor_id]);
                const [service] = await pool.query('SELECT name, price FROM services WHERE id = ?', [service_id]);
                
                if (patientData[0]?.email) {
                    const emailHtml = getAppointmentConfirmationTemplate(
                        { appointment_datetime },
                        { full_name: patientData[0].full_name },
                        doctor[0],
                        service[0]
                    );
                    
                    await sendEmail(patientData[0].email, 'Подтверждение записи в HerMed', emailHtml);
                    console.log(`Письмо-подтверждение отправлено на ${patientData[0].email}`);
                }
            } catch (emailError) {
                console.error('Ошибка отправки письма (не критично):', emailError.message);
            }
        }

        res.status(201).json({ 
            success: true, 
            message: 'Запись успешно создана.', 
            appointment_id: result.insertId 
        });

    } catch (err) {
        console.error('Ошибка создания записи (Защищенный маршрут):', err);
        res.status(500).json({ success: false, error: 'Ошибка сервера при создании записи.' });
    }
});

//  GET/PUT/DELETE (Управление расписанием) 

// GET /api/appointments/patient (Запись пациента) 
router.get('/patient', authenticateToken, async (req, res) => {
    // Проверка, что запрос делает именно пациент
    if (req.user.role !== 'patient') {
        return res.status(403).json({ error: 'Доступ запрещен. Только для пациентов.' });
    }

    try {
        // получаем ID пациента из токена.
        // req.user.userId - это ID из таблицы users.
        // нужно найти patient_id по user_id.
        const [patientRows] = await pool.query('SELECT id FROM patients WHERE email = (SELECT email FROM users WHERE id = ?)', [req.user.userId]);
        const patientId = patientRows[0]?.id;

        if (!patientId) {
            return res.status(404).json({ error: 'Профиль пациента не найден.' });
        }
        
        // SQL-запрос для получения всех записей пациента
        const [appointments] = await pool.query(
            `SELECT 
                a.id, a.appointment_datetime, a.status, a.notes,
                d.full_name AS doctor_name, 
                s.name AS service_name
             FROM appointments a
             JOIN doctors d ON a.doctor_id = d.id
             JOIN services s ON a.service_id = s.id
             WHERE a.patient_id = ?
             ORDER BY a.appointment_datetime DESC`, 
            [patientId]
        );
        
        res.json(appointments);

    } catch (error) {
        console.error("Ошибка при получении записей пациента:", error);
        res.status(500).json({ error: "Ошибка сервера при получении записей." });
    }
});


// GET: ПОЛУЧЕНИЕ ВСЕХ ЗАПИСЕЙ С ФИЛЬТРАМИ (GET /)
router.get('/', authenticateToken, checkRole(['admin', 'doctor']), async (req, res) => {
    const { date, doctorId, status } = req.query; 

    const conditions = [];
    const values = [];

    if (date) {
        conditions.push('DATE(a.appointment_datetime) = ?');
        values.push(date); 
    }
    if (doctorId) {
        conditions.push('a.doctor_id = ?');
        values.push(doctorId);
    }
    if (status) {
        conditions.push('a.status = ?');
        values.push(status);
    }
    
    const whereClause = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';

    try {
        const [appointments] = await pool.query(`
            SELECT 
                a.id, a.appointment_datetime, a.status, a.notes, 
                COALESCE(p.full_name, a.client_name) AS patient_name, 
                d.full_name AS doctor_name, 
                d.id AS doctor_id,
                s.name AS service_name,
                s.id AS service_id
            FROM appointments a
            LEFT JOIN patients p ON a.patient_id = p.id 
            JOIN doctors d ON a.doctor_id = d.id
            JOIN services s ON a.service_id = s.id
            ${whereClause} 
            ORDER BY a.appointment_datetime DESC
        `, values); 

        res.json(appointments);
    } catch (err) {
        console.error('Ошибка получения записей с фильтрами:', err);
        res.status(500).json({ error: 'Ошибка сервера.', details: err.sqlMessage || err.message });
    }
});

// GET /:id: ПОЛУЧЕНИЕ ОДНОЙ ЗАПИСИ (для формы редактирования) 
router.get('/:id', authenticateToken, checkRole(['admin', 'doctor']), async (req, res) => {
    
    const appointmentId = req.params.id;
    
    try {
        const [appointment] = await pool.query(`
            SELECT 
                a.id, 
                a.patient_id,           
                a.doctor_id,            
                a.service_id,           
                a.appointment_datetime, 
                a.status, 
                a.notes,
                COALESCE(p.full_name, a.client_name) AS patient_name, 
                d.full_name AS doctor_name 
            FROM appointments a
            LEFT JOIN patients p ON a.patient_id = p.id
            JOIN doctors d ON a.doctor_id = d.id
            WHERE a.id = ?
        `, [appointmentId]);

        if (appointment.length === 0) {
            return res.status(404).json({ success: false, error: 'Запись не найдена.' });
        }
        
        res.json(appointment[0]); 
        
    } catch (err) {
        console.error('Ошибка получения записи по ID:', err);
        res.status(500).json({ success: false, error: 'Ошибка сервера при получении данных записи.' });
    }
});

// PUT /:id: РЕДАКТИРОВАНИЕ ЗАПИСИ 
router.put('/:id', authenticateToken, checkRole(['admin', 'doctor']), async (req, res) => {
    
    const appointmentId = req.params.id;
    const { 
        doctor_id, 
        service_id, 
        appointment_datetime, 
        status, 
        notes,
    } = req.body;

    if (!doctor_id || !service_id || !appointment_datetime || !status) {
        return res.status(400).json({ success: false, error: 'Необходимо указать врача, услугу, дату и статус.' });
    }

    try {
        const [result] = await pool.query(
            `UPDATE appointments 
             SET doctor_id = ?, 
                 service_id = ?, 
                 appointment_datetime = ?, 
                 status = ?, 
                 notes = ?
             WHERE id = ?`,
            [doctor_id, service_id, appointment_datetime, status, notes || null, appointmentId]
        );
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, error: 'Запись для редактирования не найдена.' });
        }
        
        res.json({ success: true, message: 'Запись успешно обновлена.' });

    } catch (err) {
        console.error('Ошибка редактирования записи:', err);
        res.status(500).json({ success: false, error: 'Ошибка сервера при обновлении записи.' });
    }
});

// DELETE /:id: ОТМЕНА ЗАПИСИ 
router.delete('/:id', authenticateToken, async (req, res) => {

    const appointmentId = req.params.id;
    
    try {
        const [appointment] = await pool.query('SELECT patient_id FROM appointments WHERE id = ?', [appointmentId]);
        
        if (appointment.length === 0) {
            return res.status(404).json({ success: false, error: 'Запись не найдена.' });
        }
        
        // Проверка прав 
        const [patient] = await pool.query('SELECT id FROM patients WHERE email = (SELECT email FROM users WHERE id = ?)', [req.user.userId]);
        const currentPatientId = patient[0]?.id;

        const isOwner = currentPatientId && appointment[0].patient_id === currentPatientId;
        const isAdminOrDoctor = req.user.role === 'admin' || req.user.role === 'doctor';

        if (!isOwner && !isAdminOrDoctor) {
            return res.status(403).json({ success: false, error: 'У вас нет прав для отмены этой записи.' });
        }
        
        // Меняем статус на "отменена"
        await pool.query(`UPDATE appointments SET status = 'отменена' WHERE id = ? AND status != 'отменена'`, [appointmentId]);
        
        res.json({ success: true, message: 'Запись успешно отменена.' });

    } catch (err) {
        console.error('Ошибка отмены записи:', err);
        res.status(500).json({ success: false, error: 'Ошибка сервера.' });
    }
});


module.exports = router;