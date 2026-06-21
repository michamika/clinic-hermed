const pool = require('../db');
const { sendEmail, getAppointmentReminderTemplate } = require('../config/email');

// Функция отправки напоминаний
async function sendReminders() {
    console.log('\nПРОВЕРКА НАПОМИНАНИЙ:', new Date().toLocaleString());
    
    // Завтрашняя дата
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];
    
    try {
        // Находим все записи на завтра, которые ещё не получили напоминание
        const [appointments] = await pool.query(
            `SELECT a.*, 
                    COALESCE(p.full_name, a.client_name) AS patient_name,
                    p.email as patient_email,
                    d.full_name as doctor_name,
                    d.specialization,
                    s.name as service_name,
                    s.price
             FROM appointments a
             LEFT JOIN patients p ON a.patient_id = p.id
             JOIN doctors d ON a.doctor_id = d.id
             JOIN services s ON a.service_id = s.id
             WHERE DATE(a.appointment_datetime) = ? 
               AND a.status != 'отменена'
               AND (a.reminder_sent IS NULL OR a.reminder_sent = 0)`,
            [tomorrowStr]
        );
        
        console.log(`Найдено записей на завтра: ${appointments.length}`);
        
        for (const appointment of appointments) {
            const patientData = {
                full_name: appointment.patient_name,
                client_name: appointment.patient_name
            };
            
            const doctorData = {
                full_name: appointment.doctor_name,
                specialization: appointment.specialization
            };
            
            const serviceData = {
                name: appointment.service_name,
                price: appointment.price
            };
            
            // Отправляем на email, если есть
            if (appointment.patient_email) {
                const emailHtml = getAppointmentReminderTemplate(
                    appointment,
                    patientData,
                    doctorData,
                    serviceData
                );
                await sendEmail(appointment.patient_email, 'Напоминание о записи в HerMed', emailHtml);
                console.log(`Напоминание отправлено для: ${appointment.patient_email}`);
            } else {
                console.log(`Нет email для пациента: ${appointment.patient_name}`);
            }
            
            // Помечаем, что напоминание отправлено
            await pool.query(
                'UPDATE appointments SET reminder_sent = 1 WHERE id = ?',
                [appointment.id]
            );
        }
        
        console.log('Проверка напоминаний завершена\n');
    } catch (error) {
        console.error('Ошибка отправки напоминаний:', error);
    }
}

module.exports = { sendReminders };