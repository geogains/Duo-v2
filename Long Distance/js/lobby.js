import { getRoomWithPlayers, setReady, selectGame, startGame, returnToLobby, heartbeat, removePlayer } from './db.js';
import { subscribeToRoom, unsubscribe } from './realtime.js';
import { getSession, clearSession } from './session.js';
import { allGames } from './games/registry.js';

// ----------------------------------------------------------------
// Bootstrap
// ----------------------------------------------------------------

const session = getSession();
if (!session) { window.location.href = 'index.html'; throw new Error('No session'); }

const { playerId, roomId, roomCode } = session;

let room    = null;
let players = [];
let channel = null;

const $ = id => document.getElementById(id);

async function init() {
  try {
    const data = await getRoomWithPlayers(roomId);
    room    = data;
    players = data.players;

    // If the game already started (e.g. after a refresh), go to game
    if (room.status === 'in_game') {
      window.location.href = `game.html?roomId=${roomId}`;
      return;
    }
    if (room.status === 'finished') {
      showFatal('This room has ended. Start a new game!');
      return;
    }

    renderLobby();
    startHeartbeat();
    channel = subscribeToRoom(roomId, {
      onRoomChange:    handleRoomChange,
      onPlayersChange: handlePlayersChange,
    });
  } catch (err) {
    showFatal('Could not load the room. The code may have expired.');
  }
}

init();

// ----------------------------------------------------------------
// Realtime handlers
// ----------------------------------------------------------------

async function handleRoomChange({ new: newRoom }) {
  if (!newRoom) return;
  room = { ...room, ...newRoom };

  if (room.status === 'in_game') {
    window.location.href = `game.html?roomId=${roomId}`;
    return;
  }

  renderLobby();
}

async function handlePlayersChange() {
  // Refetch all players to get a consistent list
  const data = await getRoomWithPlayers(roomId);
  room    = data;
  players = data.players;
  renderLobby();
}

// ----------------------------------------------------------------
// Render
// ----------------------------------------------------------------

function myPlayer()   { return players.find(p => p.id === playerId); }
function isHost()     { return myPlayer()?.is_host ?? false; }
function opponent()   { return players.find(p => p.id !== playerId); }
function bothPresent(){ return players.length === 2; }
function bothReady()  { return bothPresent() && players.every(p => p.is_ready); }

function renderLobby() {
  const me   = myPlayer();
  if (!me) { showFatal('You are no longer in this room.'); return; }

  const them = opponent();

  // Room code
  $('room-code').textContent = room.code;

  // Players
  renderPlayerSlot('player-me',   me,   true);
  renderPlayerSlot('player-them', them, false);

  // Game selection (host only)
  $('game-select-section').style.display = isHost() ? 'block' : 'none';
  if (isHost()) renderGameCards();

  // Selected game display for guest
  const selectedGameEl = $('selected-game-display');
  if (!isHost()) {
    if (room.game_type) {
      selectedGameEl.textContent = `Host has chosen: ${formatGameName(room.game_type)}`;
      selectedGameEl.style.display = 'block';
    } else {
      selectedGameEl.textContent = 'Waiting for host to choose a game…';
      selectedGameEl.style.display = 'block';
    }
  } else {
    selectedGameEl.style.display = 'none';
  }

  // Ready button
  const readyBtn = $('ready-btn');
  readyBtn.textContent = me.is_ready ? 'Not Ready' : 'Ready';
  readyBtn.classList.toggle('active', me.is_ready);

  // Start button (host only)
  const startBtn = $('start-btn');
  startBtn.style.display = isHost() ? 'block' : 'none';
  const canStart = isHost() && bothReady() && !!room.game_type;
  startBtn.disabled = !canStart;

  // Status message
  renderStatus();
}

function renderPlayerSlot(elId, player, isMe) {
  const el = $(elId);
  if (!player) {
    el.innerHTML = `
      <div class="player-slot empty">
        <div class="player-avatar">?</div>
        <div class="player-info">
          <span class="player-name text-muted">Waiting for player…</span>
        </div>
      </div>`;
    return;
  }

  const isOnline    = isOnlineCheck(player);
  const readyClass  = player.is_ready ? 'ready' : 'not-ready';
  const readyLabel  = player.is_ready ? 'Ready ✓' : 'Not ready';

  el.innerHTML = `
    <div class="player-slot ${readyClass}">
      <div class="player-avatar">${player.name[0].toUpperCase()}</div>
      <div class="player-info">
        <div class="player-name-row">
          <span class="player-name">${player.name}</span>
          ${player.is_host ? '<span class="badge badge-host">Host</span>' : ''}
          ${isMe ? '<span class="badge badge-you">You</span>' : ''}
        </div>
        <div class="player-status-row">
          <span class="ready-pill ${readyClass}">${readyLabel}</span>
          ${!isOnline ? '<span class="online-dot offline" title="May be disconnected">●</span>' : ''}
        </div>
      </div>
    </div>`;
}

function renderGameCards() {
  const grid = $('game-cards-grid');
  grid.innerHTML = allGames().map(game => `
    <button
      class="game-card ${room.game_type === game.id ? 'selected' : ''}"
      data-game="${game.id}"
      aria-pressed="${room.game_type === game.id}"
    >
      <span class="game-card-icon">${game.icon}</span>
      <span class="game-card-name">${game.name}</span>
      <span class="game-card-desc">${game.description}</span>
    </button>
  `).join('');
}

function renderStatus() {
  const el = $('lobby-status');
  if (!bothPresent()) {
    el.textContent = 'Share the room code with your friend to get started.';
    return;
  }
  if (!room.game_type) {
    el.textContent = isHost() ? 'Choose a game below, then both players hit Ready.' : 'Waiting for host to choose a game.';
    return;
  }
  if (!bothReady()) {
    const me = myPlayer();
    el.textContent = me?.is_ready ? 'You\'re ready! Waiting for your friend…' : 'Both players need to be ready to start.';
    return;
  }
  el.textContent = isHost() ? 'Everyone\'s ready! Hit Start Game.' : 'Everyone\'s ready! Waiting for host to start…';
}

function formatGameName(id) {
  return id.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}

function isOnlineCheck(player) {
  if (!player?.last_seen) return true;
  return (Date.now() - new Date(player.last_seen).getTime()) < 90_000;
}

// ----------------------------------------------------------------
// Actions
// ----------------------------------------------------------------

$('copy-code-btn').addEventListener('click', () => {
  navigator.clipboard.writeText(room.code).then(() => {
    const btn = $('copy-code-btn');
    btn.textContent = 'Copied!';
    setTimeout(() => btn.textContent = 'Copy', 2000);
  });
});

$('ready-btn').addEventListener('click', async () => {
  const me = myPlayer();
  if (!me) return;
  $('ready-btn').disabled = true;
  try {
    await setReady(playerId, !me.is_ready);
  } finally {
    $('ready-btn').disabled = false;
  }
});

// Game card selection (host only, using event delegation)
$('game-cards-grid').addEventListener('click', async e => {
  if (!isHost()) return;
  const card = e.target.closest('[data-game]');
  if (!card) return;
  const gameId = card.dataset.game;
  if (room.game_type === gameId) return;
  try {
    await selectGame(roomId, gameId);
  } catch (err) {
    console.error('Failed to select game', err);
  }
});

$('start-btn').addEventListener('click', async () => {
  if (!isHost()) return;
  if (!bothReady() || !room.game_type) return;

  const btn = $('start-btn');
  btn.disabled = true;
  btn.classList.add('loading');

  try {
    // Build game-specific initial state
    // Dynamic import so it works for any future game too
    const module = await import(`./games/${room.game_type}.js`);
    const initialState = module.buildInitialState(players);
    await startGame(roomId, initialState);
    // Both clients will redirect via realtime handler
  } catch (err) {
    console.error('Failed to start game', err);
    btn.disabled = false;
    btn.classList.remove('loading');
  }
});

$('leave-btn').addEventListener('click', async () => {
  if (!confirm('Leave this room?')) return;
  unsubscribe(channel);
  clearSession();
  // If host leaves, let the room linger — guest will see "connection lost" on next heartbeat check
  await removePlayer(playerId).catch(() => {});
  window.location.href = 'index.html';
});

// ----------------------------------------------------------------
// Heartbeat
// ----------------------------------------------------------------

let heartbeatInterval = null;

function startHeartbeat() {
  heartbeat(playerId);
  heartbeatInterval = setInterval(() => heartbeat(playerId), 30_000);
}

window.addEventListener('beforeunload', () => {
  clearInterval(heartbeatInterval);
  unsubscribe(channel);
});

// ----------------------------------------------------------------
// Fatal error display
// ----------------------------------------------------------------

function showFatal(msg) {
  document.querySelector('main').innerHTML = `
    <div class="fatal-screen">
      <p>${msg}</p>
      <a href="index.html" class="btn btn-primary">Back to home</a>
    </div>`;
}
