// для управления услугами в админ-панели

// КОНФИГУРАЦИЯ 
const API_BASE_URL = 'http://localhost:3001'; 

// Проверка наличия authFetch:
if (typeof authFetch === 'undefined') {
    console.error("Критическая ошибка: функция authFetch не определена. Проверьте подключение auth.js.");
}

const serviceForm = document.getElementById('service-form');
const servicesList = document.getElementById('services-list');
const notify = document.getElementById('notify');


// Загрузка всех услуг (GET /api/services) 

function loadServices() {
    if (typeof authFetch === 'undefined') return; // Не запускаем без authFetch

    authFetch(`${API_BASE_URL}/api/services`) 
        .then(res => {
            if (!res.ok) {
                console.error('Ошибка загрузки списка:', res.status);
                servicesList.innerHTML = `<li>Не удалось загрузить список услуг. Код ошибки: ${res.status}</li>`;
                return []; 
            }
            return res.json();
        })
        .then(data => {
            servicesList.innerHTML = '';
            if (Array.isArray(data)) {
                data.forEach(s => {
                    const isActive = parseInt(s.is_active) === 1; 
                    const status = isActive ? '' : ' (ДЕАКТИВИРОВАНА)';
                    const priceFormatted = s.price ? s.price.toLocaleString('ru-RU', { style: 'currency', currency: 'KZT', minimumFractionDigits: 0 }) : '0 ₸';
                    
                    const actionBtn = isActive 
                        ? `<button class="delete-btn" data-id="${s.id}" data-name="${s.name}">Удалить (Деактивировать)</button>`
                        : `<button class="activate-btn" data-id="${s.id}" data-name="${s.name}" data-desc="${s.description || ''}" data-price="${s.price}">Активировать</button>`;
                    
                    const li = document.createElement('li');
                    li.innerHTML = `
                        <div class="service-item">
                            <span>${s.name}${status} (${priceFormatted}) — ${s.description || 'Нет описания'}</span>
                            <div class="actions">
                                <button class="edit-btn" data-id="${s.id}" 
                                    data-name="${s.name}" data-desc="${s.description || ''}" 
                                    data-price="${s.price}">Редактировать</button>
                                ${actionBtn}
                            </div>
                        </div>
                    `;
                    servicesList.appendChild(li);
                });
            }
        })
        .catch(err => {
            console.error('Ошибка при загрузке услуг:', err);
            notify.textContent = 'Ошибка загрузки услуг. Проверьте консоль.';
        });
}



// Добавление новой услуги (POST /api/services) 

serviceForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const name = document.getElementById('service_name').value;
    const price = document.getElementById('service_price').value; 
    const description = document.getElementById('service_description').value; 

    if (!name || !price) {
        notify.textContent = "Необходимо заполнить Название и Цену.";
        return;
    }

    notify.textContent = 'Добавление услуги...';

    try {
        const response = await authFetch(`${API_BASE_URL}/api/services`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, description, price: parseFloat(price) }) 
        });

        const data = await response.json();

        if (response.ok && data.success) {
            notify.textContent = `Услуга \"${name}\" успешно добавлена!`;
            serviceForm.reset(); 
            loadServices(); 
        } else {
            notify.textContent = "Ошибка добавления: " + (data.error || 'Неизвестная ошибка.');
        }

    } catch (err) {
        notify.textContent = "Ошибка сервера при добавлении.";
        console.error(err);
    }
});



//  Обработка кликов на кнопки Редактировать/Удалить/Активировать 
servicesList.addEventListener('click', e => {
    const btn = e.target;

    // Редактирование (PUT)
    if (btn.classList.contains('edit-btn')) {
        const id = btn.dataset.id;
        const currentName = btn.dataset.name;
        const currentDesc = btn.dataset.desc || ''; 
        const currentPrice = btn.dataset.price;

        const newName = prompt(`Редактировать название услуги:`, currentName);
        if (newName === null) return; 
        
        const newDesc = prompt(`Редактировать описание услуги:`, currentDesc);
        if (newDesc === null) return; 

        const newPriceStr = prompt(`Редактировать цену услуги:`, currentPrice);
        if (newPriceStr === null) return; 

        const newPrice = parseFloat(newPriceStr);

        if (isNaN(newPrice) || !newName || newName.trim() === '') {
            notify.textContent = "Некорректное Название или Цена.";
            return;
        }

        updateService(id, newName, newDesc, newPrice, 1); 
    } 
    // Удаление (Деактивация - DELETE)
    else if (btn.classList.contains('delete-btn')) {
        deleteService(btn.dataset.id, btn.dataset.name);
    }
    // Активация (PUT с is_active=1)
    else if (btn.classList.contains('activate-btn')) {
        // is_active=1 - активация
        updateService(
            btn.dataset.id, 
            btn.dataset.name, 
            btn.dataset.desc || '', 
            parseFloat(btn.dataset.price), 
            1 
        );
    }
});



// Обновление услуги (PUT /api/services/:id) 
async function updateService(id, name, description, price, is_active) {
    if (typeof authFetch === 'undefined') return;

    const action = is_active === 1 ? 'Активация/Обновление' : 'Редактирование';
    if (!confirm(`Вы уверены, что хотите провести операцию (${action}) с услугой: ${name}?`)) {
        return;
    }
    
    notify.textContent = 'Обработка...';

    try {
        const response = await authFetch(`${API_BASE_URL}/api/services/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, description, price, is_active })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            notify.textContent = data.message;
            loadServices();
        } else {
            notify.textContent = "Ошибка обновления: " + (data.error || 'Неизвестная ошибка.');
        }

    } catch (err) {
        notify.textContent = "Ошибка сервера при обновлении.";
        console.error(err);
    }
}


// Удаление услуги (DELETE /api/services/:id)
async function deleteService(id, name) {
    if (typeof authFetch === 'undefined') return;

    if (!confirm(`Вы уверены, что хотите удалить (деактивировать) услугу: ${name}?`)) {
        return;
    }
    
    notify.textContent = 'Удаление...';

    try {
        const response = await authFetch(`${API_BASE_URL}/api/services/${id}`, { 
            method: 'DELETE' 
        });

        const data = await response.json();

        if (response.ok && data.success) {
            notify.textContent = data.message;
            loadServices();
        } else {
            notify.textContent = "Ошибка удаления: " + (data.error || 'Неизвестная ошибка.');
        }

    } catch (err) {
        notify.textContent = "Ошибка сервера при удалении.";
        console.error(err);
    }
}

// Запуск при загрузке страницы 
document.addEventListener('DOMContentLoaded', loadServices);