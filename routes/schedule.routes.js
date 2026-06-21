const express = require('express');
const router = express.Router();
const pool = require('../db');
const { authenticateToken, checkRole } = require('../auth.middleware');

// ПУБЛИЧНЫЕ МАРШРУТЫ (НЕ ТРЕБУЮТ АВТОРИЗАЦИИ)

// GET /api/schedule/available-slots - получить свободные слоты (доступно всем)
router.get('/available-slots', async (req, res) => {
    try {
        const { doctor_id, date } = req.query;
        
        console.log('Запрос свободных слотов:', { doctor_id, date });
        
        if (!doctor_id || !date) {
            return res.status(400).json({ success: false, error: 'Не указан врач или дата' });
        }
        
        // Получаем занятые слоты из appointments
        const [busySlots] = await pool.query(
            `SELECT TIME(appointment_datetime) as slot_time 
             FROM appointments 
             WHERE doctor_id = ? AND DATE(appointment_datetime) = ? 
               AND status != 'отменена'`,
            [doctor_id, date]
        );
        
        const busyTimes = busySlots.map(s => s.slot_time.substring(0, 5));
        console.log('Занятые слоты:', busyTimes);
        
        // Получаем рабочие часы на этот день
        const appointmentDate = new Date(date);
        const dayOfWeek = appointmentDate.getDay();
        
        // Проверяем исключения
        const [exception] = await pool.query(
            `SELECT is_working, start_time, end_time 
             FROM doctor_exceptions 
             WHERE doctor_id = ? AND exception_date = ?`,
            [doctor_id, date]
        );
        
        if (exception.length > 0 && exception[0].is_working === 0) {
            return res.json({ success: true, availableSlots: [], message: 'Врач не работает в этот день' });
        }
        
        let workStart, workEnd;
        
        if (exception.length > 0 && exception[0].is_working === 1 && exception[0].start_time && exception[0].end_time) {
            workStart = exception[0].start_time;
            workEnd = exception[0].end_time;
        } else {
            const [schedule] = await pool.query(
                `SELECT start_time, end_time 
                 FROM doctor_schedule 
                 WHERE doctor_id = ? AND day_of_week = ? AND is_active = 1`,
                [doctor_id, dayOfWeek]
            );
            
            if (schedule.length === 0) {
                return res.json({ success: true, availableSlots: [], message: 'В этот день врач не работает' });
            }
            
            workStart = schedule[0].start_time;
            workEnd = schedule[0].end_time;
        }
        
        // Получаем перерывы
        const [breaks] = await pool.query(
            `SELECT start_time, end_time 
             FROM doctor_breaks 
             WHERE doctor_id = ? AND is_active = 1 AND (break_date = ? OR (break_date IS NULL AND day_of_week = ?))`,
            [doctor_id, date, dayOfWeek]
        );
        
        // Генерируем слоты по 30 минут
        const slotDuration = 30;
        const availableSlots = [];
        
        let current = new Date(`${date}T${workStart}`);
        const end = new Date(`${date}T${workEnd}`);
        
        while (current < end) {
            const timeStr = current.toTimeString().substring(0, 5);
            
            let isBusy = busyTimes.includes(timeStr);
            let isBreak = false;
            
            for (const breakSlot of breaks) {
                const breakStart = breakSlot.start_time.substring(0, 5);
                const breakEnd = breakSlot.end_time.substring(0, 5);
                if (timeStr >= breakStart && timeStr < breakEnd) {
                    isBreak = true;
                    break;
                }
            }
            
            if (!isBusy && !isBreak) {
                availableSlots.push(timeStr);
            }
            
            current.setMinutes(current.getMinutes() + slotDuration);
        }
        
        console.log('Свободные слоты:', availableSlots);
        res.json({ success: true, availableSlots });
        
    } catch (error) {
        console.error('Ошибка получения свободных слотов:', error);
        res.status(500).json({ success: false, error: 'Ошибка загрузки слотов: ' + error.message });
    }
});

// ЗАЯВКИ НА ИЗМЕНЕНИЕ РАСПИСАНИЯ

// POST /api/schedule/request - врач отправляет заявку на изменение
router.post('/request', authenticateToken, async (req, res) => {
    try {
        const { 
            request_type, day_of_week, start_time, end_time, 
            break_date, exception_date, is_working, reason 
        } = req.body;
        
        // Определяем doctor_id по user_id
        const [doctor] = await pool.query(
            'SELECT id FROM doctors WHERE user_id = ?',
            [req.user.userId]
        );
        
        if (doctor.length === 0) {
            return res.status(404).json({ success: false, error: 'Врач не найден' });
        }
        
        const doctor_id = doctor[0].id;
        
        // Проверяем, нет ли уже pending заявки от этого врача на то же самое
        const [existing] = await pool.query(
            `SELECT id FROM schedule_requests 
             WHERE doctor_id = ? AND status = 'pending' 
             AND request_type = ? 
             AND (day_of_week = ? OR (day_of_week IS NULL AND ? IS NULL))
             AND (start_time = ? OR (start_time IS NULL AND ? IS NULL))`,
            [doctor_id, request_type, day_of_week, day_of_week, start_time, start_time]
        );
        
        if (existing.length > 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'У вас уже есть активная заявка на это изменение' 
            });
        }
        
        await pool.query(
            `INSERT INTO schedule_requests 
             (doctor_id, request_type, day_of_week, start_time, end_time, 
              break_date, exception_date, is_working, reason) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [doctor_id, request_type, day_of_week, start_time, end_time,
             break_date, exception_date, is_working, reason]
        );
        
        res.json({ success: true, message: 'Заявка отправлена администратору' });
        
    } catch (error) {
        console.error('Ошибка создания заявки:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// GET /api/schedule/my-requests - врач получает свои заявки
router.get('/my-requests', authenticateToken, async (req, res) => {
    try {
        const [doctor] = await pool.query(
            'SELECT id FROM doctors WHERE user_id = ?',
            [req.user.userId]
        );
        
        if (doctor.length === 0) {
            return res.status(404).json({ success: false, error: 'Врач не найден' });
        }
        
        const [requests] = await pool.query(
            `SELECT * FROM schedule_requests 
             WHERE doctor_id = ? 
             ORDER BY created_at DESC`,
            [doctor[0].id]
        );
        
        res.json({ success: true, requests });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// АДМИН: УПРАВЛЕНИЕ ЗАЯВКАМИ

// GET /api/schedule/admin/requests - получить все pending заявки
router.get('/admin/requests', authenticateToken, checkRole(['admin']), async (req, res) => {
    try {
        const [requests] = await pool.query(
            `SELECT r.*, d.full_name as doctor_name 
             FROM schedule_requests r
             JOIN doctors d ON r.doctor_id = d.id
             WHERE r.status = 'pending'
             ORDER BY r.created_at ASC`
        );
        res.json({ success: true, requests });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// GET /api/schedule/admin/requests-history - получить историю всех заявок
router.get('/admin/requests-history', authenticateToken, checkRole(['admin']), async (req, res) => {
    try {
        const [requests] = await pool.query(
            `SELECT r.*, d.full_name as doctor_name 
             FROM schedule_requests r
             JOIN doctors d ON r.doctor_id = d.id
             WHERE r.status != 'pending'
             ORDER BY r.created_at DESC
             LIMIT 50`
        );
        res.json({ success: true, requests });
    } catch (error) {
        console.error('Ошибка получения истории:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// GET /api/schedule/admin/request/:id - получить детали одной заявки
router.get('/admin/request/:id', authenticateToken, checkRole(['admin']), async (req, res) => {
    try {
        const [requests] = await pool.query(
            `SELECT r.*, d.full_name as doctor_name 
             FROM schedule_requests r
             JOIN doctors d ON r.doctor_id = d.id
             WHERE r.id = ?`,
            [req.params.id]
        );
        
        if (requests.length === 0) {
            return res.status(404).json({ success: false, error: 'Заявка не найдена' });
        }
        
        res.json({ success: true, request: requests[0] });
    } catch (error) {
        console.error('Ошибка получения заявки:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// POST /api/schedule/admin/approve/:id - одобрить заявку
router.post('/admin/approve/:id', authenticateToken, checkRole(['admin']), async (req, res) => {
    const { id } = req.params;
    const { admin_comment } = req.body;
    
    try {
        // Получаем заявку
        const [requests] = await pool.query(
            'SELECT * FROM schedule_requests WHERE id = ? AND status = "pending"',
            [id]
        );
        
        if (requests.length === 0) {
            return res.status(404).json({ success: false, error: 'Заявка не найдена' });
        }
        
        const request = requests[0];
        
        // Применяем изменение в зависимости от типа
        if (request.request_type === 'add_break') {
            // Добавляем перерыв
            await pool.query(
                `INSERT INTO doctor_breaks (doctor_id, day_of_week, start_time, end_time, reason, is_active) 
                 VALUES (?, ?, ?, ?, ?, 1)`,
                [request.doctor_id, request.day_of_week, request.start_time, request.end_time, request.reason]
            );
        } else if (request.request_type === 'remove_break') {
            // Удаляем перерыв (деактивируем)
            await pool.query(
                `UPDATE doctor_breaks SET is_active = 0 
                 WHERE doctor_id = ? AND day_of_week = ? AND start_time = ? AND end_time = ?`,
                [request.doctor_id, request.day_of_week, request.start_time, request.end_time]
            );
        } else if (request.request_type === 'add_day') {
            // Добавляем рабочий день (если нет - создаём, если есть - обновляем)
            await pool.query(
                `INSERT INTO doctor_schedule (doctor_id, day_of_week, start_time, end_time, is_active) 
                 VALUES (?, ?, ?, ?, 1)
                 ON DUPLICATE KEY UPDATE start_time = VALUES(start_time), end_time = VALUES(end_time), is_active = 1`,
                [request.doctor_id, request.day_of_week, request.start_time, request.end_time]
            );
        } else if (request.request_type === 'remove_day') {
            // Удаляем рабочий день (деактивируем)
            await pool.query(
                `UPDATE doctor_schedule SET is_active = 0 
                 WHERE doctor_id = ? AND day_of_week = ?`,
                [request.doctor_id, request.day_of_week]
            );
        } else if (request.request_type === 'add_exception') {
            // Добавляем исключение
            await pool.query(
                `INSERT INTO doctor_exceptions (doctor_id, exception_date, is_working, start_time, end_time, reason) 
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [request.doctor_id, request.exception_date, request.is_working, 
                 request.start_time, request.end_time, request.reason]
            );
        }
        
        // Обновляем статус заявки
        await pool.query(
            `UPDATE schedule_requests 
             SET status = 'approved', admin_comment = ?, reviewed_at = NOW() 
             WHERE id = ?`,
            [admin_comment || null, id]
        );
        
        res.json({ success: true, message: 'Заявка одобрена и применена' });
        
    } catch (error) {
        console.error('Ошибка одобрения заявки:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// POST /api/schedule/admin/reject/:id - отклонить заявку
router.post('/admin/reject/:id', authenticateToken, checkRole(['admin']), async (req, res) => {
    const { id } = req.params;
    const { admin_comment } = req.body;
    
    try {
        await pool.query(
            `UPDATE schedule_requests 
             SET status = 'rejected', admin_comment = ?, reviewed_at = NOW() 
             WHERE id = ? AND status = 'pending'`,
            [admin_comment || 'Отклонено', id]
        );
        
        res.json({ success: true, message: 'Заявка отклонена' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ДЛЯ ВРАЧА (только просмотр своего расписания)

// GET /api/schedule/my-schedule - врач получает своё расписание
router.get('/my-schedule', authenticateToken, async (req, res) => {
    try {
        // Получаем user_id из токена
        const userId = req.user.userId;
        
        // Находим врача по user_id
        const [doctor] = await pool.query(
            'SELECT id FROM doctors WHERE user_id = ?',
            [userId]
        );
        
        if (doctor.length === 0) {
            return res.status(404).json({ success: false, error: 'Врач не найден' });
        }
        
        const doctorId = doctor[0].id;
        
        // Получаем расписание врача
        const [schedule] = await pool.query(
            `SELECT id, doctor_id, day_of_week, start_time, end_time, is_active 
             FROM doctor_schedule 
             WHERE doctor_id = ? AND is_active = 1
             ORDER BY day_of_week`,
            [doctorId]
        );
        
        // Получаем перерывы
        const [breaks] = await pool.query(
            `SELECT id, doctor_id, break_date, day_of_week, start_time, end_time, reason, is_active 
             FROM doctor_breaks 
             WHERE doctor_id = ? AND is_active = 1
             ORDER BY day_of_week, break_date`,
            [doctorId]
        );
        
        res.json({ success: true, schedule, breaks });
    } catch (error) {
        console.error('Ошибка получения расписания врача:', error);
        res.status(500).json({ success: false, error: 'Ошибка загрузки расписания' });
    }
});

// ЗАЯВКИ НА ИЗМЕНЕНИЕ РАСПИСАНИЯ

// POST /api/schedule/request - врач отправляет заявку на изменение
router.post('/request', authenticateToken, async (req, res) => {
    try {
        const { 
            request_type, day_of_week, start_time, end_time, 
            break_date, exception_date, is_working, reason 
        } = req.body;
        
        console.log('Получена заявка:', req.body);
        
        // Определяем doctor_id по user_id
        const [doctor] = await pool.query(
            'SELECT id FROM doctors WHERE user_id = ?',
            [req.user.userId]
        );
        
        if (doctor.length === 0) {
            return res.status(404).json({ success: false, error: 'Врач не найден' });
        }
        
        const doctor_id = doctor[0].id;
        
        // Проверяем, нет ли уже pending заявки от этого врача на то же самое
        const [existing] = await pool.query(
            `SELECT id FROM schedule_requests 
             WHERE doctor_id = ? AND status = 'pending' 
             AND request_type = ?`,
            [doctor_id, request_type]
        );
        
        if (existing.length > 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'У вас уже есть активная заявка на это изменение' 
            });
        }
        
        // Вставляем заявку
        const [result] = await pool.query(
            `INSERT INTO schedule_requests 
             (doctor_id, request_type, day_of_week, start_time, end_time, 
              break_date, exception_date, is_working, reason) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [doctor_id, request_type, day_of_week || null, start_time || null, end_time || null,
             break_date || null, exception_date || null, is_working || null, reason || null]
        );
        
        console.log('Заявка создана, ID:', result.insertId);
        
        res.json({ success: true, message: 'Заявка отправлена администратору' });
        
    } catch (error) {
        console.error('Ошибка создания заявки:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// GET /api/schedule/my-requests - врач получает свои заявки
router.get('/my-requests', authenticateToken, async (req, res) => {
    try {
        const [doctor] = await pool.query(
            'SELECT id FROM doctors WHERE user_id = ?',
            [req.user.userId]
        );
        
        if (doctor.length === 0) {
            return res.status(404).json({ success: false, error: 'Врач не найден' });
        }
        
        const [requests] = await pool.query(
            `SELECT * FROM schedule_requests 
             WHERE doctor_id = ? 
             ORDER BY created_at DESC`,
            [doctor[0].id]
        );
        
        res.json({ success: true, requests });
    } catch (error) {
        console.error('Ошибка получения заявок:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ВСЕ ОСТАЛЬНЫЕ МАРШРУТЫ ТРЕБУЮТ АВТОРИЗАЦИЮ
router.use(authenticateToken);

// GET /api/schedule/admin/:doctorId - получить расписание врача для админа
router.get('/admin/:doctorId', checkRole(['admin']), async (req, res) => {
    // ... остальной код без изменений
    try {
        const { doctorId } = req.params;
        
        const [schedule] = await pool.query(
            `SELECT id, doctor_id, day_of_week, start_time, end_time, is_active 
             FROM doctor_schedule 
             WHERE doctor_id = ? 
             ORDER BY day_of_week`,
            [doctorId]
        );
        
        const [breaks] = await pool.query(
            `SELECT id, doctor_id, break_date, day_of_week, start_time, end_time, reason, is_active 
             FROM doctor_breaks 
             WHERE doctor_id = ? AND is_active = 1
             ORDER BY break_date, day_of_week`,
            [doctorId]
        );
        
        const [exceptions] = await pool.query(
            `SELECT id, doctor_id, exception_date, is_working, start_time, end_time, reason 
             FROM doctor_exceptions 
             WHERE doctor_id = ?
             ORDER BY exception_date`,
            [doctorId]
        );
        
        res.json({ success: true, schedule, breaks, exceptions });
    } catch (error) {
        console.error('Ошибка получения расписания:', error);
        res.status(500).json({ success: false, error: 'Ошибка загрузки расписания' });
    }
});

// POST /api/schedule/schedule - добавить/обновить базовое расписание
router.post('/schedule', checkRole(['admin']), async (req, res) => {
    const { doctor_id, day_of_week, start_time, end_time } = req.body;
    
    if (!doctor_id || day_of_week === undefined || !start_time || !end_time) {
        return res.status(400).json({ success: false, error: 'Не все поля заполнены' });
    }
    
    try {
        const [existing] = await pool.query(
            'SELECT id FROM doctor_schedule WHERE doctor_id = ? AND day_of_week = ?',
            [doctor_id, day_of_week]
        );
        
        if (existing.length > 0) {
            await pool.query(
                `UPDATE doctor_schedule 
                 SET start_time = ?, end_time = ?, updated_at = NOW()
                 WHERE doctor_id = ? AND day_of_week = ?`,
                [start_time, end_time, doctor_id, day_of_week]
            );
            res.json({ success: true, message: 'Расписание обновлено' });
        } else {
            await pool.query(
                `INSERT INTO doctor_schedule (doctor_id, day_of_week, start_time, end_time) 
                 VALUES (?, ?, ?, ?)`,
                [doctor_id, day_of_week, start_time, end_time]
            );
            res.json({ success: true, message: 'Расписание добавлено' });
        }
    } catch (error) {
        console.error('Ошибка сохранения расписания:', error);
        res.status(500).json({ success: false, error: 'Ошибка сохранения' });
    }
});

// DELETE /api/schedule/schedule/:id - удалить день из расписания
router.delete('/schedule/:id', checkRole(['admin']), async (req, res) => {
    try {
        await pool.query('DELETE FROM doctor_schedule WHERE id = ?', [req.params.id]);
        res.json({ success: true, message: 'День удалён из расписания' });
    } catch (error) {
        console.error('Ошибка удаления:', error);
        res.status(500).json({ success: false, error: 'Ошибка удаления' });
    }
});

// POST /api/schedule/break - добавить перерыв
router.post('/break', checkRole(['admin']), async (req, res) => {
    const { doctor_id, break_date, day_of_week, start_time, end_time, reason } = req.body;
    
    console.log('POST /break получены данные:', { doctor_id, break_date, day_of_week, start_time, end_time, reason });
    
    // Валидация
    if (!doctor_id) {
        return res.status(400).json({ success: false, error: 'doctor_id обязателен' });
    }
    if (!start_time || !end_time) {
        return res.status(400).json({ success: false, error: 'start_time и end_time обязательны' });
    }
    
    try {
        const [result] = await pool.query(
            `INSERT INTO doctor_breaks (doctor_id, break_date, day_of_week, start_time, end_time, reason, is_active) 
             VALUES (?, ?, ?, ?, ?, ?, 1)`,
            [doctor_id, break_date || null, day_of_week || null, start_time, end_time, reason || null]
        );
        
        console.log('Перерыв добавлен, ID:', result.insertId);
        
        res.json({ success: true, id: result.insertId, message: 'Перерыв добавлен' });
    } catch (error) {
        console.error('Ошибка добавления перерыва:', error);
        res.status(500).json({ success: false, error: 'Ошибка добавления перерыва: ' + error.message });
    }
});
// DELETE /api/schedule/break/:id - удалить перерыв
router.delete('/break/:id', checkRole(['admin']), async (req, res) => {
    try {
        await pool.query('DELETE FROM doctor_breaks WHERE id = ?', [req.params.id]);
        res.json({ success: true, message: 'Перерыв удалён' });
    } catch (error) {
        console.error('Ошибка удаления перерыва:', error);
        res.status(500).json({ success: false, error: 'Ошибка удаления' });
    }
});

// POST /api/schedule/exception - добавить исключение
router.post('/exception', checkRole(['admin']), async (req, res) => {
    const { doctor_id, exception_date, is_working, start_time, end_time, reason } = req.body;
    
    try {
        const [result] = await pool.query(
            `INSERT INTO doctor_exceptions (doctor_id, exception_date, is_working, start_time, end_time, reason) 
             VALUES (?, ?, ?, ?, ?, ?)`,
            [doctor_id, exception_date, is_working || 0, start_time || null, end_time || null, reason || null]
        );
        res.json({ success: true, id: result.insertId, message: 'Исключение добавлено' });
    } catch (error) {
        console.error('Ошибка добавления исключения:', error);
        res.status(500).json({ success: false, error: 'Ошибка добавления' });
    }
});

// DELETE /api/schedule/exception/:id - удалить исключение
router.delete('/exception/:id', checkRole(['admin']), async (req, res) => {
    try {
        await pool.query('DELETE FROM doctor_exceptions WHERE id = ?', [req.params.id]);
        res.json({ success: true, message: 'Исключение удалено' });
    } catch (error) {
        console.error('Ошибка удаления исключения:', error);
        res.status(500).json({ success: false, error: 'Ошибка удаления' });
    }
});

module.exports = router;