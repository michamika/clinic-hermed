// Кабинет врача
const API_BASE_URL = 'http://localhost:3001';
const token = localStorage.getItem('token');
const userRole = localStorage.getItem('user_role');

// Проверка авторизации и прав
if (!token || userRole !== 'doctor') {
    if (typeof logout === 'function') {
        logout();
    } else {
        localStorage.clear();
        window.location.href = 'login.html';
    }
}

// Элементы DOM
const dateFilter = document.getElementById('dateFilter');
const loadBtn = document.getElementById('loadAppointmentsBtn');
const appointmentsList = document.getElementById('appointments-list');
const notify = document.getElementById('notify');

// Модальные окна
const protocolModal = document.getElementById('protocolModal');
const historyModal = document.getElementById('historyModal');
const protocolForm = document.getElementById('protocolForm');
const historyContainer = document.getElementById('historyContainer');

// Хранилище для МКБ-10 кодов
let icd10Codes = [];

// Установка сегодняшней даты
const today = new Date().toISOString().split('T')[0];
if (dateFilter) dateFilter.value = today;

// ЗАГРУЗКА ЗАПИСЕЙ
async function loadAppointments() {
    const date = dateFilter.value;
    if (!date) return;
    
    appointmentsList.innerHTML = '<p>Загрузка записей...</p>';
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctor-cabinet/appointments?date=${date}`);
        
        if (!response.ok) {
            throw new Error(`Ошибка загрузки: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (!data.success) {
            throw new Error(data.error || 'Ошибка загрузки');
        }
        
        const appointments = data.appointments;
        
        if (appointments.length === 0) {
            appointmentsList.innerHTML = '<p>Нет записей на выбранную дату</p>';
            return;
        }
        
        appointmentsList.innerHTML = appointments.map(app => `
            <div class="appointment-card">
                <div class="appointment-time">
                    ${new Date(app.appointment_datetime).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                </div>
                <div class="patient-name"> ${escapeHtml(app.patient_name)}</div>
                <div class="patient-details">
                    <div>${app.phone || '—'}</div>
                    <div>${app.birth_date ? new Date(app.birth_date).toLocaleDateString() : '—'}</div>
                    <div>${app.service_name || 'Без услуги'}</div>
                </div>
                <div class="appointment-actions">
                    <button class="btn-protocol" data-id="${app.id}" data-patient-id="${app.patient_id || ''}">
                        Протокол осмотра
                    </button>
                    <button class="btn-history" data-patient-id="${app.patient_id || ''}" data-patient-name="${escapeHtml(app.patient_name)}">
                        История пациента
                    </button>
                </div>
            </div>
        `).join('');
        
        // Добавляем обработчики кнопок протокола
        document.querySelectorAll('.btn-protocol').forEach(btn => {
            btn.addEventListener('click', () => {
                openProtocol(btn.dataset.id, btn.dataset.patientId);
            });
        });
        
        // Добавляем обработчики кнопок истории
        document.querySelectorAll('.btn-history').forEach(btn => {
            btn.addEventListener('click', async () => {
                let patientId = btn.dataset.patientId;
                const patientName = btn.dataset.patientName;
                
                // Если patientId нет или он пустой, пытаемся получить его через API
                if (!patientId || patientId === 'null' || patientId === 'undefined' || patientId === '') {
                    const appointmentCard = btn.closest('.appointment-card');
                    const protocolBtn = appointmentCard?.querySelector('.btn-protocol');
                    const appointmentId = protocolBtn?.dataset.id;
                    
                    if (appointmentId) {
                        try {
                            const response = await authFetch(`${API_BASE_URL}/api/doctor-cabinet/appointment/${appointmentId}`);
                            const data = await response.json();
                            if (data.success && data.appointment && data.appointment.patient_id) {
                                patientId = data.appointment.patient_id;
                            } else {
                                notify.textContent = `У пациента "${patientName}" пока нет истории. Сначала сохраните протокол осмотра.`;
                                setTimeout(() => { notify.textContent = ''; }, 3000);
                                return;
                            }
                        } catch (error) {
                            notify.textContent = 'Не удалось загрузить данные пациента';
                            setTimeout(() => { notify.textContent = ''; }, 3000);
                            return;
                        }
                    }
                }
                
                if (patientId && patientId !== 'null' && patientId !== 'undefined' && patientId !== '') {
                    viewHistory(patientId);
                } else {
                    notify.textContent = `У пациента "${patientName}" пока нет истории. Сначала сохраните протокол осмотра.`;
                    setTimeout(() => { notify.textContent = ''; }, 3000);
                }
            });
        });
        
    } catch (error) {
        console.error('Ошибка:', error);
        appointmentsList.innerHTML = `<p style="color: red;">Ошибка загрузки: ${error.message}</p>`;
    }
}

// ЗАГРУЗКА МКБ-10 
async function loadICD10() {
    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctor-cabinet/icd10`);
        const data = await response.json();
        
        if (data.success && data.codes) {
            icd10Codes = data.codes;
            const select = document.getElementById('diagnosisCodeSelect');
            if (select) {
                select.innerHTML = '<option value="">Выберите диагноз из МКБ-10</option>';
                
                // Группируем по первым буквам для удобства
                const grouped = {};
                data.codes.forEach(code => {
                    const firstLetter = code.code.charAt(0);
                    if (!grouped[firstLetter]) grouped[firstLetter] = [];
                    grouped[firstLetter].push(code);
                });
                
                for (const [letter, codes] of Object.entries(grouped)) {
                    const optgroup = document.createElement('optgroup');
                    optgroup.label = `Раздел ${letter}`;
                    codes.forEach(code => {
                        const option = document.createElement('option');
                        option.value = code.code;
                        option.textContent = `${code.code} — ${code.name.substring(0, 60)}${code.name.length > 60 ? '...' : ''}`;
                        optgroup.appendChild(option);
                    });
                    select.appendChild(optgroup);
                }
                
                // Синхронизация полей
                const manualInput = document.getElementById('diagnosisCodeManual');
                select.addEventListener('change', () => {
                    if (select.value) {
                        manualInput.value = select.value;
                        const found = icd10Codes.find(c => c.code === select.value);
                        if (found && !document.getElementById('diagnosisDesc').value) {
                            document.getElementById('diagnosisDesc').value = found.name;
                        }
                    }
                });
                
                if (manualInput) {
                    manualInput.addEventListener('input', () => {
                        if (manualInput.value) {
                            const found = icd10Codes.find(c => c.code === manualInput.value.toUpperCase());
                            if (found) {
                                select.value = found.code;
                                if (!document.getElementById('diagnosisDesc').value) {
                                    document.getElementById('diagnosisDesc').value = found.name;
                                }
                            } else {
                                select.value = '';
                            }
                        }
                    });
                }
            }
        }
    } catch (error) {
        console.error('Ошибка загрузки МКБ-10:', error);
    }
}

// ЗАГРУЗКА ЧАСТЫХ ДИАГНОЗОВ
async function loadCommonDiagnoses() {
    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctor-cabinet/common-diagnoses`);
        const data = await response.json();
        
        if (data.success && data.diagnoses && data.diagnoses.length > 0) {
            const container = document.getElementById('quickDiagnoses');
            const buttonsContainer = document.getElementById('quickButtons');
            
            if (container && buttonsContainer) {
                buttonsContainer.innerHTML = data.diagnoses.slice(0, 6).map(d => `
                    <button type="button" class="quick-diagnosis-btn" 
                        data-code="${d.diagnosis_code || ''}" 
                        data-desc="${escapeHtml(d.diagnosis_desc)}">
                        ${d.diagnosis_desc.length > 30 ? d.diagnosis_desc.substring(0, 30) + '...' : d.diagnosis_desc}
                    </button>
                `).join('');
                
                container.style.display = 'block';
                
                document.querySelectorAll('.quick-diagnosis-btn').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const code = btn.dataset.code;
                        const desc = btn.dataset.desc;
                        if (code) {
                            document.getElementById('diagnosisCodeManual').value = code;
                            const select = document.getElementById('diagnosisCodeSelect');
                            if (select && select.querySelector(`option[value="${code}"]`)) {
                                select.value = code;
                            }
                        }
                        if (desc) {
                            document.getElementById('diagnosisDesc').value = desc;
                        }
                    });
                });
            }
        }
    } catch (error) {
        console.error('Ошибка загрузки частых диагнозов:', error);
    }
}

// ОТКРЫТИЕ ПРОТОКОЛА
async function openProtocol(appointmentId, patientId) {
    document.getElementById('protocolAppointmentId').value = appointmentId;
    document.getElementById('protocolPatientId').value = patientId;
    
    // Очищаем форму
    document.getElementById('complaints').value = '';
    document.getElementById('anamnesis').value = '';
    document.getElementById('pastIllnesses').value = '';
    document.getElementById('allergicHistory').value = '';
    document.getElementById('objectiveStatus').value = '';
    document.getElementById('examinations').value = '';
    document.getElementById('diagnosisCodeManual').value = '';
    document.getElementById('diagnosisDesc').value = '';
    document.getElementById('recommendations').value = '';
    const diagnosisSelect = document.getElementById('diagnosisCodeSelect');
    if (diagnosisSelect) diagnosisSelect.value = '';
    
    // Загружаем информацию о пациенте
    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctor-cabinet/appointment/${appointmentId}`);
        const data = await response.json();
        
        if (data.success && data.appointment) {
            document.getElementById('infoPatientName').textContent = data.appointment.patient_name || 'Не указано';
            document.getElementById('infoPatientBirth').textContent = data.appointment.birth_date 
                ? new Date(data.appointment.birth_date).toLocaleDateString() 
                : 'Не указана';
            document.getElementById('infoPatientPhone').textContent = data.appointment.phone || 'Не указан';
        }
    } catch (error) {
        console.error('Ошибка загрузки информации о пациенте:', error);
    }
    
    // Загружаем существующий протокол
    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctor-cabinet/protocol/${appointmentId}`);
        const data = await response.json();
        
        if (data.success && data.protocol) {
            document.getElementById('complaints').value = data.protocol.complaints || '';
            document.getElementById('anamnesis').value = data.protocol.anamnesis || '';
            document.getElementById('pastIllnesses').value = data.protocol.past_illnesses || '';
            document.getElementById('allergicHistory').value = data.protocol.allergic_history || '';
            document.getElementById('objectiveStatus').value = data.protocol.objective_status || '';
            document.getElementById('examinations').value = data.protocol.examinations || '';
            document.getElementById('diagnosisCodeManual').value = data.protocol.diagnosis_code || '';
            document.getElementById('diagnosisDesc').value = data.protocol.diagnosis_desc || '';
            document.getElementById('recommendations').value = data.protocol.recommendations || '';
            
            if (data.protocol.diagnosis_code && diagnosisSelect) {
                if (diagnosisSelect.querySelector(`option[value="${data.protocol.diagnosis_code}"]`)) {
                    diagnosisSelect.value = data.protocol.diagnosis_code;
                }
            }
        }
    } catch (error) {
        console.error('Ошибка загрузки протокола:', error);
    }
    
    protocolModal.style.display = 'flex';
}

// СОХРАНЕНИЕ ПРОТОКОЛА 
protocolForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const diagnosisCode = document.getElementById('diagnosisCodeManual').value;
    
    const protocolData = {
        appointment_id: document.getElementById('protocolAppointmentId').value,
        patient_id: document.getElementById('protocolPatientId').value,
        complaints: document.getElementById('complaints').value,
        anamnesis: document.getElementById('anamnesis').value,
        past_illnesses: document.getElementById('pastIllnesses').value,
        allergic_history: document.getElementById('allergicHistory').value,
        objective_status: document.getElementById('objectiveStatus').value,
        examinations: document.getElementById('examinations').value,
        diagnosis_code: diagnosisCode,
        diagnosis_desc: document.getElementById('diagnosisDesc').value,
        recommendations: document.getElementById('recommendations').value
    };
    
    notify.textContent = 'Сохранение...';
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctor-cabinet/protocol`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(protocolData)
        });
        
        const data = await response.json();
        
        if (data.success) {
            notify.textContent = 'Протокол успешно сохранён!';
            setTimeout(() => { notify.textContent = ''; }, 3000);
            protocolModal.style.display = 'none';
            loadAppointments(); // Обновляем список
        } else {
            notify.textContent = 'Ошибка: ' + (data.error || 'Неизвестная ошибка');
        }
    } catch (error) {
        notify.textContent = 'Ошибка сохранения';
        console.error(error);
    }
});

// ПРОСМОТР ИСТОРИИ
async function viewHistory(patientId) {
    historyContainer.innerHTML = '<p>Загрузка истории...</p>';
    historyModal.style.display = 'flex';
    
    try {
        const response = await authFetch(`${API_BASE_URL}/api/doctor-cabinet/patient-history/${patientId}`);
        const data = await response.json();
        
        if (data.success && data.history && data.history.length > 0) {
            historyContainer.innerHTML = data.history.map(item => `
                <div class="history-item">
                    <div class="history-date">${new Date(item.appointment_datetime).toLocaleString('ru-RU')}</div>
                    <div>${item.service_name || '—'}</div>
                    ${item.diagnosis_code ? `<div>Код МКБ: ${escapeHtml(item.diagnosis_code)}</div>` : ''}
                    ${item.diagnosis_desc ? `<div>Диагноз: ${escapeHtml(item.diagnosis_desc)}</div>` : ''}
                    ${item.recommendations ? `<div>Рекомендации: ${escapeHtml(item.recommendations.substring(0, 150))}${item.recommendations.length > 150 ? '...' : ''}</div>` : ''}
                    ${item.complaints ? `<div>Жалобы: ${escapeHtml(item.complaints.substring(0, 100))}${item.complaints.length > 100 ? '...' : ''}</div>` : ''}
                </div>
            `).join('');
        } else {
            historyContainer.innerHTML = '<p>У этого пациента пока нет истории обращений. После сохранения первого протокола она появится здесь.</p>';
        }
    } catch (error) {
        historyContainer.innerHTML = '<p style="color: red;">Ошибка загрузки истории</p>';
        console.error(error);
    }
}

// ЗАКРЫТИЕ МОДАЛЬНЫХ ОКОН 
const closeProtocolBtn = document.getElementById('closeProtocolBtn');
const closeHistoryBtn = document.getElementById('closeHistoryBtn');

if (closeProtocolBtn) {
    closeProtocolBtn.addEventListener('click', () => {
        protocolModal.style.display = 'none';
    });
}

if (closeHistoryBtn) {
    closeHistoryBtn.addEventListener('click', () => {
        historyModal.style.display = 'none';
    });
}

window.addEventListener('click', (event) => {
    if (event.target === protocolModal) protocolModal.style.display = 'none';
    if (event.target === historyModal) historyModal.style.display = 'none';
});

// Кнопка выхода
const logoutLink = document.getElementById('logout-link');
if (logoutLink) {
    logoutLink.addEventListener('click', (e) => {
        e.preventDefault();
        if (typeof logout === 'function') logout();
    });
}

// Загрузка при старте
if (loadBtn) {
    loadBtn.addEventListener('click', loadAppointments);
}
if (dateFilter) {
    loadAppointments();
}

// Загрузка МКБ-10 и частых диагнозов
loadICD10();
loadCommonDiagnoses();

// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}