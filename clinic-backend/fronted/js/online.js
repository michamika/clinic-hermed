const API_BASE_URL = 'http://localhost:3001';

// Получаем данные пользователя из локального хранилища
const token = localStorage.getItem('token');
const userRole = localStorage.getItem('user_role');
const currentPatientId = localStorage.getItem('patient_id');

console.log('=== ONLINE.JS ЗАГРУЖЕН ===');
console.log('Токен есть?', !!token);
console.log('Роль пользователя:', userRole);
console.log('ID пациента:', currentPatientId);

// Элементы формы
const doctorSelect = document.getElementById('doctor_select');
const serviceSelect = document.getElementById('service_select');
const datetimeInput = document.getElementById('datetime');
const onlineForm = document.getElementById('online-form');
const notify = document.getElementById('notify');

// Элементы для скрытия/отображения
const nameInput = document.querySelector('input[name="name"]');
const birthInput = document.querySelector('input[name="birth"]');
const phoneInput = document.querySelector('input[name="phone"]');

// Поля для даты и времени
let dateInput = null;
let timeSelect = null;

// Адаптация формы для авторизованного пользователя
function adaptFormForUser() {
    console.log('adaptFormForUser вызван, роль:', userRole);
    
    if (token && userRole === 'patient') {
        // Пациент: скрываем поля ФИО, даты рождения, телефона
        if (nameInput) {
            const nameContainer = nameInput.closest('div') || nameInput.parentElement;
            if (nameContainer) nameContainer.style.display = 'none';
        }
        if (birthInput) {
            const birthContainer = birthInput.closest('div') || birthInput.parentElement;
            if (birthContainer) birthContainer.style.display = 'none';
        }
        if (phoneInput) {
            const phoneContainer = phoneInput.closest('div') || phoneInput.parentElement;
            if (phoneContainer) phoneContainer.style.display = 'none';
        }
        
        if (notify) {
            notify.innerHTML = '<p style="color: green;">Вы вошли как пациент. Ваши данные будут привязаны автоматически.</p>';
        }
        
    } else if (token && (userRole === 'admin' || userRole === 'doctor')) {
        if (notify) {
            notify.innerHTML = '<p style="color: orange;">Вы вошли как сотрудник. Вы можете записать нового пациента (гостя).</p>';
        }
    } else {
        if (notify) {
            notify.innerHTML = '<p>Заполните форму для онлайн-записи.</p>';
        }
    }
}

// Создаём отдельные поля для даты и времени
function createDateTimeFields() {
    console.log('createDateTimeFields вызван');
    const form = onlineForm;
    const datetimeField = document.getElementById('datetime');
    
    if (datetimeField) {
        const container = document.createElement('div');
        container.className = 'datetime-container';
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        container.style.gap = '15px';
        container.style.marginBottom = '15px';
        
        const dateField = document.createElement('input');
        dateField.type = 'date';
        dateField.id = 'appointment_date';
        dateField.placeholder = 'Дата';
        dateField.required = true;
        dateField.style.width = '100%';
        dateField.style.padding = '14px';
        dateField.style.fontSize = '16px';
        dateField.style.borderRadius = '8px';
        dateField.style.border = '1px solid #ddd';
        dateField.style.backgroundColor = 'white';
        dateField.style.boxSizing = 'border-box';
        
        const timeField = document.createElement('select');
        timeField.id = 'appointment_time';
        timeField.required = true;
        timeField.style.width = '100%';
        timeField.style.padding = '14px';
        timeField.style.fontSize = '16px';
        timeField.style.borderRadius = '8px';
        timeField.style.border = '1px solid #ddd';
        timeField.style.backgroundColor = 'white';
        timeField.style.boxSizing = 'border-box';
        
        const defaultOption = document.createElement('option');
        defaultOption.value = '';
        defaultOption.textContent = 'Сначала выберите дату';
        timeField.appendChild(defaultOption);
        
        container.appendChild(dateField);
        container.appendChild(timeField);
        
        datetimeField.style.display = 'none';
        datetimeField.parentNode.insertBefore(container, datetimeField.nextSibling);
        
        dateInput = dateField;
        timeSelect = timeField;
        
        dateInput.addEventListener('change', () => {
            console.log('Дата изменена:', dateInput.value);
            loadAvailableSlots();
        });
        
        if (doctorSelect) {
            doctorSelect.addEventListener('change', () => {
                console.log('Врач изменён:', doctorSelect.value);
                if (dateInput && dateInput.value) {
                    loadAvailableSlots();
                }
            });
        }
    } else {
        console.log('datetimeField не найден');
    }
}

// Загрузка врачей и услуг
async function loadDoctorsAndServices() {
    console.log('loadDoctorsAndServices вызван');
    
    let fetchMethod;
    let doctorsUrl;
    let servicesUrl;
    let isAdminOrDoctor = (userRole === 'admin' || userRole === 'doctor');
    
    if (isAdminOrDoctor && token) {
        fetchMethod = authFetch;
        doctorsUrl = `${API_BASE_URL}/api/doctors`;
        servicesUrl = `${API_BASE_URL}/api/services`;
    } else {
        fetchMethod = fetch;
        doctorsUrl = `${API_BASE_URL}/api/public/doctors`;
        servicesUrl = `${API_BASE_URL}/api/public/services`;
    }
    
    console.log('Загрузка врачей и услуг через:', fetchMethod.name || 'fetch');

    try {
        const [doctorsRes, servicesRes] = await Promise.all([
            fetchMethod(doctorsUrl),
            fetchMethod(servicesUrl)
        ]);
        
        console.log('Статус врачей:', doctorsRes.status);
        console.log('Статус услуг:', servicesRes.status);
        
        if (!doctorsRes.ok || !servicesRes.ok) {
            throw new Error(`Ошибка загрузки данных: ${doctorsRes.status || servicesRes.status}`);
        }

        const doctors = await doctorsRes.json();
        const services = await servicesRes.json();
        
        console.log('Загружено врачей:', doctors.length);
        console.log('Загружено услуг:', services.length);
        
        if (doctorSelect) {
            doctorSelect.innerHTML = '<option value="">Выберите врача</option>';
            
            const activeDoctors = isAdminOrDoctor ? doctors.filter(d => d.is_active === 1) : doctors;
            
            activeDoctors.forEach(doctor => {
                const option = document.createElement('option');
                option.value = doctor.id;
                option.textContent = `${doctor.full_name} (${doctor.specialization})`;
                doctorSelect.appendChild(option);
            });
        }
        
        if (serviceSelect) {
            serviceSelect.innerHTML = '<option value="">Выберите услугу</option>';
            
            const activeServices = isAdminOrDoctor ? services.filter(s => s.is_active === 1) : services;
            
            activeServices.forEach(service => {
                const option = document.createElement('option');
                option.value = service.id;
                option.textContent = `${service.name} (${service.price} ₸)`;
                serviceSelect.appendChild(option);
            });
        }
        
    } catch (error) {
        console.error('Ошибка загрузки данных для записи:', error);
        if (notify) notify.innerHTML = '<p class="error">Ошибка загрузки данных для записи. Проверьте консоль.</p>';
    }
}

// Загрузка доступных слотов
async function loadAvailableSlots() {
    console.log('loadAvailableSlots вызван');
    
    if (!timeSelect) {
        console.log('timeSelect не найден');
        return;
    }
    
    const doctorId = doctorSelect?.value;
    const date = dateInput?.value;
    
    console.log('Параметры:', { doctorId, date });
    
    if (!doctorId || !date) {
        timeSelect.innerHTML = '<option value="">Сначала выберите врача и дату</option>';
        return;
    }
    
    timeSelect.innerHTML = '<option value="">Загрузка свободных слотов...</option>';
    
    try {
        const response = await fetch(`${API_BASE_URL}/api/schedule/available-slots?doctor_id=${doctorId}&date=${date}`);
        console.log('Ответ сервера статус:', response.status);
        
        if (!response.ok) {
            throw new Error(`HTTP ошибка: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('Данные слотов:', data);
        
        if (data.success && data.availableSlots) {
            const slots = data.availableSlots;
            
            if (slots.length === 0) {
                timeSelect.innerHTML = '<option value="">Нет свободных слотов на эту дату</option>';
            } else {
                timeSelect.innerHTML = '<option value="">Выберите время</option>';
                slots.forEach(slot => {
                    const option = document.createElement('option');
                    option.value = slot;
                    option.textContent = slot;
                    timeSelect.appendChild(option);
                });
            }
        } else {
            console.error('Ошибка в данных:', data);
            timeSelect.innerHTML = '<option value="">Ошибка загрузки слотов</option>';
        }
    } catch (error) {
        console.error('Ошибка загрузки слотов:', error);
        timeSelect.innerHTML = '<option value="">Ошибка: ' + error.message + '</option>';
    }
}

// Отправка формы записи
onlineForm.addEventListener('submit', async function(e) {
    e.preventDefault();
    console.log('Форма отправлена');
    
    const form = e.target;
    if (notify) notify.textContent = 'Обработка...';
    
    const appointmentDate = dateInput?.value;
    const appointmentTime = timeSelect?.value;
    
    console.log('Выбранная дата:', appointmentDate);
    console.log('Выбранное время:', appointmentTime);
    
    if (!appointmentDate || !appointmentTime) {
        if (notify) notify.textContent = 'Пожалуйста, выберите дату и время приёма';
        return;
    }
    
    const appointmentDatetime = `${appointmentDate} ${appointmentTime}:00`;
    console.log('Полная дата/время:', appointmentDatetime);
    
    let url;
    let headers = { 'Content-Type': 'application/json' };
    let bodyData;
    
    if (token && (userRole === 'patient' || userRole === 'admin' || userRole === 'doctor')) {
        console.log('Отправка как авторизованный пользователь, роль:', userRole);
        url = `${API_BASE_URL}/api/appointments`;
        headers['Authorization'] = `Bearer ${token}`;
        
        bodyData = {
            doctor_id: form.doctor.value,
            service_id: form.service.value,
            appointment_datetime: appointmentDatetime,
        };
        
        if (userRole === 'patient') {
            bodyData.patient_id = currentPatientId;
            console.log('Отправка patient_id:', currentPatientId);
        } else if (userRole === 'admin' || userRole === 'doctor') {
            bodyData.client_name = form.name?.value;
            bodyData.birth_date = form.birth?.value;
            bodyData.client_phone = form.phone?.value;
        }
    } else {
        console.log('Отправка как гость');
        url = `${API_BASE_URL}/api/appointments/public`;
        
        bodyData = {
            client_name: form.name.value,
            birth_date: form.birth.value,
            client_phone: form.phone.value,
            appointment_datetime: appointmentDatetime,
            doctor_id: form.doctor.value,
            service_id: form.service.value
        };
    }
    
    console.log('URL:', url);
    console.log('Body:', bodyData);
    
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(bodyData)
        });
        
        console.log('Ответ статус:', response.status);
        const data = await response.json();
        console.log('Ответ данные:', data);
        
        if (!response.ok) {
            if (response.status === 401 || response.status === 403) {
                if (token && typeof logout === 'function') {
                    logout();
                    throw new Error('Сессия истекла. Пожалуйста, войдите снова.');
                }
            }
            throw new Error(data.message || data.error || `Ошибка ${response.status}`);
        }
        
        if (data.success) {
            if (notify) notify.textContent = `${data.message || 'Запись успешно добавлена!'}`;
            onlineForm.reset();
            if (dateInput) dateInput.value = '';
            if (timeSelect) timeSelect.innerHTML = '<option value="">Сначала выберите дату</option>';
        } else {
            if (notify) notify.textContent = 'Ошибка: ' + (data.message || data.error || 'Неизвестная ошибка записи');
        }
    } catch (error) {
        console.error('Ошибка при отправке записи:', error);
        if (notify) notify.textContent = 'Ошибка при отправке записи: ' + error.message;
    }
});

// Инициализация
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM загружен');
    adaptFormForUser();
    loadDoctorsAndServices();
    createDateTimeFields();
});