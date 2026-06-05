-- Таблица пользователей
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    login VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    fullname VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL
);

-- Таблица бронирований
CREATE TABLE bookings (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    hall_name VARCHAR(100) NOT NULL,
    event_date DATE NOT NULL,
    payment_method VARCHAR(50) NOT NULL,
    status VARCHAR(50) DEFAULT 'Новая',
    review TEXT
);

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


import { useState } from 'react'
import axios from 'axios'

function App() {
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [bookings, setBookings] = useState([])
  const [hall, setHall] = useState('')
  const [date, setDate] = useState('')

  const loginUser = async (e) => {
    e.preventDefault()
    const res = await axios.post('http://localhost:5000/api/login', { login, password })
    setToken(res.data.token)
    setUser(res.data.user)
    
    // Сразу загружаем заявки после входа
    const bookingsRes = await axios.get('http://localhost:5000/api/bookings', {
      headers: { Authorization: `Bearer ${res.data.token}` }
    })
    setBookings(bookingsRes.data.bookings)
  }

  const createBooking = async (e) => {
    e.preventDefault()
    await axios.post('http://localhost:5000/api/bookings', {
      hall_name: hall,
      event_date: date,
      payment_method: 'наличными'
    }, { headers: { Authorization: `Bearer ${token}` } })
    setHall('')
    setDate('')
    
    // Обновляем список заявок
    const res = await axios.get('http://localhost:5000/api/bookings', {
      headers: { Authorization: `Bearer ${token}` }
    })
    setBookings(res.data.bookings)
  }

  if (!user) {
    return (
      <form onSubmit={loginUser}>
        <input placeholder="логин" value={login} onChange={e => setLogin(e.target.value)} />
        <input type="password" placeholder="пароль" value={password} onChange={e => setPassword(e.target.value)} />
        <button>войти</button>
      </form>
    )
  }

  return (
    <div>
      <h2>Привет, {user.fullname}</h2>
      <button onClick={() => { setUser(null); setToken(null); setBookings([]) }}>выйти</button>
      
      <hr />
      
      <form onSubmit={createBooking}>
        <input placeholder="Зал" value={hall} onChange={e => setHall(e.target.value)} />
        <input type="date" value={date} onChange={e => setDate(e.target.value)} />
        <button>создать</button>
      </form>
      
      <hr />
      
      <h3>Мои заявки</h3>
      {bookings.map(b => (
        <div key={b.id}>
          {b.hall_name} - {b.event_date} - {b.status || 'Новая'}
        </div>
      ))}
    </div>
  )
}

export default App

import { useState } from 'react'
import axios from 'axios'
import './App.css'

function Reg() {
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [fullname, setFullname] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const handleRegister=async(e)=>{
    e.preventDefault()
    try{
        const respons=await axios.post('http://localhost:5000/api/register',{
            login,
            email,
            password,
            phone,
            fullname
        })
        setMessage('Пользователь создан')
    }catch(err){
        setMessage(err.respons?.data?.message || 'ошибка' )
    }
  }
  return (
    <>
    <form onSubmit={handleRegister}>
        <input type="text" placeholder='логин' value={login} onChange={(e)=>setLogin(e.target.value)}required/>
        <input type="text" placeholder='пароль' value={password} onChange={(e)=>setPassword(e.target.value)}required/>
        <input type="text" placeholder='фио' value={fullname} onChange={(e)=>setFullname(e.target.value)}required/>
        <input type="text" placeholder='email' value={email} onChange={(e)=>setEmail(e.target.value)}required/>
        <input type="text" placeholder='телефон' value={phone} onChange={(e)=>setPhone(e.target.value)}required/>
        <button type='submit'>создать пользователя</button>
    </form>
    {message&&<p>{message}</p>}
    </>
  )
}

export default Reg