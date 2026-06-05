const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 5000;
const SECRET = 'secret';

app.use(cors());
app.use(express.json());

const pool = new Pool({
    user: 'postgres',
    database: 'postgres',
    password: '156456',
    host: 'localhost',
    port: 5432
});

// Проверка токена
function auth(req, res, next) {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Нет токена' });
    
    jwt.verify(token, SECRET, (err, user) => {
        if (err) return res.status(403).json({ message: 'Плохой токен' });
        req.user = user;
        next();
    });
}

// Регистрация
app.post('/api/register', async (req, res) => {
    try {
        const { login, password, fullname, phone, email } = req.body;
        
        const exist = await pool.query('SELECT * FROM users WHERE login=$1 OR email=$2', [login, email]);
        if (exist.rows.length) return res.status(400).json({ message: 'Логин или email занят' });
        
        const hash = await bcrypt.hash(password, 10);
        const user = await pool.query(
            'INSERT INTO users (login, password, fullname, phone, email) VALUES ($1,$2,$3,$4,$5) RETURNING id,login,fullname',
            [login, hash, fullname, phone, email]
        );
        
        const token = jwt.sign({ id: user.rows[0].id, login }, SECRET, { expiresIn: '24h' });
        res.json({ message: 'OK', user: user.rows[0], token });
    } catch (err) {
        res.status(500).json({ message: 'Ошибка' });
    }
});

// Вход
app.post('/api/login', async (req, res) => {
    try {
        const { login, password } = req.body;
        
        const user = await pool.query('SELECT * FROM users WHERE login=$1', [login]);
        if (!user.rows.length) return res.status(401).json({ message: 'Неверный логин или пароль' });
        
        const valid = await bcrypt.compare(password, user.rows[0].password);
        if (!valid) return res.status(401).json({ message: 'Неверный логин или пароль' });
        
        const token = jwt.sign({ id: user.rows[0].id, login }, SECRET, { expiresIn: '24h' });
        res.json({ message: 'OK', token, user: user.rows[0] });
    } catch (err) {
        res.status(500).json({ message: 'Ошибка' });
    }
});

// Создать бронирование (заявку на банкет)
app.post('/api/bookings', auth, async (req, res) => {
    try {
        const { hall_name, event_date, payment_method } = req.body;
        const newBooking = await pool.query(
            'INSERT INTO bookings (user_id, hall_name, event_date, payment_method, status) VALUES ($1,$2,$3,$4,$5) RETURNING *',
            [req.user.id, hall_name, event_date, payment_method, 'Новая']
        );
        res.json({ message: 'Бронирование создано', booking: newBooking.rows[0] });
    } catch (err) {
        res.status(500).json({ message: 'Ошибка' });
    }
});

// Получить свои бронирования
app.get('/api/bookings', auth, async (req, res) => {
    try {
        const bookings = await pool.query('SELECT * FROM bookings WHERE user_id=$1 ORDER BY id DESC', [req.user.id]);
        res.json({ bookings: bookings.rows });
    } catch (err) {
        res.status(500).json({ message: 'Ошибка' });
    }
});

// Администратор: получить все бронирования
app.get('/api/admin/bookings', auth, async (req, res) => {
    try {
        const { login, password } = req.user;
        // Проверка админа по ТЗ: логин Admin26, пароль Demo20
        if (login !== 'Admin26') {
            return res.status(403).json({ message: 'Доступ только для администратора' });
        }
        
        const bookings = await pool.query('SELECT * FROM bookings ORDER BY id DESC');
        res.json({ bookings: bookings.rows });
    } catch (err) {
        res.status(500).json({ message: 'Ошибка' });
    }
});

// Администратор: изменить статус бронирования
app.put('/api/admin/bookings/:id', auth, async (req, res) => {
    try {
        const { login } = req.user;
        if (login !== 'Admin26') {
            return res.status(403).json({ message: 'Доступ только для администратора' });
        }
        
        const bookingId = parseInt(req.params.id);
        const { status } = req.body;
        
        const validStatuses = ['Новая', 'Банкет назначен', 'Банкет завершен'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ message: 'Неверный статус' });
        }
        
        const updated = await pool.query(
            'UPDATE bookings SET status=$1 WHERE id=$2 RETURNING *',
            [status, bookingId]
        );
        
        if (updated.rows.length === 0) {
            return res.status(404).json({ message: 'Бронирование не найдено' });
        }
        
        res.json({ message: 'Статус обновлён', booking: updated.rows[0] });
    } catch (err) {
        res.status(500).json({ message: 'Ошибка' });
    }
});

// Оставить отзыв на бронирование
app.post('/api/bookings/:id/review', auth, async (req, res) => {
    try {
        const userId = req.user.id;
        const bookingId = parseInt(req.params.id);
        const { review } = req.body;
        
        // Проверяем, что бронирование принадлежит пользователю и статус "Банкет завершен"
        const booking = await pool.query(
            'SELECT * FROM bookings WHERE id=$1 AND user_id=$2',
            [bookingId, userId]
        );
        
        if (booking.rows.length === 0) {
            return res.status(404).json({ message: 'Бронирование не найдено' });
        }
        
        if (booking.rows[0].status !== 'Банкет завершен') {
            return res.status(400).json({ message: 'Отзыв можно оставить только после завершения банкета' });
        }
        
        const updated = await pool.query(
            'UPDATE bookings SET review=$1 WHERE id=$2 RETURNING *',
            [review, bookingId]
        );
        
        res.json({ message: 'Отзыв оставлен', booking: updated.rows[0] });
    } catch (err) {
        res.status(500).json({ message: 'Ошибка' });
    }
});

app.listen(PORT, () => console.log(`Сервер на ${PORT}`));