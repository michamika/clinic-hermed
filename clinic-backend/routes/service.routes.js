const express = require('express');
const router = express.Router();
const pool = require('../db');
const { authenticateToken, checkRole } = require('../auth.middleware');

//  ПУБЛИЧНЫЙ МАРШРУТ: GET /api/services/public 

router.get('/public', async (req, res) => {
    try {
        // ФИЛЬТР: Выбираем только АКТИВНЫЕ услуги 
        const [rows] = await pool.query(
            'SELECT id, name, price, description FROM services WHERE is_active = 1 ORDER BY name'
        );
        
        console.log('Загружено АКТИВНЫХ услуг (для Гостя):', rows.length); 

        res.json(rows);
    } catch (err) {
        console.error('Ошибка загрузки списка услуг (для Гостя):', err);
        res.status(500).json({ error: 'Ошибка сервера при получении списка услуг' });
    }
});


//  ЗАЩИТА АДМИН-МАРШРУТОВ (Все, что ниже, доступно только Админу) 
router.use(authenticateToken, checkRole(['admin'])); 



//   GET /api/services: Получение списка всех услуг (для Админа) 
router.get('/', async (req, res) => {
    try {
        // Извлекаем все поля, включая is_active, для админ-панели
        const [rows] = await pool.query('SELECT id, name, description, price, is_active FROM services');
        
        console.log('Загружено услуг (для Админа):', rows.length); 
        res.json(rows);
    } catch (err) {
        console.error('Ошибка загрузки списка услуг (для Админа):', err);
        res.status(500).json({ error: 'Ошибка сервера при получении списка услуг' });
    }
});

// POST /api/services: Добавление новой услуги 
router.post('/', async (req, res) => {
    const { name, description, price } = req.body; 

    try {
        const [result] = await pool.query(
            'INSERT INTO services (name, description, price) VALUES (?, ?, ?)',
            [name, description, price]
        );

        res.status(201).json({ 
            id: result.insertId, 
            success: true, 
            message: 'Услуга успешно добавлена' 
        });
    } catch (err) {
        console.error('Ошибка добавления услуги:', err); 
        res.status(500).json({ error: 'Ошибка сервера при добавлении услуги.' });
    }
});

// PUT /api/services/:id: Обновление данных услуги 
router.put('/:id', async (req, res) => {
    const { id } = req.params;
    const { name, description, price, is_active } = req.body; 

    const setFields = [];
    const setValues = [];
    
    if (name !== undefined) {
        if (name === null || String(name).trim() === '') {
            return res.status(400).json({ error: "Название услуги не может быть пустым." });
        }
        setFields.push('name = ?');
        setValues.push(name);
    }
    
    if (description !== undefined) {
        setFields.push('description = ?'); 
        setValues.push(description === null ? null : description);
    }
    
    if (price !== undefined) {
        setFields.push('price = ?');
        setValues.push(price === null ? null : parseFloat(price)); 
    }
    
    if (is_active !== undefined) {
        setFields.push('is_active = ?');
        setValues.push(is_active ? 1 : 0);
    }
    
    if (setFields.length === 0) {
        return res.status(400).json({ error: 'Нет данных для обновления.' });
    }

    const sql = `UPDATE services SET ${setFields.join(', ')} WHERE id = ?`;
    setValues.push(id); 
    
    try {
        const [result] = await pool.query(sql, setValues); 

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Услуга не найдена' });
        }
        
        if (setFields.length === 1 && setFields[0].startsWith('is_active')) {
            const statusMessage = is_active ? 'активирована' : 'деактивирована';
            res.json({ success: true, message: `Услуга успешно ${statusMessage}` });
        } else {
            res.json({ success: true, message: 'Услуга успешно обновлена' });
        }
        
    } catch (err) {
        console.error('Ошибка обновления услуги:', err);
        res.status(500).json({ error: 'Ошибка обновления услуги' });
    }
});

// DELETE /api/services/:id: Удаление (деактивация) услуги 
router.delete('/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const [result] = await pool.query('UPDATE services SET is_active = 0 WHERE id = ?', [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Услуга не найдена' });
        }
        res.json({ success: true, message: 'Услуга успешно деактивирована' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка деактивации услуги' });
    }
});

module.exports = router;