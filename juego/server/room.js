const rooms = new Map()
const MAX_PLAYERS = 10
const MAX_POINTS = 5
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode () {
    let code 
    do {
        code = Array.from({length: 4}, ()=> CHARS[Math.floor(Math.random() * CHARS.length)]).join('')
    } while (rooms.has(code))
    return code
}

function createRoom (id, name) {
    const room = {
        code: newCode(),
        hostId: id,
        djId: id,
        status: 'lobby',
        videoId: null,
        buzzedId: null,
        players: [{id, name, points: 0}],
    }
    rooms.set(room.code, room);
    return room
}

function joinRoom (code, id, name) {
    const room = rooms.get(code)
    if(!room) return { error: 'Esa sala no existe' };
    if(room.status !== 'lobby') return { error: 'La partida ya empezo' }
    if(room.players.length >= MAX_PLAYERS) return { error: 'Se alcanzo el maximo de jugadores' }
    if(room.players.some((p)=> p.name.toLowerCase() === name.toLowerCase())) return { error: 'Ese nombre ya esta en uso' }
    room.players.push({id, name, points: 0})
    return {room};
}

function leaveRoom (code, id) {
    const room = rooms.get(code)
    if(!room) return null

    room.players = room.players.filter((p)=> p.id !== id)
    if(room.players.length === 0){
        rooms.delete(code)
        return null;
    }

    let stop = false
    if(room.hostId === id) room.hostId = room.players[0].id
    if(room.djId === id){
        room.djId = randomPlayerId(room)
        stop = true
    }
    if(room.buzzedId === id) stop = true

    if((stop) && room.status !== 'lobby'){
        room.status = 'idle'
        room.videoId = null
        room.buzzedId = null
    }
    return {room, stop}
}

function judge (room, correct) {
    const player = room.players.find((p) => p.id === room.buzzedId);
    room.buzzedId = null

    if(!player){
        room.status = 'playing'
        return {resume: true};
    }

    if(!correct){
        const lost = player.points > 0
        player.points = Math.max(0, player.points -1);
        room.status = 'playing'
        return {resume: true, penalized: lost ? player.name : null}
    }

    player.points +=1;
    room.status = 'idle'
    room.videoId = null

    if(player.points >= MAX_POINTS){
        room.djId = player.id;
        room.players.forEach((p)=> (p.points = 0))
        return {winner: player.name}
    }
    return {}
}

function publicState (room){
    return {
        code: room.code,
        status: room.status,
        hostId: room.hostId,
        videoId: room.videoId,
        djId: room.djId,
        buzzedId: room.buzzedId,
        players: room.players,
    }
}

function randomPlayerId (room) {
    return room.players[Math.floor(Math.random() * room.players.length)].id
}

const getRoom = (code) => rooms.get(code)

export { createRoom, joinRoom, leaveRoom, judge, publicState, getRoom, randomPlayerId }