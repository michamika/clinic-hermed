// Логика личного кабинета пациента

// КОНФИГУРАЦИЯ 
const API_BASE_URL = 'http://localhost:3001';

// ЭЛЕМЕНТЫ DOM
const menuLinks = document.querySelectorAll('.menu a');
const profileSection = document.getElementById('profile-section');
const appointmentsSection = document.getElementById('appointments-section');
const infoContainer = document.getElementById('patient-info');
const listContainer = document.getElementById('my-appointments-list');
const logoutLink = document.getElementById('logout-btn');

// Элементы модального окна редактирования
const editModal = document.getElementById('edit-profile-modal'); 
const editForm = document.getElementById('edit-profile-form'); 
const closeModal = document.querySelector('.modal .close-button');
const editProfileBtn = document.getElementById('edit-profile-btn');

// Получаем секцию истории (она будет добавлена в HTML)
const recordsSection = document.getElementById('records-section');
const recordsContainer = document.getElementById('records-list');

// Инициализация и проверка роли 
document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    const userRole = localStorage.getItem('user_role');
   
    // ПРОВЕРКА: Если нет токена или роль не 'patient', выкидываем
    if (!token || userRole !== 'patient') {
        if (typeof logout === 'function') {
            logout();
        } else {
            localStorage.clear();
            window.location.href = 'login.html';
        }
        return;
    }
   
    // Загружаем данные по умолчанию (при загрузке страницы активен Профиль)
    loadPatientData();
   
    // Обработчик выхода 
    if (logoutLink) {
        logoutLink.addEventListener('click', (e) => {
            e.preventDefault();
            if (typeof logout === 'function') {
                logout();
            } else {
                localStorage.clear();
                window.location.href = 'login.html';
            }
        });
    }

    // Обработчик навигации 
    menuLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
           
            // Сброс активного класса у всех ссылок
            menuLinks.forEach(l => l.classList.remove('active'));
            this.classList.add('active');

            // Скрываем все секции
            if (profileSection) profileSection.style.display = 'none';
            if (appointmentsSection) appointmentsSection.style.display = 'none';
            if (recordsSection) recordsSection.style.display = 'none';

            // Определение, какую секцию показать
            if (this.id === 'profile-link') {
                if (profileSection) profileSection.style.display = 'block';
                loadPatientData();
            } else if (this.id === 'appointments-link') {
                if (appointmentsSection) appointmentsSection.style.display = 'block';
                loadMyAppointments();
            } else if (this.id === 'records-link') {
                if (recordsSection) recordsSection.style.display = 'block';
                loadMedicalRecords();
            }
        });
    });
   
    // Кнопка "Редактировать"
    if (editProfileBtn) {
        editProfileBtn.addEventListener('click', openEditModal);
    }

    // Форма редактирования
    if (editForm) {
        editForm.addEventListener('submit', saveProfileChanges);
    }
   
    // Закрытие модального окна
    if (closeModal) {
        closeModal.addEventListener('click', () => editModal.style.display = 'none');
    }

    // Закрытие по клику вне окна
    if (editModal) {
        window.addEventListener('click', (event) => {
            if (event.target === editModal) {
                editModal.style.display = 'none';
            }
        });
    }
});

// Загрузка данных пациента (GET /api/patient/me)
async function loadPatientData() {
    if (infoContainer) infoContainer.innerHTML = 'Загрузка...';

    try {
        const response = await authFetch(`${API_BASE_URL}/api/patient/me`);

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Ошибка сервера: ${response.status} - ${errorText.substring(0, 50)}...`);
        }

        const patient = await response.json();
       
        // Сохраняем ID пациента для бронирования
        localStorage.setItem('patient_id', patient.id);

        // Форматирование даты
        const formattedDob = patient.dob
            ? new Date(patient.dob).toLocaleDateString('ru-RU')
            : 'Не указана';

        // Отображение данных
        if (infoContainer) infoContainer.innerHTML = `
            <h3>${patient.full_name}</h3>
            <p><strong>ID:</strong> ${patient.id}</p>
            <p><strong>Email:</strong> ${patient.email}</p>
            <p><strong>Телефон:</strong> ${patient.phone || 'Не указан'}</p>
            <p><strong>Дата рождения:</strong> ${formattedDob}</p>
            <p><strong>Пол:</strong> ${patient.gender || 'Не указан'}</p>
        `;
       
        // Показываем кнопку редактирования после загрузки
        if (editProfileBtn) editProfileBtn.style.display = 'block';

    } catch (error) {
        console.error('Ошибка в loadPatientData:', error);
        if (infoContainer) infoContainer.innerHTML = `<p style="color: red;">Не удалось загрузить личные данные. Ошибка: ${error.message}</p>`;
    }
}

// Редактирование профиля (PUT /api/patient/me)
async function openEditModal() {
    try {
        const response = await authFetch(`${API_BASE_URL}/api/patient/me`);
        const patient = await response.json();
       
        document.getElementById('edit_full_name').value = patient.full_name;
        document.getElementById('edit_phone').value = patient.phone || '';
       
        if (patient.dob) {
            document.getElementById('edit_dob').value = patient.dob.split('T')[0];
        } else {
            document.getElementById('edit_dob').value = '';
        }
       
        document.getElementById('edit_gender').value = patient.gender || '';
       
        if (editModal) {
            const notify = document.getElementById('edit-notify');
            if (notify) notify.textContent = '';
            editModal.style.display = 'block';
        }

    } catch (error) {
        alert('Не удалось загрузить данные для редактирования.');
        console.error('Ошибка при открытии модального окна:', error);
    }
}

async function saveProfileChanges(e) {
    e.preventDefault();
   
    const notify = document.getElementById('edit-notify');
    if (notify) notify.textContent = 'Сохранение...';

    const updatedData = {
        full_name: document.getElementById('edit_full_name').value,
        phone: document.getElementById('edit_phone').value,
        dob: document.getElementById('edit_dob').value,
        gender: document.getElementById('edit_gender').value,
    };

    try {
        const response = await authFetch(`${API_BASE_URL}/api/patient/me`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedData)
        });

        const data = await response.json();

        if (response.ok && data.success) {
            if (notify) notify.textContent = 'Данные успешно обновлены!';
            loadPatientData();
            setTimeout(() => { if (editModal) editModal.style.display = 'none'; }, 1500);
        } else {
            if (notify) notify.textContent = 'Ошибка: ' + (data.error || 'Неизвестная ошибка.');
        }

    } catch (error) {
        if (notify) notify.textContent = 'Ошибка сервера при сохранении.';
        console.error('Ошибка сохранения профиля:', error);
    }
}

// Загрузка записей пациента (GET /api/patient/myappointments) 
async function loadMyAppointments() {
    if (listContainer) listContainer.innerHTML = 'Загрузка записей...';
   
    try {
        const response = await authFetch(`${API_BASE_URL}/api/patient/myappointments`);
       
        if (!response.ok) {
            throw new Error(`Ошибка сервера: ${response.status}`);
        }

        const appointments = await response.json();

        if (appointments.length === 0) {
            if (listContainer) listContainer.innerHTML = '<p>У вас пока нет активных записей.</p>';
            return;
        }

        if (listContainer) listContainer.innerHTML = '';
       
        appointments.forEach(a => {
            const li = document.createElement('li');
           
            const appointmentDateTime = new Date(a.appointment_datetime);
           
            if (isNaN(appointmentDateTime)) {
                console.warn('Некорректная дата для записи:', a);
                return;
            }
           
            const dateStr = appointmentDateTime.toLocaleDateString('ru-RU', {
                year: 'numeric', month: 'long', day: 'numeric'
            });
            const timeStr = appointmentDateTime.toLocaleTimeString('ru-RU', {
                hour: '2-digit', minute: '2-digit'
            });
            const formattedDateTime = `${dateStr} в ${timeStr}`;

            let cancelButtonHtml = '';
            const isCancellable = a.status === 'запланирована' && appointmentDateTime > new Date();
           
            if (isCancellable) {
                cancelButtonHtml = `<button class="cancel-btn" data-id="${a.id}">Отменить</button>`;
            }

            li.innerHTML = `
                <div class="appointment-item">
                    <div class="appointment-details">
                        <p><strong>${formattedDateTime}</strong></p>
                        <p>Врач: ${a.doctor_name} (${a.specialization})</p>
                        <p>Услуга: ${a.service_name} (${a.price} ₸)</p>
                        <p>Статус: <span class="status ${a.status.toLowerCase().replace(/\s/g, '-')}">${a.status}</span></p>
                        ${cancelButtonHtml}
                    </div>
                </div>
            `;
           
            if (isCancellable) {
                li.querySelector('.cancel-btn').addEventListener('click', () => cancelAppointment(a.id));
            }

            if (listContainer) listContainer.appendChild(li);
        });

    } catch (error) {
        console.error('Ошибка в loadMyAppointments:', error);
        if (listContainer) listContainer.innerHTML = `<p style="color: red;">Не удалось загрузить записи. ${error.message}</p>`;
    }
}

// Отмена записи (DELETE /api/appointments/:id) 
async function cancelAppointment(appointmentId) {
    if (!confirm('Вы уверены, что хотите отменить эту запись?')) {
        return;
    }
   
    const originalContent = listContainer ? listContainer.innerHTML : '';
    if (listContainer) listContainer.innerHTML = '<p>Отмена записи...</p>';

    try {
        const response = await authFetch(`${API_BASE_URL}/api/appointments/${appointmentId}`, {
            method: 'DELETE'
        });

        const data = await response.json();

        if (response.ok && data.success) {
            alert('Запись успешно отменена!');
        } else {
            alert('Ошибка отмены записи: ' + (data.error || 'Неизвестная ошибка.'));
        }
       
        loadMyAppointments();
       
    } catch (error) {
        console.error('Ошибка отмены записи:', error);
        alert('Ошибка сервера при отмене записи.');
        if (listContainer) listContainer.innerHTML = originalContent;
        loadMyAppointments();
    }
}

// Загрузка истории осмотров (медицинских записей)
async function loadMedicalRecords() {
    if (!recordsContainer) return;
    
    recordsContainer.innerHTML = '<p>Загрузка истории осмотров...</p>';
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/patient/medical-records`);
        
        if (!response.ok) {
            throw new Error(`Ошибка: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (!data.success) {
            throw new Error(data.error || 'Ошибка загрузки');
        }
        
        const records = data.records;
        
        if (records.length === 0) {
            recordsContainer.innerHTML = '<p>У вас пока нет записей в медицинской карте.</p>';
            return;
        }
        
        recordsContainer.innerHTML = records.map(record => `
            <div class="medical-record-card">
                <div class="record-header">
                    <div class="record-date">${new Date(record.appointment_datetime).toLocaleDateString('ru-RU')}</div>
                    <div class="record-doctor">${escapeHtml(record.doctor_name)} (${record.doctor_specialization || 'врач'})</div>
                </div>
                
                <div class="record-service">Услуга: ${record.service_name || '—'}</div>
                
                ${record.diagnosis_code ? `<div class="record-diagnosis-code">Код МКБ-10: ${escapeHtml(record.diagnosis_code)}</div>` : ''}
                
                ${record.diagnosis_desc ? `
                    <div class="record-diagnosis">
                        <strong>Диагноз:</strong>
                        <p>${escapeHtml(record.diagnosis_desc)}</p>
                    </div>
                ` : ''}
                
                ${record.recommendations ? `
                    <div class="record-recommendations">
                        <strong>Рекомендации:</strong>
                        <p>${escapeHtml(record.recommendations)}</p>
                    </div>
                ` : ''}
                
                <details class="record-details">
                    <summary>Подробнее</summary>
                    ${record.complaints ? `<p><strong>Жалобы:</strong> ${escapeHtml(record.complaints)}</p>` : ''}
                    ${record.anamnesis ? `<p><strong>Анамнез:</strong> ${escapeHtml(record.anamnesis)}</p>` : ''}
                    ${record.past_illnesses ? `<p><strong>Перенесённые заболевания:</strong> ${escapeHtml(record.past_illnesses)}</p>` : ''}
                    ${record.allergic_history ? `<p><strong>Аллергологический анамнез:</strong> ${escapeHtml(record.allergic_history)}</p>` : ''}
                    ${record.objective_status ? `<p><strong>Объективный статус:</strong> ${escapeHtml(record.objective_status)}</p>` : ''}
                    ${record.examinations ? `<p><strong>Данные обследований:</strong> ${escapeHtml(record.examinations)}</p>` : ''}
                </details>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Ошибка загрузки истории осмотров:', error);
        recordsContainer.innerHTML = `<p style="color: red;">Ошибка загрузки: ${error.message}</p>`;
    }
}

// Вспомогательная функция для экранирования HTML
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}