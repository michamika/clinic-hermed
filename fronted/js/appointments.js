const API_BASE_URL = 'http://localhost:3001'; 
const appointmentsList = document.getElementById('appointments-list');
const notify = document.getElementById('notify');

// Элементы фильтрации
const filterForm = document.getElementById('filter-form');
const filterDoctorSelect = document.getElementById('filter_doctor');

// Элементы модального окна
const editModal = document.getElementById('edit-modal');
const closeModalBtn = editModal.querySelector('.close-btn');
const editForm = document.getElementById('edit-appointment-form');

// Элементы формы редактирования
const editDoctorSelect = document.getElementById('edit_doctor_select');
const editServiceSelect = document.getElementById('edit_service_select');

// Кэш для данных, чтобы не запрашивать их повторно
let cachedDoctors = [];
let cachedServices = [];

// ИНИЦИАЛИЗАЦИЯ И ЗАГРУЗКА СПИСКОВ (КЭШИРОВАНИЕ) 

document.addEventListener('DOMContentLoaded', () => {
    loadLists(); 
    // Загрузка записей по умолчанию
    loadAppointments(); 
    
    // Настройка обработчиков
    filterForm.addEventListener('submit', function(e) {
        e.preventDefault();
        loadAppointments(); 
    });
    
    // Делегирование событий для кнопок "Редактировать" / "Отменить"
    appointmentsList.addEventListener('click', handleAppointmentActions);
    
    // Обработчик модального окна
    closeModalBtn.addEventListener('click', () => editModal.style.display = 'none');
    window.addEventListener('click', (event) => {
        if (event.target === editModal) {
            editModal.style.display = 'none';
        }
    });

    // Обработчик формы сохранения (PUT)
    editForm.addEventListener('submit', saveAppointmentChanges);

    // Обработчик кнопки выхода (из auth.js)
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn && typeof logout === 'function') {
        logoutBtn.addEventListener('click', function(e) {
            e.preventDefault();
            logout();
        });
    }
});


// Загружать врачей и услуги, кэширует их и заполняет select
async function loadLists() {
    await loadDoctors();
    await loadServices();
}

async function loadDoctors() {
    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctors`); 
        cachedDoctors = await response.json(); // КЭШ
        
        // Заполняем select для фильтрации
        cachedDoctors.forEach(doctor => {
            const option = document.createElement('option');
            option.value = doctor.id;
            option.textContent = `${doctor.full_name} (${doctor.specialization})`; 
            filterDoctorSelect.appendChild(option);
        });

        // Заполняем select для редактирования
        fillSelectOptions(editDoctorSelect, cachedDoctors, 'full_name');

    } catch (error) {
        console.error("Ошибка загрузки врачей:", error);
    }
}

async function loadServices() {
    try {
        const response = await authFetch(`${API_BASE_URL}/api/services`);
        cachedServices = await response.json(); // КЭШ
        
        // Заполняем select для редактирования
        fillSelectOptions(editServiceSelect, cachedServices, 'name');
    } catch (error) {
        console.error("Ошибка загрузки услуг:", error);
    }
}

// Вспомогательная функция для заполнения select
function fillSelectOptions(selectElement, data, fieldName) {
    selectElement.innerHTML = '';
    data.forEach(item => {
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = item[fieldName];
        selectElement.appendChild(opt);
    });
}

// ЗАГРУЗКА И ОТОБРАЖЕНИЕ ЗАПИСЕЙ 


async function loadAppointments() {
    notify.textContent = 'Загрузка записей...';
    appointmentsList.innerHTML = '';
    
    // Сбор параметров фильтрации
    const date = document.getElementById('filter_date').value;
    const doctorId = document.getElementById('filter_doctor').value;
    const status = document.getElementById('filter_status').value;

    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (doctorId) params.append('doctorId', doctorId);
    if (status) params.append('status', status);

    let url = `${API_BASE_URL}/api/appointments?${params.toString()}`;

    try {
        const response = await authFetch(url);
        if (!response.ok) throw new Error(`Ошибка: ${response.status}`);
        
        const appointments = await response.json();
        
        if (appointments.length === 0) {
            appointmentsList.innerHTML = '<li>Нет записей, соответствующих критериям.</li>';
            notify.textContent = 'Записи загружены.';
            return;
        }

        appointments.forEach(a => {
            const dt = new Date(a.appointment_datetime);
            const formattedDateTime = dt.toLocaleDateString('ru-RU') + ' в ' + dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            const isCancellable = a.status === 'запланирована';
            
            const li = document.createElement('li');
            li.className = `appointment-item status-${a.status.toLowerCase()}`;
            li.innerHTML = `
                <div>
                    <strong>${formattedDateTime}</strong> — Статус: <strong>${a.status}</strong> <br>
                    Пациент: ${a.patient_name} <br>
                    Врач: ${a.doctor_name} / Услуга: ${a.service_name}
                </div>
                <div class="actions">
                    <button class="btn btn-edit" data-id="${a.id}" data-patient="${a.patient_name}">Редактировать</button>
                    <button class="btn btn-cancel" data-id="${a.id}" ${!isCancellable ? 'disabled' : ''}>Отменить</button>
                </div>
            `;
            
            appointmentsList.appendChild(li);
        });
        notify.textContent = `Загружено записей: ${appointments.length}`;

    } catch (error) {
        console.error('Ошибка загрузки записей:', error);
        notify.textContent = `Ошибка загрузки расписания: ${error.message}`;
    }
}


//  ОБРАБОТЧИКИ ДЕЙСТВИЙ (ОТМЕНА И РЕДАКТИРОВАНИЕ) 


function handleAppointmentActions(e) {
    const btn = e.target;
    const id = btn.dataset.id;
    
    if (btn.classList.contains('btn-cancel')) {
        cancelAppointment(id);
    } else if (btn.classList.contains('btn-edit')) {
        openEditModal(id); 
    }
}

async function cancelAppointment(appointmentId) {
    if (!confirm('Вы уверены, что хотите отменить эту запись?')) return;
    
    notify.textContent = 'Отмена записи...';

    try {
        const response = await authFetch(`${API_BASE_URL}/api/appointments/${appointmentId}`, {
            method: 'DELETE' 
        });

        const data = await response.json();

        if (response.ok && data.success) {
            notify.textContent = 'Запись успешно отменена!';
        } else {
            notify.textContent = 'Ошибка отмены: ' + (data.error || 'Неизвестная ошибка.');
        }
        
        loadAppointments(); // Перезагрузка списка
        
    } catch (error) {
        notify.textContent = 'Ошибка сервера при отмене записи.';
        console.error('Ошибка отмены записи:', error);
    }
}


// ЛОГИКА РЕДАКТИРОВАНИЯ 

async function openEditModal(appointmentId) {
    notify.textContent = 'Загрузка данных для редактирования...';
    try {
        // Запрос одной записи 
        const response = await authFetch(`${API_BASE_URL}/api/appointments/${appointmentId}`);
        const data = await response.json();
        
        if (!data || data.error) throw new Error(data.error || 'Не удалось получить данные записи.');

        // Заполнение формы
        document.getElementById('edit_appointment_id').value = data.id;
        document.getElementById('edit-patient-name').textContent = data.patient_name;
        
        // Заполнение select'ов (значения берутся из кэша, но устанавливаются по ID)
        document.getElementById('edit_doctor_select').value = data.doctor_id; 
        document.getElementById('edit_service_select').value = data.service_id;
        
        // Форматируем дату для input[datetime-local] (нужен формат YYYY-MM-DDThh:mm)
        const dt = new Date(data.appointment_datetime);
        const localDateTime = new Date(dt.getTime() - (dt.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
        document.getElementById('edit_appointment_date').value = localDateTime;
        
        document.getElementById('edit_status_select').value = data.status;
        document.getElementById('edit_notes').value = data.notes || '';
        
        // Открытие модального окна
        editModal.style.display = 'block';
        notify.textContent = ''; // Очищаем уведомление

    } catch (error) {
        notify.textContent = 'Ошибка при загрузке данных записи для редактирования.';
        console.error('Ошибка загрузки записи:', error);
    }
}


async function saveAppointmentChanges(e) {
    e.preventDefault();
    notify.textContent = 'Сохранение изменений...';
    
    const id = document.getElementById('edit_appointment_id').value;
    
    const updatedData = {
        doctor_id: document.getElementById('edit_doctor_select').value,
        service_id: document.getElementById('edit_service_select').value,
        appointment_datetime: document.getElementById('edit_appointment_date').value,
        status: document.getElementById('edit_status_select').value,
        notes: document.getElementById('edit_notes').value
    };

    try {
        // PUT-запрос на бэкенд
        const response = await authFetch(`${API_BASE_URL}/api/appointments/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedData)
        });

        const data = await response.json();

        if (response.ok && data.success) {
            notify.textContent = 'Изменения сохранены!';
            editModal.style.display = 'none';
            loadAppointments(); // Перезагрузить список, чтобы увидеть изменения
        } else {
            notify.textContent = 'Ошибка сохранения: ' + (data.error || data.message);
        }

    } catch (error) {
        notify.textContent = 'Ошибка сервера при сохранении изменений.';
        console.error('Ошибка сохранения:', error);
    }
}