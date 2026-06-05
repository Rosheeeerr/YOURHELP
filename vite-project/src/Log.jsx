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