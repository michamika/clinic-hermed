const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();
const pool = require('./db');

// СОЗДАЕМ ПРИЛОЖЕНИЕ
const app = express();

// ПОДКЛЮЧАЕМ НАСТРОЙКИ (Middleware)
app.use(cors()); 
app.use(express.json());

// ИМПОРТ MIDDLEWARE
const { authenticateToken, checkRole } = require('./auth.middleware');

// ИМПОРТ ВСЕХ МАРШРУТОВ
const doctorCabinetRoutes = require('./routes/doctor.cabinet.routes');
const authRoutes = require('./routes/auth.routes');
const appointmentRoutes = require('./routes/appointment.routes'); 
const patientRoutes = require('./routes/patient.routes'); 
const doctorRoutes = require('./routes/doctor.routes'); 
const serviceRoutes = require('./routes/service.routes'); 
const publicRoutes = require('./routes/public.routes'); 
const patientAdminRoutes = require('./routes/patient.admin.routes'); 
const scheduleRoutes = require('./routes/schedule.routes');

// РАЗДАЧА СТАТИКИ
app.use(express.static(path.join(__dirname, 'fronted')));

// МАРШРУТЫ API
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/patient', patientRoutes);
app.use('/api/doctor-cabinet', doctorCabinetRoutes);
app.use('/api/schedule', scheduleRoutes);

// CRUD с проверкой ролей
app.use('/api/doctors', authenticateToken, checkRole(['admin']), doctorRoutes);
app.use('/api/services', authenticateToken, checkRole(['admin']), serviceRoutes);
app.use('/api/patients', patientAdminRoutes);

// ГЛАВНЫЙ МАРШРУТ ДЛЯ SPA 
app.get(/^(?!\/api).+/, (req, res) => {
    res.sendFile(path.join(__dirname, 'fronted', 'index.html'));
});
// НАПОМИНАНИЯ ПО EMAIL
const cron = require('node-cron');
const { sendReminders } = require('./cron/reminders');

// Запуск каждый день в 10:00 утра
cron.schedule('0 10 * * *', () => {
    console.log('Запуск отправки напоминаний...');
    sendReminders();
});

// Для тестирования
sendReminders();

// ЗАПУСК СЕРВЕРА
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`Сервер клиники HerMed запущен на порту ${PORT}`);
});