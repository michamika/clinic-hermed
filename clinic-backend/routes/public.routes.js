const express = require('express');
const router = express.Router();
const pool = require('../db');

//  GET /api/public/doctors: Получение списка АКТИВНЫХ врачей 
router.get('/doctors', async (req, res) => {
    try {
        // Выбираем только тех, у кого is_active = 1
        const [rows] = await pool.query('SELECT id, full_name, specialization FROM doctors WHERE is_active = 1');
        res.json(rows);
    } catch (err) {
        console.error('Ошибка загрузки публичного списка врачей:', err);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

// GET /services: Получение списка активных услуг 
router.get('/services', async (req, res) => {
    try {
        // ФИЛЬТР: Выбираем только АКТИВНЫЕ услуги (is_active = 1) 
        const [rows] = await pool.query(
            'SELECT id, name, price, description FROM services WHERE is_active = 1 ORDER BY name'
        );
        res.json(rows);
    } catch (err) {
        console.error('Ошибка загрузки активных услуг:', err);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});


module.exports = router;