const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET; 
if (!JWT_SECRET) { throw new Error("JWT_SECRET не установлен."); }

// Middleware для проверки JWT-токена
const authenticateToken = (req, res, next) => {
    // Получаем токен из заголовка Authorization (Bearer <token>)
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token == null) {
        // 401: Unauthorized (нет токена)
        return res.status(401).json({ error: 'Требуется авторизация.' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            // 403: Forbidden (токен недействителен или истек)
            return res.status(403).json({ error: 'Токен недействителен или истек.' });
        }
        // Добавляем информацию о пользователе в объект запроса
        req.user = user; 
        next(); 
    });
};

// Middleware для проверки роли 
const checkRole = (roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
        // 403: Forbidden (нет прав)
        return res.status(403).json({ error: 'У вас нет прав для выполнения этого действия.' });
    }
    next();
};

module.exports = {
    authenticateToken,
    checkRole
};