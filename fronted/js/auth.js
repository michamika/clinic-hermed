// Логика авторизации и вспомогательные функции

// Вспомогательная функция для выполнения авторизованных запросов 
function authFetch(url, options = {}) {
    
    const token = localStorage.getItem('token'); 
    
    // Если токена нет, просто возвращаем ошибку, но НЕ ПЕРЕНАПРАВЛЯЕМ. 
    if (!token) {
        return Promise.reject(new Error("Token not found. Unauthorized access."));
    }
    
    const headers = {
        ...options.headers,
        'Authorization': `Bearer ${token}` 
    };
    
    return fetch(url, { ...options, headers })
        .then(response => {
            // ОБРАБОТКА ИСТЕЧЕНИЯ СЕССИИ
            if (response.status === 401 || response.status === 403) {
                console.error("Токен недействителен или просрочен. Перенаправление на login.");
                localStorage.removeItem('token'); 
                localStorage.removeItem('user_role'); 
                localStorage.removeItem('patient_id'); 
                window.location.href = 'login.html';
                return Promise.reject(new Error("Unauthorized"));
            }
            return response;
        });
}

// Глобальная функция выхода 
function logout() {
    localStorage.removeItem('token'); 
    localStorage.removeItem('user_role'); 
    localStorage.removeItem('patient_id'); 
    window.location.href = 'index.html';
}

// Проверка и адаптация меню при загрузке страницы 
function checkLoginStatus() {
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('user_role');
    const navBar = document.querySelector('nav'); 
    
    if (token) {
        // Пользователь авторизован. Меняем ссылку "Личный кабинет"
        const loginLink = navBar ? navBar.querySelector('a[href="login.html"]') : null;
        
        let profileHref = '#'; 
        let profileText = 'Профиль';

        if (role === 'admin') {
            profileHref = 'admin.html';
            profileText = 'Админ-панель';
        } else if (role === 'doctor') {
            profileHref = 'doctor_cabinet.html';
            profileText = 'Кабинет врача';
        } else if (role === 'patient') {
            profileHref = 'patient.html';
            profileText = 'Личный кабинет';
        }

        if (loginLink) {
            loginLink.href = profileHref;
            loginLink.textContent = profileText;
        }
    }
}

// Вызов функции при загрузке auth.js
checkLoginStatus();