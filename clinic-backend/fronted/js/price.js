// js/price.js
const API_BASE_URL = 'http://localhost:3001';

// Функция для группировки услуг по категориям
function groupServicesByCategory(services) {
    // В вашей БД нет поля category, поэтому группируем по первым словам названия
    const categories = {
        'Будущих мам': [],
        'Хирургические': [],
        'Гинекологические': []
    };
    
    services.forEach(service => {
        const name = service.name.toLowerCase();
        if (name.includes('беремен') || name.includes('род') || name.includes('мам') || name.includes('пренатальный')) {
            categories['Будущих мам'].push(service);
        } else if (name.includes('хирург') || name.includes('лапароскоп') || name.includes('кист') || name.includes('миом') || name.includes('эндометриоз')) {
            categories['Хирургические'].push(service);
        } else {
            categories['Гинекологические'].push(service);
        }
    });
    
    return categories;
}

// Загрузка услуг из БД
async function loadServicesFromDB() {
    const container = document.getElementById('services-container');
    if (!container) return;
    
    container.innerHTML = '<p>Загрузка услуг...</p>';
    
    try {
        // Используем публичный эндпоинт (доступен без авторизации)
        const response = await fetch(`${API_BASE_URL}/api/public/services`);
        
        if (!response.ok) {
            throw new Error(`Ошибка загрузки: ${response.status}`);
        }
        
        const services = await response.json();
        
        if (!services.length) {
            container.innerHTML = '<p>Услуги временно недоступны</p>';
            return;
        }
        
        // Группируем услуги
        const grouped = groupServicesByCategory(services);
        
        // Генерируем HTML для каждой категории
        let html = '';
        
        // Категория "Услуги для будущих мам"
        if (grouped['Будущих мам'].length) {
            html += `
                <h2>Услуги для будущих мам</h2>
                <table>
                    <tr><th>Услуга</th><th>Описание</th><th>Цена (₸)</th></tr>
                    ${grouped['Будущих мам'].map(s => `
                        <tr>
                            <td>${escapeHtml(s.name)}</td>
                            <td>${escapeHtml(s.description || '—')}</td>
                            <td>${s.price ? s.price.toLocaleString() : '0'} ₸</td>
                        </tr>
                    `).join('')}
                </table>
            `;
        }
        
        // Категория "Хирургические процедуры"
        if (grouped['Хирургические'].length) {
            html += `
                <h2>Хирургические процедуры</h2>
                <table>
                    <tr><th>Услуга</th><th>Описание</th><th>Цена (₸)</th></tr>
                    ${grouped['Хирургические'].map(s => `
                        <tr>
                            <td>${escapeHtml(s.name)}</td>
                            <td>${escapeHtml(s.description || '—')}</td>
                            <td>${s.price ? s.price.toLocaleString() : '0'} ₸</td>
                        </tr>
                    `).join('')}
                </table>
            `;
        }
        
        // Категория "Гинекологические услуги"
        if (grouped['Гинекологические'].length) {
            html += `
                <h2>Гинекологические услуги</h2>
                <table>
                    <tr><th>Услуга</th><th>Описание</th><th>Цена (₸)</th></tr>
                    ${grouped['Гинекологические'].map(s => `
                        <tr>
                            <td>${escapeHtml(s.name)}</td>
                            <td>${escapeHtml(s.description || '—')}</td>
                            <td>${s.price ? s.price.toLocaleString() : '0'} ₸</td>
                        </tr>
                    `).join('')}
                </table>
            `;
        }
        
        container.innerHTML = html;
        
    } catch (error) {
        console.error('Ошибка загрузки услуг:', error);
        container.innerHTML = '<p style="color: red;">Ошибка загрузки прайс-листа. Пожалуйста, обновите страницу.</p>';
    }
}

// Вспомогательная функция для экранирования HTML
function escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Запускаем загрузку при загрузке страницы
document.addEventListener('DOMContentLoaded', loadServicesFromDB);