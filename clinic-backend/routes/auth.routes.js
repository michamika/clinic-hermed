const express = require('express');
const router = express.Router();
const pool = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'your_super_secret_key'; 

//  Вспомогательная функция для генерации токена 
const generateToken = (userId, role) => {
    return jwt.sign({ userId, role }, JWT_SECRET, { expiresIn: '1d' });
};

//  POST: РЕГИСТРАЦИЯ ПАЦИЕНТА (Вход в таблицу users) 
router.post('/register', async (req, res) => {
    const { email, password, full_name, phone, dob, gender } = req.body;
    
    // Проверка, что все поля заполнены
    if (!email || !password || !full_name) {
        return res.status(400).json({ error: 'Необходимо заполнить email, пароль и ФИО.' });
    }

    try {
        // Проверяем, существует ли пользователь
        const [existingUser] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
        if (existingUser.length > 0) {
            return res.status(400).json({ error: 'Пользователь с таким email уже существует.' });
        }
        
        // Хэшируем пароль
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        // Добавляем пользователя в таблицу users (роль 'patient' по умолчанию)
        const [userResult] = await pool.query(
            'INSERT INTO users (email, password, role) VALUES (?, ?, "patient")',
            [email, hashedPassword]
        );
        const userId = userResult.insertId;

        // Добавляем пациента в таблицу patients, связывая его по email
        await pool.query(
            'INSERT INTO patients (full_name, phone, email, dob, gender) VALUES (?, ?, ?, ?, ?)',
            [full_name, phone, email, dob, gender]
        );

        const token = generateToken(userId, 'patient');
        res.status(201).json({ 
            message: 'Регистрация прошла успешно', 
            token,
            user: { userId, email, role: 'patient' }
        });

    } catch (err) {
        console.error('Ошибка регистрации:', err);
        res.status(500).json({ error: 'Ошибка сервера при регистрации.' });
    }
});

//  POST: ВХОД В СИСТЕМУ 
router.post('/login', async (req, res) => {
    const { email, password } = req.body;
    
    try {
        // Находим пользователя
        const [users] = await pool.query('SELECT id, password, role FROM users WHERE email = ?', [email]);
        
        if (users.length === 0) {
            return res.status(401).json({ error: 'Неверный email или пароль.' });
        }
        
        const user = users[0];
        
        // Сравниваем пароль с хэшем
        const isMatch = await bcrypt.compare(password, user.password);
        
        if (!isMatch) {
            return res.status(401).json({ error: 'Неверный email или пароль.' });
        }
        
        // Генерируем токен
        const token = generateToken(user.id, user.role);
        
        // Обновляем время последнего входа
        await pool.query('UPDATE users SET last_login = NOW() WHERE id = ?', [user.id]);

        res.json({ 
            message: 'Вход успешен', 
            token, 
            user: { userId: user.id, email, role: user.role } 
        });

    } catch (err) {
        console.error('Ошибка входа:', err);
        res.status(500).json({ error: 'Ошибка сервера при входе.' });
    }
});

module.exports = router;