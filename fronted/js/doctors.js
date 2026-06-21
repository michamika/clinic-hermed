// для управления врачами в админ-панели

// КОНФИГУРАЦИЯ 
const API_BASE_URL = 'http://localhost:3001'; 
if (typeof authFetch === 'undefined') {
    console.error("Критическая ошибка: функция authFetch не определена.");
}

const doctorForm = document.getElementById('doctor-form');
const doctorsList = document.getElementById('doctors-list');
const notify = document.getElementById('notify');



// Загрузка всех врачей (GET /api/doctors) 

function loadDoctors() {
    if (typeof authFetch === 'undefined') return;

    authFetch(`${API_BASE_URL}/api/doctors`) 
        .then(res => res.ok ? res.json() : (console.error('Ошибка загрузки списка:', res.status), []))
        .then(data => {
            doctorsList.innerHTML = '';
            if (Array.isArray(data)) {
                data.forEach(d => {
                    const isActive = parseInt(d.is_active) === 1; 
                    const status = isActive ? '' : ' (ДЕАКТИВИРОВАН)';
                    const actionBtn = isActive 
                        ? `<button class="delete-btn" data-id="${d.id}" data-name="${d.full_name}">Удалить (Деактивировать)</button>`
                        : `<button class="activate-btn" data-id="${d.id}" data-name="${d.full_name}" data-spec="${d.specialization}" data-phone="${d.phone || ''}" data-email="${d.email || ''}">Активировать</button>`;
                    
                    const li = document.createElement('li');
                    li.innerHTML = `
                        <div class="doctor-item">
                            <span>${d.full_name}, ${d.specialization}, ${d.phone || '-'}, ${d.email || '-'} ${status}</span>
                            <div class="actions">
                                <button class="edit-btn" data-id="${d.id}" 
                                    data-name="${d.full_name}" data-spec="${d.specialization}" 
                                    data-phone="${d.phone || ''}" data-email="${d.email || ''}">Редактировать</button>
                                ${actionBtn}
                            </div>
                        </div>
                    `;
                    doctorsList.appendChild(li);
                });
            } else {
                 doctorsList.innerHTML = '<li>Нет врачей или ошибка данных.</li>';
            }
        })
        .catch(err => {
            notify.textContent = "Ошибка сервера при загрузке данных.";
            console.error('Ошибка загрузки врачей:', err);
        });
}



// Добавление врача (POST /api/doctors) 

doctorForm.addEventListener('submit', async e => {
    e.preventDefault();
    notify.textContent = 'Добавление...';

    const full_name = document.getElementById('doctor_name').value;
    const specialization = document.getElementById('specialization').value;
    const phone = document.getElementById('doctor_phone').value;
    const email = document.getElementById('doctor_email').value;

    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctors`, { 
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ full_name, specialization, phone, email })
        });
        
        const data = await response.json();

        if (response.ok && data.id) {
            notify.textContent = "Врач добавлен!";
            doctorForm.reset();
            loadDoctors();
        } else {
            notify.textContent = "Ошибка: " + (data.error || 'Неизвестная ошибка добавления.');
        }

    } catch (err) {
        notify.textContent = "Ошибка сервера.";
        console.error(err);
    }
});



// Обновление врача 
async function updateDoctor(id, full_name, specialization, phone, email, is_active) {
    if (typeof authFetch === 'undefined') return;

    const action = is_active === 1 ? 'Активация/Обновление' : 'Редактирование';
    if (!confirm(`Вы уверены, что хотите провести операцию (${action}) с врачом: ${full_name}?`)) {
        return;
    }
    
    notify.textContent = 'Обработка...';

    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctors/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ full_name, specialization, phone, email, is_active })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            notify.textContent = data.message;
            loadDoctors();
        } else {
            notify.textContent = "Ошибка обновления: " + (data.error || 'Неизвестная ошибка.');
        }

    } catch (err) {
        notify.textContent = "Ошибка сервера при обновлении.";
        console.error(err);
    }
}



// Удаление (Деактивация) врача (DELETE /api/doctors/:id) 
async function deleteDoctor(id, name) {
    if (typeof authFetch === 'undefined') return;

    if (!confirm(`Вы уверены, что хотите удалить (деактивировать) врача: ${name}?`)) {
        return;
    }
    
    notify.textContent = 'Удаление...';

    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctors/${id}`, { 
            method: 'DELETE' // Сервер установит is_active = 0
        });

        const data = await response.json();

        if (response.ok && data.success) {
            notify.textContent = data.message;
            loadDoctors();
        } else {
            notify.textContent = "Ошибка удаления: " + (data.error || 'Неизвестная ошибка.');
        }

    } catch (err) {
        notify.textContent = "Ошибка сервера при удалении.";
        console.error(err);
    }
}



// Обработка кликов на кнопки Редактировать/Удалить/Активировать
doctorsList.addEventListener('click', e => {
    const btn = e.target;
    
    // Редактирование (PUT)
    if (btn.classList.contains('edit-btn')) {
        const id = btn.dataset.id;
        const currentName = btn.dataset.name;
        const currentSpec = btn.dataset.spec; 
        const currentPhone = btn.dataset.phone;
        const currentEmail = btn.dataset.email;

        const newName = prompt(`Редактировать ФИО врача:`, currentName);
        if (newName === null) return; 
        
        const newSpec = prompt(`Редактировать специализацию:`, currentSpec);
        if (newSpec === null) return; 

        const newPhone = prompt(`Редактировать телефон:`, currentPhone);
        const newEmail = prompt(`Редактировать Email:`, currentEmail);

        if (!newName.trim() || !newSpec.trim()) {
            notify.textContent = "Имя и специализация не могут быть пустыми.";
            return;
        }

        // При редактировании передаем is_active = 1, чтобы не деактивировать случайно
        updateDoctor(id, newName, newSpec, newPhone, newEmail, 1); 
    } 
    // Деактивация (DELETE) 
    else if (btn.classList.contains('delete-btn')) {
        deleteDoctor(btn.dataset.id, btn.dataset.name);
    }
    // Активация (PUT с is_active=1) 
    else if (btn.classList.contains('activate-btn')) {
        // is_active=1 - активация. Передаем все данные, чтобы сервер их не потерял.
        updateDoctor(
            btn.dataset.id, 
            btn.dataset.name, 
            btn.dataset.spec, 
            btn.dataset.phone, 
            btn.dataset.email, 
            1 // Активация
        );
    }
});


// Запуск при загрузке страницы 
document.addEventListener('DOMContentLoaded', loadDoctors);