const nodemailer = require('nodemailer');

// Функция для создания почтового транспорта (отправителя)
async function createTransporter() {
    // Проверяем, есть ли реальные настройки в .env
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
        // Используем реальный SMTP
        return nodemailer.createTransport({
            host: process.env.EMAIL_HOST || 'smtp.mail.ru',
            port: parseInt(process.env.EMAIL_PORT) || 465,
            secure: true,
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
    } else {
        // Создаём тестовый аккаунт Ethereal для отладки
        console.log('\n=== ТЕСТОВЫЙ РЕЖИМ: ИСПОЛЬЗУЕТСЯ ETHEREAL ===');
        console.log('Письма не отправляются реально, а отображаются по ссылке');
        
        const testAccount = await nodemailer.createTestAccount();
        
        console.log('Тестовый email (логин):', testAccount.user);
        console.log('Тестовый пароль:', testAccount.pass);
        console.log('Вход на почту:', 'https://ethereal.email/login');
        console.log('===========================================\n');

        return nodemailer.createTransport({
            host: 'smtp.ethereal.email',
            port: 587,
            secure: false,
            auth: {
                user: testAccount.user,
                pass: testAccount.pass
            }
        });
    }
}

let transporter;

// Отправка письма
async function sendEmail(to, subject, html) {
    try {
        if (!transporter) {
            transporter = await createTransporter();
        }
        
        const info = await transporter.sendMail({
            from: `"HerMed Клиника" <${process.env.EMAIL_USER || 'noreply@hermed.com'}>`,
            to: to,
            subject: subject,
            html: html
        });
        
        console.log('Письмо отправлено! ID:', info.messageId);
        
        // Если используем Ethereal, показываем ссылку на письмо
        if (transporter.options.host === 'smtp.ethereal.email') {
            console.log('Посмотреть письмо:', nodemailer.getTestMessageUrl(info));
        }
        
        return true;
    } catch (error) {
        console.error('Ошибка отправки:', error.message);
        return false;
    }
}

// Шаблон подтверждения записи
function getAppointmentConfirmationTemplate(appointment, patient, doctor, service) {
    const date = new Date(appointment.appointment_datetime);
    const formattedDate = date.toLocaleDateString('ru-RU', {
        year: 'numeric', month: 'long', day: 'numeric'
    });
    const formattedTime = date.toLocaleTimeString('ru-RU', {
        hour: '2-digit', minute: '2-digit'
    });

    return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <style>
                body { font-family: Arial, sans-serif; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: #8B008B; color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
                .content { background: #f5f5f5; padding: 20px; border-radius: 0 0 10px 10px; }
                .info { background: white; padding: 15px; border-radius: 8px; margin: 15px 0; }
                .footer { text-align: center; font-size: 12px; color: #999; margin-top: 20px; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h2>HerMed Клиника</h2>
                    <p>Подтверждение записи</p>
                </div>
                <div class="content">
                    <p>Здравствуйте, <strong>${patient.full_name || patient.client_name}</strong>!</p>
                    <p>Ваша запись в клинику <strong>HerMed</strong> успешно создана.</p>
                    
                    <div class="info">
                        <h3>Детали записи:</h3>
                        <p><strong>Дата:</strong> ${formattedDate}</p>
                        <p><strong>Время:</strong> ${formattedTime}</p>
                        <p><strong>Врач:</strong> ${doctor.full_name} (${doctor.specialization})</p>
                        <p><strong>Услуга:</strong> ${service.name}</p>
                        <p><strong>Стоимость:</strong> ${service.price} ₸</p>
                    </div>
                    
                    <p><strong>Важно:</strong> Пожалуйста, приходите за 10-15 минут до назначенного времени.</p>
                    <p>При себе необходимо иметь паспорт и полис.</p>
                    
                    <p>Если вам необходимо отменить или перенести запись, свяжитесь с нами: <strong>+7 (499) 765-43-21</strong></p>
                    
                    <p>С уважением,<br>Команда HerMed</p>
                </div>
                <div class="footer">
                    <p>г. Москва, ул. Здоровья, д. 15, стр. 2 | her.med@mail.ru | +7 (499) 765-43-21</p>
                </div>
            </div>
        </body>
        </html>
    `;
}

// Шаблон напоминания о записи
function getAppointmentReminderTemplate(appointment, patient, doctor, service) {
    const date = new Date(appointment.appointment_datetime);
    const formattedDate = date.toLocaleDateString('ru-RU', {
        year: 'numeric', month: 'long', day: 'numeric'
    });
    const formattedTime = date.toLocaleTimeString('ru-RU', {
        hour: '2-digit', minute: '2-digit'
    });

    return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <style>
                body { font-family: Arial, sans-serif; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: #8B008B; color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
                .content { background: #f5f5f5; padding: 20px; border-radius: 0 0 10px 10px; }
                .info { background: white; padding: 15px; border-radius: 8px; margin: 15px 0; }
                .reminder-badge { background: #ff9800; color: white; display: inline-block; padding: 5px 15px; border-radius: 20px; font-size: 14px; }
                .footer { text-align: center; font-size: 12px; color: #999; margin-top: 20px; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h2>HerMed Клиника</h2>
                    <p><span class="reminder-badge">НАПОМИНАНИЕ</span></p>
                </div>
                <div class="content">
                    <p>Здравствуйте, <strong>${patient.full_name || patient.client_name}</strong>!</p>
                    <p>Напоминаем, что <strong>завтра</strong> у вас запланирован приём в клинике <strong>HerMed</strong>.</p>
                    
                    <div class="info">
                        <h3>Детали записи:</h3>
                        <p><strong>Дата:</strong> ${formattedDate}</p>
                        <p><strong>Время:</strong> ${formattedTime}</p>
                        <p><strong>Врач:</strong> ${doctor.full_name} (${doctor.specialization})</p>
                        <p><strong>Услуга:</strong> ${service.name}</p>
                    </div>
                    
                    <p>Пожалуйста, не опаздывайте. Если у вас изменились планы, сообщите нам заранее.</p>
                    
                    <p>С уважением,<br>Команда HerMed</p>
                </div>
                <div class="footer">
                    <p>г. Москва, ул. Здоровья, д. 15, стр. 2 | her.med@mail.ru | +7 (499) 765-43-21</p>
                </div>
            </div>
        </body>
        </html>
    `;
}

module.exports = {
    sendEmail,
    getAppointmentConfirmationTemplate,
    getAppointmentReminderTemplate
};