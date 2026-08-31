const express = require('express')
const cors = require('cors')
require('dotenv').config() // đọc file .env
require('./db')

const authRoutes = require('./routes/auth')

const app = express()
const PORT = process.env.PORT || 5000

app.use(cors())
app.use(express.json()) // cho phép đọc req.body dạng JSON

app.use('/api/auth', authRoutes)

app.get('/', (req, res) => {
  res.send('Backend đang chạy!')
})

app.listen(PORT, () => {
  console.log(`Server chạy tại http://localhost:${PORT}`)
})
const expensesRoutes = require('./routes/expenses') // thêm dòng này gần authRoutes

// ...

app.use('/api/expenses', expensesRoutes) // thêm dòng này cạnh app.use('/api/auth', ...)