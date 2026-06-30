const http = require('http')
const { Server } = require('socket.io')
const app = require('./app')
const registerSocketHandlers = require('./socket/handlers')

const server = http.createServer(app)

const io = new Server(server, {
  cors: { origin: '*' },
})

registerSocketHandlers(io)

const PORT = process.env.PORT || 5000
server.listen(PORT, () => console.log(`Backend running on port ${PORT}`))
