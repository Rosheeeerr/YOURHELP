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