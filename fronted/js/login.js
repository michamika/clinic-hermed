

//  КОНФИГУРАЦИЯ 
const API_BASE_URL = 'http://localhost:3001';

// Функция для переключения вкладок в login.html 
function switchTab(tab) {
    document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
    document.getElementById(tab).classList.add('active');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    const btn = document.querySelector(`.tab-btn[onclick="switchTab('${tab}')"]`);
    if (btn) {
        btn.classList.add('active');
    }
}


document.addEventListener('DOMContentLoaded', () => {

    const notify = document.getElementById('notify');
    
    //  Регистрация (POST /api/auth/register) 
    const registerForm = document.getElementById('register');
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            notify.textContent = 'Регистрация...';

            const full_name = document.getElementById('regName').value;
            const email = document.getElementById('regEmail').value;
            const password = document.getElementById('regPassword').value;

            try {
                const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ full_name, email, password })
                });

                const data = await response.json();

                if (response.ok) { 
                    
                    // СОХРАНЯЕМ patient_id 
                    localStorage.setItem('token', data.token);
                    localStorage.setItem('user_role', data.user.role);
                    if (data.user.patient_id) {
                        localStorage.setItem('patient_id', data.user.patient_id);
                    }
                    
                    notify.textContent = 'Регистрация успешна! Перенаправление...';
                    
                    window.location.href = 'patient.html';

                } else {
                    notify.textContent = `Ошибка регистрации: ${data.message || data.error || 'Неизвестная ошибка'}`;
                }
            } catch (err) {
                notify.textContent = 'Ошибка подключения: Сервер недоступен.';
                console.error('Ошибка fetch:', err);
            }
        });
    }

    //  Вход (POST /api/auth/login) 
    const loginForm = document.getElementById('login');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            notify.textContent = 'Вход...';

            const email = document.getElementById('loginEmail').value;
            const password = document.getElementById('loginPassword').value;

            try {
                const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });

                const data = await response.json();

                if (response.ok) { 
                    
                    // СОХРАНЯЕМ patient_id 
                    localStorage.setItem('token', data.token);
                    localStorage.setItem('user_role', data.user.role);
                    
                    if (data.user.patient_id) {
                        localStorage.setItem('patient_id', data.user.patient_id);
                    }
                    

                    notify.textContent = 'Вход успешен! Перенаправление...';

                    // ПЕРЕНАПРАВЛЕНИЕ:
                    if (data.user.role === 'admin') {
                        window.location.href = 'admin.html';
                    } else if (data.user.role === 'doctor') {
                        window.location.href = 'doctor_cabinet.html'; // Отправляем врача в его кабинет
                    } else {
                        window.location.href = 'patient.html';
                    }

                } else {
                    notify.textContent = `Ошибка входа: ${data.message || data.error || 'Неверные данные'}`;
                }
            } catch (err) {
                notify.textContent = 'Ошибка подключения: Сервер недоступен.';
                console.error('Ошибка fetch:', err);
            }
        });
    }
});