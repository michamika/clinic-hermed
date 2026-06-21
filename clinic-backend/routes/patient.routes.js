const express = require('express');

const router = express.Router();

const pool = require('../db');

const { authenticateToken, checkRole } = require('../auth.middleware');



// Все маршруты в этом файле должны быть доступны только после аутентификации.

router.use(authenticateToken);



//  GET /api/patient/me: Получение личных данных пациента


router.get('/me', async (req, res) => {

    // req.user.userId содержит ID пользователя (из таблицы users) из JWT-токена

    const userId = req.user.userId;



    try {

        // Находим email пользователя по его user_id

        const [userResult] = await pool.query('SELECT email, role FROM users WHERE id = ?', [userId]);

        if (userResult.length === 0 || userResult[0].role !== 'patient') {

            return res.status(404).json({ error: 'Пользователь или не пациент не найден.' });

        }

        const email = userResult[0].email; 



        // Используем email для поиска данных в таблице patients

        const [patientResult] = await pool.query('SELECT id, full_name, phone, dob, gender FROM patients WHERE email = ?', [email]);

       

        if (patientResult.length === 0) {

            return res.status(404).json({ error: 'Данные пациента не найдены.' });

        }



        // Возвращаем данные

        const patientData = patientResult[0];



        res.json({

            user_id: userId,

            email: email,

            id: patientData.id,

            full_name: patientData.full_name,

            phone: patientData.phone,

            dob: patientData.dob, 

            gender: patientData.gender,

        });



    } catch (err) {

        console.error('Ошибка получения данных пациента:', err);

        res.status(500).json({ error: 'Ошибка сервера.' });

    }

});





// PUT /api/patient/me: Обновление личных данных пациента 

router.put('/me', async (req, res) => {

    const userId = req.user.userId;

    const { full_name, phone, dob, gender } = req.body;



    // Минимальная проверка: ФИО и телефон должны быть указаны

    if (!full_name || !phone) {

        return res.status(400).json({ error: 'Необходимо указать ФИО и телефон.' });

    }



    try {

        // Находим email пользователя и проверяем роль

        const [userResult] = await pool.query('SELECT email, role FROM users WHERE id = ?', [userId]);

        if (userResult.length === 0 || userResult[0].role !== 'patient') {

            return res.status(403).json({ error: 'Доступ запрещен. Только для пациентов.' });

        }

        const email = userResult[0].email; 



        // Обновляем данные в таблице patients по email

        const [result] = await pool.query(

            'UPDATE patients SET full_name = ?, phone = ?, dob = ?, gender = ? WHERE email = ?',

            [full_name, phone, dob, gender, email]

        );



        if (result.affectedRows === 0) {

            return res.status(404).json({ error: 'Данные пациента не найдены для обновления. Убедитесь, что запись в таблице patients существует.' });

        }



        res.json({ success: true, message: 'Данные профиля успешно обновлены.' });



    } catch (err) {

        console.error('Ошибка обновления данных пациента:', err);

        res.status(500).json({ error: 'Ошибка сервера при обновлении профиля.' });

    }

});





// GET /api/patient/myappointments: Получение списка своих записей 

router.get('/myappointments', async (req, res) => {

    const userId = req.user.userId;



    try {

        // находим ID пациента по user_id

        const [patientIdResult] = await pool.query(

            'SELECT p.id FROM patients p JOIN users u ON p.email = u.email WHERE u.id = ?',

            [userId]

        );

       

        if (patientIdResult.length === 0) {

            return res.status(404).json({ error: 'Связанный ID пациента не найден.' });

        }

       

        const patientId = patientIdResult[0].id;



        // Получаем все записи, связанные с этим patient_id

        const [appointments] = await pool.query(`

            SELECT

                a.id, a.appointment_datetime, a.status, a.notes,

                d.full_name AS doctor_name,

                d.specialization,

                s.name AS service_name,

                s.price

            FROM appointments a

            JOIN doctors d ON a.doctor_id = d.id

            JOIN services s ON a.service_id = s.id

            WHERE a.patient_id = ?

            ORDER BY a.appointment_datetime DESC

        `, [patientId]);



        res.json(appointments);



    } catch (err) {

        console.error('Ошибка получения записей пациента:', err);

        res.status(500).json({ error: 'Ошибка сервера.' });

    }

});

// GET /api/patient/medical-records - история осмотров пациента
router.get('/medical-records', async (req, res) => {
    const userId = req.user.userId;
    
    try {
        // Находим ID пациента по user_id через email
        const [patientRows] = await pool.query(
            `SELECT p.id 
             FROM patients p 
             JOIN users u ON p.email = u.email 
             WHERE u.id = ?`,
            [userId]
        );
        
        if (patientRows.length === 0) {
            return res.status(404).json({ success: false, error: 'Пациент не найден' });
        }
        
        const patientId = patientRows[0].id;
        
        // Получаем все медицинские записи пациента
        const [records] = await pool.query(
            `SELECT 
                mr.id,
                mr.complaints,
                mr.anamnesis,
                mr.past_illnesses,
                mr.allergic_history,
                mr.objective_status,
                mr.examinations,
                mr.diagnosis_code,
                mr.diagnosis_desc,
                mr.recommendations,
                mr.created_at,
                a.appointment_datetime,
                d.full_name AS doctor_name,
                d.specialization AS doctor_specialization,
                s.name AS service_name
             FROM medical_records mr
             JOIN appointments a ON mr.appointment_id = a.id
             JOIN doctors d ON mr.doctor_id = d.id
             LEFT JOIN services s ON a.service_id = s.id
             WHERE mr.patient_id = ?
             ORDER BY a.appointment_datetime DESC`,
            [patientId]
        );
        
        res.json({ success: true, records });
        
    } catch (error) {
        console.error('Ошибка получения медицинских записей:', error);
        res.status(500).json({ success: false, error: 'Ошибка загрузки истории' });
    }
});

module.exports = router;