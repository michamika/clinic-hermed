const API_BASE_URL = 'http://localhost:3001';

// Проверка прав администратора
const token = localStorage.getItem('token');
const userRole = localStorage.getItem('user_role');

if (!token || userRole !== 'admin') {
    if (typeof logout === 'function') {
        logout();
    } else {
        localStorage.clear();
        window.location.href = 'login.html';
    }
}

console.log('admin_requests.js загружен');

// Элементы DOM
const notifyDiv = document.getElementById('notify');
const pendingListDiv = document.getElementById('pendingRequestsList');
const historyListDiv = document.getElementById('historyRequestsList');

// Модальное окно
const modal = document.getElementById('requestModal');
const closeBtn = document.querySelector('.close-btn');
const approveBtn = document.getElementById('approveBtn');
const rejectBtn = document.getElementById('rejectBtn');
const commentSection = document.getElementById('commentSection');
const adminComment = document.getElementById('adminComment');

let currentRequestId = null;
let currentRequestData = null;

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

// Типы заявок
const requestTypes = {
    'add_day': 'Добавление рабочего дня',
    'remove_day': 'Удаление рабочего дня',
    'add_break': 'Добавление перерыва',
    'remove_break': 'Удаление перерыва',
    'add_exception': 'Исключение'
};

// Загрузка заявок
async function loadRequests() {
    await loadPendingRequests();
    await loadHistoryRequests();
}

// Загрузка ожидающих заявок
async function loadPendingRequests() {
    if (!pendingListDiv) return;
    
    pendingListDiv.innerHTML = '<p>Загрузка заявок...</p>';
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/admin/requests`);
        const data = await response.json();
        
        console.log('Ожидающие заявки:', data);
        
        if (data.success && data.requests && data.requests.length > 0) {
            pendingListDiv.innerHTML = data.requests.map(r => renderRequestCard(r)).join('');
            attachCardClickHandlers();
        } else {
            pendingListDiv.innerHTML = '<p>Нет заявок, ожидающих рассмотрения</p>';
        }
    } catch (error) {
        console.error('Ошибка загрузки заявок:', error);
        pendingListDiv.innerHTML = '<p>Ошибка загрузки заявок</p>';
    }
}

// Загрузка истории заявок
async function loadHistoryRequests() {
    if (!historyListDiv) return;
    
    historyListDiv.innerHTML = '<p>Загрузка...</p>';
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/admin/requests-history`);
        const data = await response.json();
        
        console.log('История заявок:', data);
        
        if (data.success && data.requests && data.requests.length > 0) {
            historyListDiv.innerHTML = data.requests.map(r => renderRequestCard(r, true)).join('');
        } else {
            historyListDiv.innerHTML = '<p>История заявок пуста</p>';
        }
    } catch (error) {
        console.error('Ошибка загрузки истории:', error);
        historyListDiv.innerHTML = '<p>Ошибка загрузки истории</p>';
    }
}

// Рендер карточки заявки
function renderRequestCard(request, isHistory = false) {
    let details = '';
    if (request.request_type === 'add_day' || request.request_type === 'remove_day') {
        const dayName = daysOfWeek[request.day_of_week] || request.day_of_week;
        details = `${dayName}: ${request.start_time ? request.start_time.substring(0,5) : '?'}-${request.end_time ? request.end_time.substring(0,5) : '?'}`;
    } else if (request.request_type === 'add_break' || request.request_type === 'remove_break') {
        const dayName = daysOfWeek[request.day_of_week] || request.day_of_week;
        details = `${dayName}: ${request.start_time ? request.start_time.substring(0,5) : '?'}-${request.end_time ? request.end_time.substring(0,5) : '?'}`;
    } else if (request.request_type === 'add_exception') {
        details = `${request.exception_date}: ${request.is_working ? 'Работает' : 'НЕ работает'}`;
    }
    
    let typeClass = (request.request_type === 'add_day' || request.request_type === 'add_break' || request.request_type === 'add_exception') ? 'add' : 'remove';
    
    let statusText = '';
    let statusClass = '';
    if (request.status === 'pending') {
        statusText = 'Ожидает рассмотрения';
        statusClass = 'pending';
    } else if (request.status === 'approved') {
        statusText = 'Одобрено';
        statusClass = 'approved';
    } else if (request.status === 'rejected') {
        statusText = 'Отклонено';
        statusClass = 'rejected';
    }
    
    return `
        <div class="request-card ${statusClass}" data-id="${request.id}" data-history="${isHistory}">
            <div class="request-header">
                <span class="request-doctor">${request.doctor_name || 'Врач'}</span>
                <span class="request-date">${new Date(request.created_at).toLocaleString()}</span>
            </div>
            <div class="request-type ${typeClass}">${requestTypes[request.request_type] || request.request_type}</div>
            <div class="request-details">${details}</div>
            ${request.reason ? `<div class="request-reason">Причина: ${request.reason}</div>` : ''}
            <div class="request-status status-${statusClass}">${statusText}</div>
            ${request.admin_comment ? `<div class="request-reason">Комментарий: ${request.admin_comment}</div>` : ''}
        </div>
    `;
}

// Обработчики кликов по карточкам
function attachCardClickHandlers() {
    document.querySelectorAll('.request-card[data-history="false"]').forEach(card => {
        card.addEventListener('click', async () => {
            const requestId = card.dataset.id;
            await openRequestModal(requestId);
        });
    });
}

// Открытие модального окна с деталями заявки
async function openRequestModal(requestId) {
    currentRequestId = requestId;
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/admin/request/${requestId}`);
        const data = await response.json();
        
        if (data.success && data.request) {
            currentRequestData = data.request;
            displayRequestDetails(data.request);
            modal.style.display = 'flex';
        } else {
            showNotify('Ошибка загрузки деталей заявки', 'error');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        showNotify('Ошибка загрузки', 'error');
    }
}

// Отображение деталей заявки в модальном окне
function displayRequestDetails(request) {
    const container = document.getElementById('requestDetails');
    
    let details = '';
    if (request.request_type === 'add_day' || request.request_type === 'remove_day') {
        const dayName = daysOfWeek[request.day_of_week] || request.day_of_week;
        details = `${dayName}: ${request.start_time ? request.start_time.substring(0,5) : '?'}-${request.end_time ? request.end_time.substring(0,5) : '?'}`;
    } else if (request.request_type === 'add_break' || request.request_type === 'remove_break') {
        const dayName = daysOfWeek[request.day_of_week] || request.day_of_week;
        details = `${dayName}: ${request.start_time ? request.start_time.substring(0,5) : '?'}-${request.end_time ? request.end_time.substring(0,5) : '?'}`;
    } else if (request.request_type === 'add_exception') {
        details = `${request.exception_date}: ${request.is_working ? 'Работает' : 'НЕ работает'}`;
    }
    
    container.innerHTML = `
        <p><strong>Врач:</strong> ${request.doctor_name || 'Врач'}</p>
        <p><strong>Тип заявки:</strong> ${requestTypes[request.request_type] || request.request_type}</p>
        <p><strong>Детали:</strong> ${details}</p>
        ${request.reason ? `<p><strong>Причина:</strong> ${request.reason}</p>` : ''}
        <p><strong>Дата подачи:</strong> ${new Date(request.created_at).toLocaleString()}</p>
    `;
    
    commentSection.style.display = 'block';
    adminComment.value = '';
}

// Одобрение заявки
approveBtn.addEventListener('click', async () => {
    const comment = adminComment.value;
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/admin/approve/${currentRequestId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ admin_comment: comment || null })
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotify('Заявка одобрена и применена!', 'success');
            modal.style.display = 'none';
            await loadRequests();
        } else {
            showNotify('Ошибка: ' + data.error, 'error');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        showNotify('Ошибка сервера', 'error');
    }
});

// Отклонение заявки
rejectBtn.addEventListener('click', async () => {
    const comment = adminComment.value;
    
    if (!comment) {
        if (!confirm('Вы не указали причину отклонения. Всё равно отклонить?')) {
            return;
        }
    }
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/admin/reject/${currentRequestId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ admin_comment: comment || 'Отклонено администратором' })
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotify('Заявка отклонена', 'success');
            modal.style.display = 'none';
            await loadRequests();
        } else {
            showNotify('Ошибка: ' + data.error, 'error');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        showNotify('Ошибка сервера', 'error');
    }
});

// Закрытие модального окна
closeBtn.addEventListener('click', () => {
    modal.style.display = 'none';
});

window.addEventListener('click', (event) => {
    if (event.target === modal) {
        modal.style.display = 'none';
    }
});

// Вкладки
const tabBtns = document.querySelectorAll('.tab-btn');
const pendingTab = document.getElementById('pendingTab');
const historyTab = document.getElementById('historyTab');

tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        if (tab === 'pending') {
            pendingTab.style.display = 'block';
            historyTab.style.display = 'none';
        } else {
            pendingTab.style.display = 'none';
            historyTab.style.display = 'block';
        }
    });
});

function showNotify(message, type) {
    if (!notifyDiv) return;
    notifyDiv.textContent = message;
    notifyDiv.style.background = type === 'success' ? '#27ae60' : '#e74c3c';
    setTimeout(() => {
        notifyDiv.textContent = '';
        notifyDiv.style.background = '';
    }, 3000);
}

// Инициализация
document.addEventListener('DOMContentLoaded', () => {
    loadRequests();
});