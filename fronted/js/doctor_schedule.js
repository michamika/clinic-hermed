const API_BASE_URL = 'http://localhost:3001';

// Проверка авторизации
const token = localStorage.getItem('token');
const userRole = localStorage.getItem('user_role');

if (!token || userRole !== 'doctor') {
    if (typeof logout === 'function') {
        logout();
    } else {
        localStorage.clear();
        window.location.href = 'login.html';
    }
}

console.log('doctor_schedule.js загружен');

// Элементы DOM
const notifyDiv = document.getElementById('notify');
const currentScheduleDiv = document.getElementById('currentSchedule');
const currentBreaksDiv = document.getElementById('currentBreaks');
const requestsListDiv = document.getElementById('requestsList');

let currentSchedule = [];
let currentBreaks = [];

// Дни недели
const daysOfWeek = {
    1: 'Понедельник',
    2: 'Вторник',
    3: 'Среда',
    4: 'Четверг',
    5: 'Пятница',
    6: 'Суббота',
    0: 'Воскресенье'
};

// Получение текста типа заявки
function getRequestTypeText(type) {
    const types = {
        'add_day': 'Добавление рабочего дня',
        'remove_day': 'Удаление рабочего дня',
        'add_break': 'Добавление перерыва',
        'remove_break': 'Удаление перерыва',
        'add_exception': 'Исключение'
    };
    return types[type] || type;
}

// Загрузка расписания врача
async function loadDoctorSchedule() {
    if (currentScheduleDiv) {
        currentScheduleDiv.innerHTML = '<p>Загрузка расписания...</p>';
    }
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/my-schedule`);
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Ошибка загрузки');
        }
        
        const data = await response.json();
        
        console.log('Данные расписания:', data);
        
        if (data.success) {
            currentSchedule = data.schedule || [];
            currentBreaks = data.breaks || [];
            
            renderSchedule();
            renderBreaks();
            
            // Обновляем выпадающие списки для удаления
            updateRemoveDaySelect();
            updateRemoveBreakSelect();
        } else {
            throw new Error(data.error || 'Ошибка загрузки');
        }
    } catch (error) {
        console.error('Ошибка загрузки расписания:', error);
        if (currentScheduleDiv) {
            currentScheduleDiv.innerHTML = '<p>Ошибка загрузки расписания: ' + error.message + '</p>';
        }
    }
}

// Загрузка истории заявок
async function loadRequests() {
    if (!requestsListDiv) return;
    
    requestsListDiv.innerHTML = '<p>Загрузка заявок...</p>';
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/my-requests`);
        const data = await response.json();
        
        console.log('Заявки:', data);
        
        if (data.success && data.requests && data.requests.length > 0) {
            requestsListDiv.innerHTML = data.requests.map(r => {
                let details = '';
                if (r.request_type === 'add_day' || r.request_type === 'remove_day') {
                    const dayName = daysOfWeek[r.day_of_week] || r.day_of_week;
                    details = `${dayName}: ${r.start_time ? r.start_time.substring(0,5) : '?'}-${r.end_time ? r.end_time.substring(0,5) : '?'}`;
                } else if (r.request_type === 'add_break' || r.request_type === 'remove_break') {
                    const dayName = daysOfWeek[r.day_of_week] || r.day_of_week;
                    details = `${dayName}: ${r.start_time ? r.start_time.substring(0,5) : '?'}-${r.end_time ? r.end_time.substring(0,5) : '?'}`;
                } else if (r.request_type === 'add_exception') {
                    details = `${r.exception_date}: ${r.is_working ? 'Работает' : 'НЕ работает'}`;
                }
                
                let statusText = '';
                let statusClass = '';
                if (r.status === 'pending') {
                    statusText = 'На рассмотрении';
                    statusClass = 'pending';
                } else if (r.status === 'approved') {
                    statusText = 'Одобрено';
                    statusClass = 'approved';
                } else if (r.status === 'rejected') {
                    statusText = 'Отклонено';
                    statusClass = 'rejected';
                }
                
                return `
                    <div class="request-card ${statusClass}">
                        <div><strong>${getRequestTypeText(r.request_type)}</strong></div>
                        <div>${details}</div>
                        ${r.reason ? `<div><small>Причина: ${r.reason}</small></div>` : ''}
                        <div class="request-status status-${statusClass}">${statusText}</div>
                        ${r.admin_comment ? `<div><small>Комментарий администратора: ${r.admin_comment}</small></div>` : ''}
                        <small>Отправлено: ${new Date(r.created_at).toLocaleString()}</small>
                    </div>
                `;
            }).join('');
        } else {
            requestsListDiv.innerHTML = '<p>У вас пока нет отправленных заявок</p>';
        }
    } catch (error) {
        console.error('Ошибка загрузки заявок:', error);
        requestsListDiv.innerHTML = '<p>Ошибка загрузки заявок</p>';
    }
}

// Отображение расписания
function renderSchedule() {
    if (!currentScheduleDiv) return;
    
    if (currentSchedule.length === 0) {
        currentScheduleDiv.innerHTML = '<p>Расписание не настроено. Отправьте заявку администратору.</p>';
        return;
    }
    
    currentScheduleDiv.innerHTML = currentSchedule.map(s => `
        <div class="day-card">
            <span>${daysOfWeek[s.day_of_week] || 'День ' + s.day_of_week}</span>
            <span class="time">${s.start_time ? s.start_time.substring(0,5) : '?'} - ${s.end_time ? s.end_time.substring(0,5) : '?'}</span>
        </div>
    `).join('');
}

// Отображение перерывов
function renderBreaks() {
    if (!currentBreaksDiv) return;
    
    if (currentBreaks.length === 0) {
        currentBreaksDiv.innerHTML = '<p>Нет настроенных перерывов</p>';
        return;
    }
    
    currentBreaksDiv.innerHTML = currentBreaks.map(b => {
        let description = '';
        if (b.break_date) {
            description = `${b.break_date}: ${b.start_time?.substring(0,5)}-${b.end_time?.substring(0,5)}`;
        } else {
            description = `${daysOfWeek[b.day_of_week]}: ${b.start_time?.substring(0,5)}-${b.end_time?.substring(0,5)}`;
        }
        return `
            <div class="break-item" data-day="${b.day_of_week}" data-start="${b.start_time}" data-end="${b.end_time}" data-date="${b.break_date || ''}">
                <span> ${description} ${b.reason ? `(${b.reason})` : ''}</span>
            </div>
        `;
    }).join('');
}

// Обновление выпадающего списка для удаления дня
function updateRemoveDaySelect() {
    const daySelect = document.getElementById('dayToRemoveSelect');
    if (!daySelect) return;
    
    if (currentSchedule.length === 0) {
        daySelect.innerHTML = '<option value="">Нет рабочих дней для удаления</option>';
        return;
    }
    
    daySelect.innerHTML = '<option value="">Выберите день для удаления</option>';
    currentSchedule.forEach(day => {
        const option = document.createElement('option');
        option.value = day.day_of_week;
        option.textContent = `${daysOfWeek[day.day_of_week]} (${day.start_time?.substring(0,5)}-${day.end_time?.substring(0,5)})`;
        daySelect.appendChild(option);
    });
}

// Обновление выпадающего списка для удаления перерыва
function updateRemoveBreakSelect() {
    const breakSelect = document.getElementById('breakToRemoveSelect');
    if (!breakSelect) return;
    
    if (currentBreaks.length === 0) {
        breakSelect.innerHTML = '<option value="">Нет перерывов для удаления</option>';
        return;
    }
    
    breakSelect.innerHTML = '<option value="">Выберите перерыв для удаления</option>';
    currentBreaks.forEach((b, index) => {
        const option = document.createElement('option');
        option.value = index;
        let description = '';
        if (b.break_date) {
            description = `${b.break_date}: ${b.start_time?.substring(0,5)}-${b.end_time?.substring(0,5)}`;
        } else {
            description = `${daysOfWeek[b.day_of_week]}: ${b.start_time?.substring(0,5)}-${b.end_time?.substring(0,5)}`;
        }
        option.textContent = description;
        option.dataset.day = b.day_of_week;
        option.dataset.start = b.start_time;
        option.dataset.end = b.end_time;
        option.dataset.date = b.break_date || '';
        breakSelect.appendChild(option);
    });
}

// Отправка заявки
async function sendRequest(requestData) {
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/request`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestData)
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotify('Заявка отправлена администратору!', 'success');
            // Очищаем форму
            document.getElementById('requestReason').value = '';
            // Обновляем список заявок
            await loadRequests();
            return true;
        } else {
            showNotify('Ошибка: ' + data.error, 'error');
            return false;
        }
    } catch (error) {
        console.error('Ошибка отправки заявки:', error);
        showNotify('Ошибка отправки заявки', 'error');
        return false;
    }
}

function showNotify(message, type) {
    if (!notifyDiv) return;
    notifyDiv.textContent = message;
    notifyDiv.style.background = type === 'success' ? '#27ae60' : '#e74c3c';
    setTimeout(() => {
        notifyDiv.textContent = '';
        notifyDiv.style.background = '';
    }, 3000);
}

// Управление полями формы в зависимости от типа заявки
function setupRequestForm() {
    const requestType = document.getElementById('requestType');
    const dayContainer = document.getElementById('daySelectContainer');
    const timeContainer = document.getElementById('timeContainer');
    const dateContainer = document.getElementById('dateContainer');
    const workingContainer = document.getElementById('workingContainer');
    const breakToRemoveContainer = document.getElementById('breakToRemoveContainer');
    const dayToRemoveContainer = document.getElementById('dayToRemoveContainer');
    
    if (!requestType) return;
    
    requestType.addEventListener('change', () => {
        const type = requestType.value;
        
        // Скрываем всё
        if (dayContainer) dayContainer.style.display = 'none';
        if (timeContainer) timeContainer.style.display = 'none';
        if (dateContainer) dateContainer.style.display = 'none';
        if (workingContainer) workingContainer.style.display = 'none';
        if (breakToRemoveContainer) breakToRemoveContainer.style.display = 'none';
        if (dayToRemoveContainer) dayToRemoveContainer.style.display = 'none';
        
        if (type === 'add_day') {
            if (dayContainer) dayContainer.style.display = 'block';
            if (timeContainer) timeContainer.style.display = 'block';
        } else if (type === 'remove_day') {
            if (dayToRemoveContainer) dayToRemoveContainer.style.display = 'block';
        } else if (type === 'add_break') {
            if (dayContainer) dayContainer.style.display = 'block';
            if (timeContainer) timeContainer.style.display = 'block';
        } else if (type === 'remove_break') {
            if (breakToRemoveContainer) breakToRemoveContainer.style.display = 'block';
        } else if (type === 'add_exception') {
            if (dateContainer) dateContainer.style.display = 'block';
            if (workingContainer) workingContainer.style.display = 'block';
            if (timeContainer) timeContainer.style.display = 'block';
        }
    });
}

// Отправка заявки из формы
const sendRequestBtn = document.getElementById('sendRequestBtn');
if (sendRequestBtn) {
    sendRequestBtn.addEventListener('click', async () => {
        const requestType = document.getElementById('requestType').value;
        const reason = document.getElementById('requestReason').value;
        
        const requestData = {
            request_type: requestType,
            reason: reason || null
        };
        
        if (requestType === 'add_day') {
            const dayOfWeek = document.getElementById('requestDayOfWeek').value;
            const startTime = document.getElementById('requestStartTime').value;
            const endTime = document.getElementById('requestEndTime').value;
            
            if (!startTime || !endTime) {
                showNotify('Заполните время начала и окончания', 'error');
                return;
            }
            
            requestData.day_of_week = parseInt(dayOfWeek);
            requestData.start_time = startTime;
            requestData.end_time = endTime;
            
        } else if (requestType === 'remove_day') {
            const daySelect = document.getElementById('dayToRemoveSelect');
            const dayOfWeek = daySelect.value;
            
            if (!dayOfWeek) {
                showNotify('Выберите день для удаления', 'error');
                return;
            }
            
            const dayToRemove = currentSchedule.find(d => d.day_of_week == dayOfWeek);
            if (dayToRemove) {
                requestData.day_of_week = parseInt(dayOfWeek);
                requestData.start_time = dayToRemove.start_time;
                requestData.end_time = dayToRemove.end_time;
            }
            
        } else if (requestType === 'add_break') {
            const dayOfWeek = document.getElementById('requestDayOfWeek').value;
            const startTime = document.getElementById('requestStartTime').value;
            const endTime = document.getElementById('requestEndTime').value;
            
            if (!startTime || !endTime) {
                showNotify('Заполните время начала и окончания перерыва', 'error');
                return;
            }
            
            requestData.day_of_week = parseInt(dayOfWeek);
            requestData.start_time = startTime;
            requestData.end_time = endTime;
            
        } else if (requestType === 'remove_break') {
            const breakSelect = document.getElementById('breakToRemoveSelect');
            const selectedIndex = breakSelect.value;
            const selectedOption = breakSelect.options[breakSelect.selectedIndex];
            
            if (!selectedIndex || selectedIndex === '') {
                showNotify('Выберите перерыв для удаления', 'error');
                return;
            }
            
            requestData.day_of_week = parseInt(selectedOption.dataset.day);
            requestData.start_time = selectedOption.dataset.start;
            requestData.end_time = selectedOption.dataset.end;
            if (selectedOption.dataset.date) {
                requestData.break_date = selectedOption.dataset.date;
            }
            
        } else if (requestType === 'add_exception') {
            const exceptionDate = document.getElementById('requestDate').value;
            const isWorking = document.getElementById('requestIsWorking').value;
            const startTime = document.getElementById('requestStartTime').value;
            const endTime = document.getElementById('requestEndTime').value;
            
            if (!exceptionDate) {
                showNotify('Выберите дату', 'error');
                return;
            }
            
            requestData.exception_date = exceptionDate;
            requestData.is_working = parseInt(isWorking);
            if (startTime && endTime) {
                requestData.start_time = startTime;
                requestData.end_time = endTime;
            }
        }
        
        await sendRequest(requestData);
        
        // Очищаем поля
        const startTimeInput = document.getElementById('requestStartTime');
        const endTimeInput = document.getElementById('requestEndTime');
        const dateInput = document.getElementById('requestDate');
        if (startTimeInput) startTimeInput.value = '';
        if (endTimeInput) endTimeInput.value = '';
        if (dateInput) dateInput.value = '';
    });
}

// Выход
const logoutLink = document.getElementById('logout-link');
if (logoutLink) {
    logoutLink.addEventListener('click', (e) => {
        e.preventDefault();
        if (typeof logout === 'function') logout();
    });
}

// Инициализация
document.addEventListener('DOMContentLoaded', async () => {
    console.log('DOM загружен, начинаем инициализацию...');
    setupRequestForm();
    await loadDoctorSchedule();
    await loadRequests();
});