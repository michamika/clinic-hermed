// для управления пациентами в админ-панели

const patientForm = document.getElementById('patient-form');
const patientsList = document.getElementById('patients'); 
const notify = document.getElementById('notify');

// Загрузка всех пациентов (GET /api/patients) 
function loadPatients() {
    // GET-маршрут защищен (admin, doctor), используем authFetch
    authFetch('/api/patients') 
        .then(async res => {
            if (res.ok) {
                // Успешный ответ (200 OK)
                return res.json();
            } else {
                // Обработка ошибок (401, 403, 500)
                let errorData;
                try {
                    errorData = await res.json();
                } catch (e) {
                    // Если ответ не в формате JSON (например, пустой или HTML)
                    throw new Error(res.status === 401 || res.status === 403 
                        ? "Недостаточно прав. Войдите как Админ/Врач." 
                        : `Ошибка сервера (Код: ${res.status}).`);
                }
                // Если бэкенд вернул JSON с ошибкой
                throw new Error(errorData.error || `Ошибка: ${res.status} ${res.statusText}`);
            }
        })
        .then(data => {
            patientsList.innerHTML = '';
            // Проверка, что получен массив
            if (!Array.isArray(data)) {
                 throw new Error("Некорректный формат данных от сервера.");
            }
            
            data.forEach(p => {
                const li = document.createElement('li');
                
                // Форматируем дату рождения 
                const dob = p.dob ? new Date(p.dob).toLocaleDateString() : 'Не указана';

                li.innerHTML = `
                    <div class="patient-item">
                        <span>${p.full_name}, Email: ${p.email}, Тел: ${p.phone || '-'}, ДР: ${dob}</span>
                        <div class="actions">
                            <button class="edit-btn" data-id="${p.id}" 
                                data-name="${p.full_name}" data-phone="${p.phone}" 
                                data-dob="${p.dob}" data-gender="${p.gender}">Редактировать</button>
                            <button class="delete-btn" data-id="${p.id}" data-name="${p.full_name}">Удалить</button>
                        </div>
                    </div>
                `;
                patientsList.appendChild(li);
            });
            // Добавляем обработчики для кнопок после загрузки
            attachPatientActionHandlers();
        })
        .catch(err => {
            // Выводим более точное сообщение об ошибке, переданное из блока .then
            console.error('Ошибка загрузки пациентов:', err);
            patientsList.innerHTML = `<p style="color: red;">Ошибка загрузки списка пациентов: ${err.message || 'Проверьте консоль и логи сервера.'}</p>`;
        });
}



// Добавление пациента (POST /api/patients) 
if (patientForm) {
    patientForm.addEventListener('submit', async e => {
        e.preventDefault();
        notify.textContent = 'Добавление...';

        const full_name = document.getElementById('full_name').value;
        const phone = document.getElementById('phone').value;
        const email = document.getElementById('email').value; // Email используется для связи с users
        const dob = document.getElementById('dob').value;
        const gender = document.getElementById('gender').value;

        try {
            // POST маршрут защищен (admin), используем authFetch
            const response = await authFetch('/api/patients', { 
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ full_name, phone, email, dob, gender })
            });
            
            const data = await response.json();

            if (response.ok && data.id) {
                notify.textContent = "Пациент добавлен!";
                patientForm.reset();
                loadPatients();
            } else {
                notify.textContent = "Ошибка: " + (data.error || 'Неизвестная ошибка добавления.');
            }

        } catch (err) {
            notify.textContent = "Ошибка сервера.";
            console.error(err);
        }
    });
}


// Обработчики кнопок Редактировать и Удалить
function attachPatientActionHandlers() {
    // Обработчик удаления
    patientsList.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', () => deletePatient(btn.dataset.id, btn.dataset.name));
    });

    // Обработчик редактирования
    patientsList.querySelectorAll('.edit-btn').forEach(btn => {
        btn.addEventListener('click', () => editPatientPrompt(
            btn.dataset.id, 
            btn.dataset.name, 
            btn.dataset.phone, 
            btn.dataset.dob, 
            btn.dataset.gender
        ));
    });
}

// Редактирование пациента (PUT /api/patients/:id) 
function editPatientPrompt(id, currentName, currentPhone, currentDob, currentGender) {
    const newName = prompt('Полное имя:', currentName);
    if (newName === null) return; 

    const newPhone = prompt('Телефон:', currentPhone);
    const newDob = prompt('Дата рождения (ГГГГ-ММ-ДД):', currentDob ? currentDob.split('T')[0] : '');
    const newGender = prompt('Пол:', currentGender);

    if (!newName.trim() || !newPhone.trim()) {
        alert('Имя и телефон не могут быть пустыми.');
        return;
    }

    updatePatient(id, newName, newPhone, newDob, newGender);
}

async function updatePatient(id, full_name, phone, dob, gender) {
    notify.textContent = 'Обновление...';
    try {
        // PUT маршрут защищен (admin), используем authFetch
        const response = await authFetch(`/api/patients/${id}`, { 
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ full_name, phone, dob, gender })
        });
        
        const data = await response.json();

        if (response.ok && data.success) {
            notify.textContent = `Данные пациента ${full_name} обновлены!`;
            loadPatients();
        } else {
            notify.textContent = "Ошибка обновления: " + (data.error || 'Неизвестная ошибка.');
        }

    } catch (err) {
        notify.textContent = "Ошибка сервера при обновлении.";
        console.error(err);
    }
}


// Удаление пациента (DELETE /api/patients/:id)
async function deletePatient(id, name) {
    if (!confirm(`ВНИМАНИЕ! Вы уверены, что хотите полностью удалить пациента: ${name}? Это приведет к удалению его из базы пользователей.`)) {
        return;
    }
    
    notify.textContent = 'Удаление...';

    try {
        // DELETE маршрут защищен (admin), используем authFetch
        const response = await authFetch(`/api/patients/${id}`, { 
            method: 'DELETE' // На бэкенде это удаляет и запись в users
        });

        const data = await response.json();

        if (response.ok && data.success) {
            notify.textContent = `Пациент ${name} успешно удален.`;
            loadPatients();
        } else {
            notify.textContent = "Ошибка удаления: " + (data.error || 'Неизвестная ошибка.');
        }
    } catch (err) {
        notify.textContent = "Ошибка сервера при удалении.";
        console.error(err);
    }
}


// Загружаем список пациентов при открытии страницы
loadPatients();