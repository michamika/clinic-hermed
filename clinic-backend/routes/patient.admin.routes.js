const express = require('express');
const router = express.Router();
const pool = require('../db');
const { authenticateToken, checkRole } = require('../auth.middleware');

// Защищаем все маршруты в этом файле: доступны только Админу/Врачу
router.use(authenticateToken, checkRole(['admin', 'doctor'])); 

// GET /api/patients: Получение списка всех пациентов (Для отображения в админ-панели)
router.get('/', async (req, res) => {
    try {
        // Запрос, который извлекает всех пациентов и их связанные данные пользователя
        const [rows] = await pool.query(`
            SELECT 
                p.id, p.full_name, p.phone, p.email, p.dob, p.gender, 
                u.id AS user_id, u.role, u.is_active AS user_active
            FROM patients p
            JOIN users u ON p.email = u.email 
            ORDER BY p.id DESC
        `);
        
        console.log('Загружено пациентов (для Админа/Врача):', rows.length); 

        res.json(rows);
    } catch (err) {
        console.error('Ошибка загрузки списка пациентов (для Админа/Врача):', err);
        res.status(500).json({ error: 'Ошибка сервера при получении списка пациентов' });
    }
});

//  PUT /api/patients/:id: Обновление данных пациента 
// (Внимание: здесь id - это ID пациента из таблицы patients)
router.put('/:id', checkRole(['admin']), async (req, res) => {
    const { id } = req.params;
    const { full_name, phone, dob, gender } = req.body;
    
    if (!full_name || !phone) {
        return res.status(400).json({ error: 'Необходимо указать имя и телефон' });
    }

    try {
        const [result] = await pool.query(
            'UPDATE patients SET full_name = ?, phone = ?, dob = ?, gender = ? WHERE id = ?',
            [full_name, phone, dob, gender, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Пациент не найден' });
        }
        res.json({ success: true, message: 'Данные пациента успешно обновлены' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка обновления данных пациента' });
    }
});

//  DELETE /api/patients/:id: Удаление (деактивация) пациента 
// (Доступно только Админу.)
router.delete('/:id', checkRole(['admin']), async (req, res) => {
    const { id } = req.params;
    let conn;
    
    try {
        conn = await pool.getConnection();
        await conn.beginTransaction();

        const [patientResult] = await conn.query('SELECT email FROM patients WHERE id = ?', [id]);
        if (patientResult.length === 0) {
            await conn.rollback();
            return res.status(404).json({ error: 'Пациент не найден' });
        }
        const email = patientResult[0].email;

        await conn.query('DELETE FROM patients WHERE id = ?', [id]);

        const [userResult] = await conn.query('DELETE FROM users WHERE email = ?', [email]);
        
        await conn.commit();

        if (userResult.affectedRows === 0) {
            return res.status(500).json({ error: 'Пациент удален, но связанный пользователь не найден в users' });
        }

        res.json({ success: true, message: 'Пациент и связанный пользователь успешно удалены' });

    } catch (err) {
        await conn.rollback();
        console.error(err);
        res.status(500).json({ error: 'Ошибка удаления пациента' });
    } finally {
        if (conn) conn.release();
    }
});

module.exports = router;