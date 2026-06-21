const API_BASE_URL = 'http://localhost:3001';

// Дни недели
const daysOfWeek = [
    { value: 0, name: 'Воскресенье' },
    { value: 1, name: 'Понедельник' },
    { value: 2, name: 'Вторник' },
    { value: 3, name: 'Среда' },
    { value: 4, name: 'Четверг' },
    { value: 5, name: 'Пятница' },
    { value: 6, name: 'Суббота' }
];

let currentDoctorId = null;
let currentSchedule = [];
let currentBreaks = [];
let currentExceptions = [];

// Загрузка списка врачей (только активных)
async function loadDoctors() {
    const select = document.getElementById('doctorSelect');
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctors`);
        const doctors = await response.json();
        
        // Фильтруем только активных врачей (is_active === 1)
        const activeDoctors = doctors.filter(doctor => doctor.is_active === 1 || doctor.is_active === true);
        
        select.innerHTML = '<option value="">-- Выберите врача --</option>';
        activeDoctors.forEach(doctor => {
            const option = document.createElement('option');
            option.value = doctor.id;
            option.textContent = `${doctor.full_name} (${doctor.specialization})`;
            select.appendChild(option);
        });
        
        select.addEventListener('change', () => {
            currentDoctorId = select.value;
            if (currentDoctorId) {
                loadSchedule();
                document.getElementById('scheduleContent').style.display = 'block';
            } else {
                document.getElementById('scheduleContent').style.display = 'none';
            }
        });
        
    } catch (error) {
        console.error('Ошибка загрузки врачей:', error);
        showNotify('Ошибка загрузки списка врачей', 'error');
    }
}

// Загрузка расписания
async function loadSchedule() {
    if (!currentDoctorId) return;
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/admin/${currentDoctorId}`);
        const data = await response.json();
        
        if (data.success) {
            currentSchedule = data.schedule;
            currentBreaks = data.breaks;
            currentExceptions = data.exceptions;
            
            renderSchedule();
            renderBreaks();
            renderExceptions();
        }
    } catch (error) {
        console.error('Ошибка загрузки расписания:', error);
        showNotify('Ошибка загрузки расписания', 'error');
    }
}

// Отображение базового расписания
function renderSchedule() {
    const container = document.getElementById('daysGrid');
    container.innerHTML = '';
    
    daysOfWeek.forEach(day => {
        const existing = currentSchedule.find(s => s.day_of_week === day.value);
        const startTime = existing ? existing.start_time.substring(0, 5) : '';
        const endTime = existing ? existing.end_time.substring(0, 5) : '';
        
        const card = document.createElement('div');
        card.className = 'day-card';
        card.innerHTML = `
            <h3>${day.name}</h3>
            <div>
                <input type="time" id="start_${day.value}" value="${startTime}" placeholder="Начало" step="900">
                <input type="time" id="end_${day.value}" value="${endTime}" placeholder="Конец" step="900">
            </div>
            <div style="margin-top: 10px;">
                <button class="save-day" data-day="${day.value}">Сохранить</button>
                ${existing ? `<button class="delete-day" data-id="${existing.id}">Удалить</button>` : ''}
            </div>
        `;
        
        container.appendChild(card);
    });
    
    document.querySelectorAll('.save-day').forEach(btn => {
        btn.addEventListener('click', () => saveDaySchedule(btn.dataset.day));
    });
    
    document.querySelectorAll('.delete-day').forEach(btn => {
        btn.addEventListener('click', () => deleteDaySchedule(btn.dataset.id));
    });
}
    
    // Добавляем обработчики
    document.querySelectorAll('.save-day').forEach(btn => {
        btn.addEventListener('click', () => saveDaySchedule(btn.dataset.day));
    });
    
    document.querySelectorAll('.delete-day').forEach(btn => {
        btn.addEventListener('click', () => deleteDaySchedule(btn.dataset.id));
    });

// Сохранение дня расписания
async function saveDaySchedule(dayOfWeek) {
    const startTime = document.getElementById(`start_${dayOfWeek}`).value;
    const endTime = document.getElementById(`end_${dayOfWeek}`).value;
    
    if (!startTime || !endTime) {
        showNotify('Заполните время начала и окончания', 'error');
        return;
    }
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/schedule`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                doctor_id: currentDoctorId,
                day_of_week: parseInt(dayOfWeek),
                start_time: startTime,
                end_time: endTime
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotify('Расписание сохранено!', 'success');
            loadSchedule();
        } else {
            showNotify(data.error || 'Ошибка сохранения', 'error');
        }
    } catch (error) {
        console.error('Ошибка сохранения:', error);
        showNotify('Ошибка сервера', 'error');
    }
}

// Удаление дня расписания
async function deleteDaySchedule(id) {
    if (!confirm('Удалить этот день из расписания?')) return;
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/schedule/${id}`, {
            method: 'DELETE'
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotify('День удалён из расписания', 'success');
            loadSchedule();
        } else {
            showNotify(data.error || 'Ошибка удаления', 'error');
        }
    } catch (error) {
        console.error('Ошибка удаления:', error);
        showNotify('Ошибка сервера', 'error');
    }
}

// Отображение перерывов
function renderBreaks() {
    const container = document.getElementById('breaksList');
    
    if (currentBreaks.length === 0) {
        container.innerHTML = '<p>Нет перерывов</p>';
        return;
    }
    
    container.innerHTML = currentBreaks.map(b => {
        let description = '';
        if (b.break_date) {
            description = `${b.break_date} с ${b.start_time.substring(0,5)} до ${b.end_time.substring(0,5)}`;
        } else {
            const dayName = daysOfWeek.find(d => d.value === b.day_of_week)?.name;
            description = `Каждый ${dayName} с ${b.start_time.substring(0,5)} до ${b.end_time.substring(0,5)}`;
        }
        
        return `
            <div class="break-item">
                <span>${description} ${b.reason ? `(${b.reason})` : ''}</span>
                <button class="delete-btn" data-id="${b.id}" data-type="break">Удалить</button>
            </div>
        `;
    }).join('');
    
    // Добавляем обработчики удаления
    document.querySelectorAll('[data-type="break"]').forEach(btn => {
        btn.addEventListener('click', () => deleteBreak(btn.dataset.id));
    });
}

// Добавление перерыва
document.getElementById('addBreakBtn')?.addEventListener('click', async () => {
    const breakType = document.getElementById('breakType').value;
    const startTime = document.getElementById('breakStart').value;
    const endTime = document.getElementById('breakEnd').value;
    const reason = document.getElementById('breakReason').value;
    
    console.log('Добавление перерыва:', { breakType, startTime, endTime, reason });
    
    if (!startTime || !endTime) {
        showNotify('Заполните время начала и окончания перерыва', 'error');
        return;
    }
    
    const data = {
        doctor_id: parseInt(currentDoctorId),
        start_time: startTime,
        end_time: endTime,
        reason: reason || null
    };
    
    if (breakType === 'specific') {
        const breakDate = document.getElementById('breakDate').value;
        if (!breakDate) {
            showNotify('Выберите дату', 'error');
            return;
        }
        data.break_date = breakDate;
    } else {
        const dayOfWeek = document.getElementById('breakDayOfWeek').value;
        data.day_of_week = parseInt(dayOfWeek);
    }
    
    console.log('Отправка данных:', data);
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/break`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        console.log('Ответ сервера:', result);
        
        if (result.success) {
            showNotify('Перерыв добавлен!', 'success');
            document.getElementById('breakStart').value = '';
            document.getElementById('breakEnd').value = '';
            document.getElementById('breakReason').value = '';
            loadSchedule();
        } else {
            showNotify(result.error || 'Ошибка добавления', 'error');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        showNotify('Ошибка сервера: ' + error.message, 'error');
    }
});

// Удаление перерыва
async function deleteBreak(id) {
    if (!confirm('Удалить этот перерыв?')) return;
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/break/${id}`, {
            method: 'DELETE'
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotify('Перерыв удалён', 'success');
            loadSchedule();
        } else {
            showNotify(data.error || 'Ошибка удаления', 'error');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        showNotify('Ошибка сервера', 'error');
    }
}

// Отображение исключений
function renderExceptions() {
    const container = document.getElementById('exceptionsList');
    
    if (currentExceptions.length === 0) {
        container.innerHTML = '<p>Нет исключений</p>';
        return;
    }
    
    container.innerHTML = currentExceptions.map(e => {
        let description = `${e.exception_date} — ${e.is_working ? 'Работает' : 'НЕ работает'}`;
        if (e.start_time && e.end_time) {
            description += ` (${e.start_time.substring(0,5)}-${e.end_time.substring(0,5)})`;
        }
        if (e.reason) {
            description += ` (${e.reason})`;
        }
        
        return `
            <div class="exception-item">
                <span>${description}</span>
                <button class="delete-btn" data-id="${e.id}" data-type="exception">Удалить</button>
            </div>
        `;
    }).join('');
    
    document.querySelectorAll('[data-type="exception"]').forEach(btn => {
        btn.addEventListener('click', () => deleteException(btn.dataset.id));
    });
}

// Добавление исключения
document.getElementById('addExceptionBtn')?.addEventListener('click', async () => {
    const exceptionDate = document.getElementById('exceptionDate').value;
    const exceptionType = document.getElementById('exceptionType').value;
    const reason = document.getElementById('exceptionReason').value;
    
    if (!exceptionDate) {
        showNotify('Выберите дату', 'error');
        return;
    }
    
    const data = {
        doctor_id: currentDoctorId,
        exception_date: exceptionDate,
        is_working: exceptionType === 'working' ? 1 : 0,
        reason: reason || null
    };
    
    if (exceptionType === 'working') {
        const startTime = document.getElementById('exceptionStart').value;
        const endTime = document.getElementById('exceptionEnd').value;
        if (startTime && endTime) {
            data.start_time = startTime;
            data.end_time = endTime;
        }
    }
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/exception`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success) {
            showNotify('Исключение добавлено!', 'success');
            document.getElementById('exceptionDate').value = '';
            document.getElementById('exceptionReason').value = '';
            document.getElementById('exceptionStart').value = '';
            document.getElementById('exceptionEnd').value = '';
            loadSchedule();
        } else {
            showNotify(result.error || 'Ошибка добавления', 'error');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        showNotify('Ошибка сервера', 'error');
    }
});

// Удаление исключения
async function deleteException(id) {
    if (!confirm('Удалить это исключение?')) return;
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/schedule/exception/${id}`, {
            method: 'DELETE'
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotify('Исключение удалено', 'success');
            loadSchedule();
        } else {
            showNotify(data.error || 'Ошибка удаления', 'error');
        }
    } catch (error) {
        console.error('Ошибка:', error);
        showNotify('Ошибка сервера', 'error');
    }
}

// Управление полями формы
document.getElementById('breakType')?.addEventListener('change', (e) => {
    const dateContainer = document.getElementById('breakDateContainer');
    const dayContainer = document.getElementById('breakDayContainer');
    
    if (e.target.value === 'specific') {
        dateContainer.style.display = 'block';
        dayContainer.style.display = 'none';
    } else {
        dateContainer.style.display = 'none';
        dayContainer.style.display = 'block';
    }
});

document.getElementById('exceptionType')?.addEventListener('change', (e) => {
    const timeContainer = document.getElementById('customTimeContainer');
    timeContainer.style.display = e.target.value === 'working' ? 'flex' : 'none';
});

// Уведомления
function showNotify(message, type) {
    const notify = document.getElementById('notify');
    notify.textContent = message;
    notify.style.background = type === 'success' ? '#27ae60' : '#e74c3c';
    notify.style.color = 'white';
    notify.style.padding = '10px';
    notify.style.borderRadius = '8px';
    
    setTimeout(() => {
        notify.textContent = '';
        notify.style.background = '';
    }, 3000);
}

// Инициализация
document.addEventListener('DOMContentLoaded', () => {
    loadDoctors();
});