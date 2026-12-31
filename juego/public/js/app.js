const socket = io()
const COLORS = ['#FF5C8A', '#FFD166', '#7DD3FC', '#A7F3D0', '#C4B5FD', '#FDBA74'];
const $ = (s) => document.querySelector(s)

let state = null;
let results = []
let player = null
let playerReady = false

const isDj = () => state && state.djId === socket.id
const nameOf = (id) => state.players.find((p) => p.id === id)?.name ?? '';

function el (tag, cls, text) {
    const e = document.createElement(tag)
    if(cls) e.className = cls
    if(text !== undefined) e.textContent = text
    return e
}

function toast (msg) {
    const t = $('#toast')
    t.textContent = msg
    t.hidden = false
    clearTimeout(toast.timer)
    toast.timer = setTimeout(() => (t.hidden = true), 3500)
}

window.onYouTubeIframeAPIReady = () => {
    player = new YT.Player('yt', {
        width: '200',
        height: '113',
        playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0, origin: location.origin },
        events: {
            onReady: () => (playerReady = true),
            onError: () => isDj() && socket.emit('song-failed'),
            onStateChange: (e) => {
                $('#toggle-play').textContent =
                e.data === YT.PlayerState.PAUSED ? 'Reanudar' : 'Pausar'
            },
        }
    })
}

const yt = (fn) => playerReady && fn()

socket.on('pause', () => isDj() && yt(() => player.pauseVideo()))
socket.on('resume', () => isDj() && yt(() => player.playVideo()))
socket.on('stop', () => yt(() => player.stopVideo()))
socket.on('toast', toast)


function show (id) {
    document.querySelectorAll('.screen').forEach((s) => s.hidden = s.id !== id)
}

function playerRow (p, i, extra) {
    const li = el('li', 'row')
    const av = el('div', 'avatar', p.name[0].toUpperCase())
    av.style.background = COLORS[i % COLORS.length]
    li.append(av, el('div', 'grow', p.name))
    if(extra) li.append(extra)
    return li
}

function renderResults () {
    const ul = $('#results')
    const top = ul.scrollTop 
    ul.replaceChildren()
    results.forEach((r) => {
        const li = el('li', 'row result')
        const playing = state && state.videoId === r.videoId
        if(playing) li.classList.add('playing')

        const img = el('img')
        img.src = r.thumb
        img.alt = ''

        const info = el('div', 'grow')
        info.append(el('div', 'title', r.title), el('div', 'channel', r.channel))

        const btn = el('button', 'btn btn-small', playing ? 'Sonando' : 'Poner')
        btn.onclick = () => {
            yt(()=> player.loadVideoById(r.videoId))
            socket.emit('set-song', r.videoId)
        }

        li.append(img, info, btn)
        ul.append(li)
    })
    ul.scrollTop = top 
}

function render () {
    const s = state
    if(!s) return;

    $('#player-box').classList.toggle('off', s.status === 'lobby' || !isDj());

    if(s.status === 'lobby') {
        show('lobby')
        $('#room-code').textContent = s.code;
        $('#players-count').textContent = `Jugadores · ${s.players.length} de 10`
        const ul = $('#lobby-players')
        ul.replaceChildren()
        s.players.forEach((p, i) => {
            ul.append(playerRow(p, i, p.id === s.hostId ? el('span', 'tag', 'Anfitrion') : null))
        })
        $('#start').hidden = s.hostId !== socket.id
        $('#start').disabled = s.players.length < 2
        return
    }

    if(isDj()) {
        show('dj')
        const buzzed = s.status === 'buzzed'
        $('#dj-search').hidden = buzzed
        $('#dj-judge').hidden = !buzzed;
        if(buzzed) $('#buzzed-name').textContent = nameOf(s.buzzedId)
        $('#toggle-play').hidden = s.status !== 'playing'
        renderResults()

        const ul = $('#dj-scores')
        ul.replaceChildren()
        s.players
            .filter((p) => p.id !== s.djId)
            .forEach((p, i) => {
                const dots = el('span', 'dots', '●'.repeat(p.points) + '○'.repeat(5 - p.points))
                ul.append(playerRow(p, i, dots))
            })
        return
    }

    show('buzzer')
    const me = s.players.find((p) => p.id === socket.id);
    $('#my-points').textContent = `Tus puntos: ${me.points} / 5`;
    $('#buzz').disabled = s.status !== 'playing'
    $('#buzz').textContent = s.status === 'playing' ? '¡YO!' : '...'
    $('#buzz-status').textContent =
        s.status === 'playing' ? 'SUENA UNA CANCIÓN'
        : s.status === 'buzzed' ? `${nameOf(s.buzzedId)} apretó primero`.toUpperCase()
        : `ESPERANDO A ${nameOf(s.djId)}`.toUpperCase()
}

socket.on('state', (s) => {
    state = s
    render()
})

const homeError = (msg) => ($('#home-error').textContent = msg || '')

let mode = 'join';

function openForm(m) {
    mode = m;
    homeError('');
    $('#home-title').textContent = m === 'create' ? 'Crear una sala' : 'Unirme a una sala';
    $('#code-field').hidden = m === 'create';
    $('#submit').textContent = m === 'create' ? 'Crear sala' : 'Entrar a la sala';
    show('home');
    $('#name').focus();
}

$('#go-create').onclick = () => openForm('create');
$('#go-join').onclick = () => openForm('join');
$('#back').onclick = () => show('landing');

$('#home-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (mode === 'create') {
        socket.emit('create-room', $('#name').value, (r) => homeError(r.error));
    } else {
        socket.emit('join-room', { code: $('#code').value, name: $('#name').value }, (r) => homeError(r.error));
    }
});

$('#copy-link').onclick = async () => {
    await navigator.clipboard.writeText(`${location.origin}/?sala=${state.code}`)
    toast('Link copiado')
}

$('#start').onclick = () => socket.emit('start-game');
$('#buzz').onclick = () => socket.emit('buzz')
$('#ok').onclick = () => socket.emit('judge', true)
$('#fail').onclick = () => {
    socket.emit('judge', false)
    yt(()=> player.playVideo())
}
$('#toggle-play').onclick = () => yt(() => {
    if (player.getPlayerState() === YT.PlayerState.PLAYING) player.pauseVideo()
    else player.playVideo()
})

let searchTimer = null
let searchSeq = null

function runSearch (q) {
    const seq = ++searchSeq
    $('#results').replaceChildren(el('li', 'muted', 'Buscando…'))
    socket.emit('search', q, (res) => {
        if(seq !== searchSeq) return 
        if(res.error) {
            $('#results').replaceChildren()
            return toast(res.error)
        }
        results = res.results
        renderResults()
        if(results.length === 0) $('#results').append(el('li', 'muted', 'No encontré nada'))
    })
}

$('#q').addEventListener('input', ()=> {
    clearTimeout(searchTimer)
    const q = $('#q').value.trim()
    if(q.length < 3) {
        searchSeq++
        results = []
        renderResults()
        return
    }
    searchTimer = setTimeout(() => runSearch(q), 600)
})

$('#search-form').addEventListener('submit', (e) => {
    e.preventDefault()
    clearTimeout(searchTimer)
    const q = $('#q').value.trim()
    if(q.length >= 3) runSearch(q)
})

const sala = new URLSearchParams(location.search).get('sala');
if (sala) {
    $('#code').value = sala.toUpperCase();
    openForm('join');
}