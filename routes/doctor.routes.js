const express = require('express');
const router = express.Router();
const pool = require('../db');
const { authenticateToken, checkRole } = require('../auth.middleware');

// Защищаем все маршруты в этом файле (доступны только админу)
router.use(authenticateToken, checkRole(['admin'])); 


// GET /api/doctors: Получение списка врачей 

router.get('/', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT id, full_name, specialization, phone, email, is_active FROM doctors');
        res.json(rows);
    } catch (err) {
        console.error('Ошибка загрузки списка врачей:', err);
        res.status(500).json({ error: 'Ошибка сервера при получении списка врачей' });
    }
});


//  POST /api/doctors: Добавление нового врача 

router.post('/', async (req, res) => {
    const { full_name, specialization, phone, email } = req.body;

    try {
        const [result] = await pool.query(
            'INSERT INTO doctors (full_name, specialization, phone, email, is_active) VALUES (?, ?, ?, ?, 1)',
            [full_name, specialization, phone, email]
        );

        res.status(201).json({ 
            id: result.insertId, 
            success: true, 
            message: 'Врач успешно добавлен' 
        });
    } catch (err) {
        console.error('Ошибка добавления врача:', err); 
        res.status(500).json({ error: 'Ошибка сервера при добавлении врача.' });
    }
});


// PUT /api/doctors/:id: Обновление данных врача 

router.put('/:id', async (req, res) => {
    const { id } = req.params;
    
    const { full_name, specialization, phone, email, is_active } = req.body; 

    const updates = [];
    const values = [];

    // Динамически добавляем поля ТОЛЬКО если они присутствуют
    if (full_name !== undefined) {
        updates.push('full_name = ?');
        values.push(full_name);
    }
    if (specialization !== undefined) {
        updates.push('specialization = ?');
        values.push(specialization);
    }
    if (phone !== undefined) {
        updates.push('phone = ?');
        values.push(phone);
    }
    if (email !== undefined) {
        updates.push('email = ?');
        values.push(email);
    }
    
    // is_active ОБЯЗАТЕЛЬНО проверяется и обрабатывается
    if (is_active !== undefined) { 
        updates.push('is_active = ?');
        values.push(is_active ? 1 : 0); 
    }

    if (updates.length === 0) {
        return res.status(400).json({ error: 'Нет данных для обновления.' });
    }

    values.push(id); 

    try {
        const [result] = await pool.query(
            `UPDATE doctors SET ${updates.join(', ')} WHERE id = ?`,
            values
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Врач не найден или нет изменений' });
        }
        
        // Формируем сообщение для клиента
        let actionMessage = 'обновлен';
        if (updates.length === 1 && updates[0].startsWith('is_active')) {
            // Отдельный случай, когда меняется только статус
            actionMessage = is_active == 1 ? 'активирован' : 'деактивирован';
        }
        
        res.json({ success: true, message: `Врач успешно ${actionMessage}` });

    } catch (err) {
        console.error('Ошибка обновления данных врача (SQL):', err);
        res.status(500).json({ error: 'Ошибка обновления данных врача' });
    }
});


//  DELETE /api/doctors/:id: Деактивация (is_active = 0) 

router.delete('/:id', async (req, res) => {
    const { id } = req.params; 

    try {
        // Мягкое удаление, устанавливаем is_active = 0
        const [result] = await pool.query('UPDATE doctors SET is_active = 0 WHERE id = ?', [id]);
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Врач не найден или уже деактивирован.' });
        }

        res.json({ success: true, message: 'Врач успешно деактивирован.' });
    } catch (err) {
        console.error('Ошибка деактивации врача (DELETE):', err);
        res.status(500).json({ error: 'Ошибка сервера при деактивации врача' });
    }
});

module.exports = router;