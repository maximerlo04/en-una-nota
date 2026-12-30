import dotenv from 'dotenv'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express' 
import {Server} from 'socket.io'
import {searchYoutube} from './youtube.js'
import {createRoom, joinRoom, leaveRoom, publicState, judge, getRoom, randomPlayerId} from './room.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '..', '.env') })

console.log('API key cargada:', Boolean(process.env.YOUTUBE_API_KEY))

const app = express()

app.use(express.static(path.join(__dirname, '..', 'public')))
const server = http.createServer(app)
const io = new Server(server)

const clean = (s) => String(s || '').trim().slice(0, 16);

io.on('connection', (socket) => {
    const room = () => getRoom(socket.data.code)
    const sync = (r) => io.to(r.code).emit('state', publicState(r))
    const isDj = (i) => i && i.djId === socket.id

    socket.on('create-room', (name, cb) => {
        name = clean(name);
        if(!name) return cb({error: 'Pone tu nombre'})
        const r = createRoom(socket.id, name)
        socket.data.code = r.code
        socket.join(r.code)
        cb({ok:true})
        sync(r)
    })

    socket.on('join-room', ({code, name}, cb) => {
        name = clean(name)
        code = String(code || '').trim().toUpperCase()
        if(!name) return cb({error: 'Pone tu nombre'})
        const res = joinRoom(code, socket.id, name);
        if(res.error) return cb({error: res.error})
        socket.data.code = code
        socket.join(code)
        cb({ok: true})
        sync(res.room)
    })

    socket.on('start-game', () => {
        const r = room()
        if(!r || r.hostId !== socket.id || r.status !== 'lobby' || r.players.length < 2) return;
        r.status = 'idle'
        r.djId = randomPlayerId(r)
        sync(r)
    })

    socket.on('search', async (q,cb) => {
        console.log('search recibido:', q)
        const r = room()
        q = String(q || '').trim().slice(0, 100);
        if (!isDj(r) || !q) {
            console.log('search ignorado. ¿es DJ?', isDj(r), '| q:', q)
            return cb({ results: [] })
        }
        try{
            const results = await searchYoutube(q)
            console.log('resultados:', results.length)
            cb({ results })
        } catch (err) {
            console.error('Error de búsqueda:', err.message)
            cb({ error: err.message })
        }
    })

    socket.on('set-song', (videoId) => {
        const r = room()
        if(!isDj(r) || !['idle', 'playing'].includes(r.status)) return
        if (!/^[\w-]{11}$/.test(videoId)) return;
        r.status = 'playing'
        r.videoId = videoId
        r.buzzedId = null
        sync(r)
        io.to(r.code).emit('play', {videoId})
    })

    socket.on('buzz', () => {
        const r = room()
        if(!r || r.status !== 'playing' || isDj(r)) return
        r.status = 'buzzed'
        r.buzzedId = socket.id
        io.to(r.code).emit('pause')
        sync(r)
    })

    socket.on('judge', (correct) => {
        const r = room()
        if(!isDj(r) || r.status !== 'buzzed') return
        const result = judge(r, Boolean(correct))
        if(result.winner) {
            io.to(r.code).emit('toast', `${result.winner} llegó a 5 y ahora pone las canciones`)
        }
        if (result.penalized) {
            io.to(r.code).emit('toast', `${result.penalized} perdió un punto`)
        }
        io.to(r.code).emit(result.resume ? 'resume' : 'stop')
        sync(r)
    })

    socket.on('song-failed', () => {
        const r = room()
        if(!isDj(r)) return
        r.status = 'idle'
        r.videoId = null
        r.buzzedId = null
        io.to(r.code).emit('stop')
        io.to(r.code).emit('toast', 'Ese video no se puede reproducir, probá con otro')
        sync(r)
    })

    socket.on('disconnect', () => {
        const res = leaveRoom(socket.data.code, socket.id)
        if(!res) return;
        if(res.stop) io.to(res.room.code).emit('stop')
        sync(res.room)
    })
})

const PORT = process.env.PORT || 3000
server.listen(PORT, ()=> {
    console.log(`server listening on port http://localhost:${PORT}`)
})