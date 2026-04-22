import { getRoomWithPlayers, updateGameState, returnToLobby, heartbeat, removePlayer } from './db.js';
import { subscribeToRoom, unsubscribe } from './realtime.js';
import { getSession, clearSession } from './session.js';

// ----------------------------------------------------------------
// Bootstrap
// ----------------------------------------------------------------

const session = getSession();
if (!session) { window.location.href = 'index.html'; throw new Error('No session'); }

const { playerId, roomId } = session;

let room       = null;
let players    = [];
let channel    = null;
let gameModule = null;
let gameInst   = null;

const gameContainer = document.getElementById('game-container');

async function init() {
  try {
    const data = await getRoomWithPlayers(roomId);
    room    = data;
    players = data.players;

    if (room.status === 'lobby') {
      window.location.href = `lobby.html?roomId=${roomId}`;
      return;
    }
    if (room.status !== 'in_game' && room.status !== 'finished') {
      showFatal('This room is no longer active.');
      return;
    }
    if (!myPlayer()) {
      showFatal('You are not a member of this room.');
      return;
    }

    await loadGame();
    startHeartbeat();
    channel = subscribeToRoom(roomId, {
      onRoomChange:    handleRoomChange,
      onPlayersChange: handlePlayersChange,
    });
  } catch (err) {
    showFatal('Could not load the game. ' + (err.message ?? ''));
  }
}

init();

// ----------------------------------------------------------------
// Load game module dynamically
// ----------------------------------------------------------------

async function loadGame() {
  const gameType = room.game_type;
  if (!gameType) { showFatal('No game selected.'); return; }

  try {
    gameModule = await import(`./games/${gameType}.js`);
    renderGame(room.game_state, players);
  } catch (err) {
    showFatal(`Could not load game: ${gameType}`);
  }
}

function renderGame(gameState, currentPlayers) {
  gameContainer.innerHTML = '';
  const context = {
    gameState,
    myPlayer:  myPlayer(currentPlayers),
    players:   currentPlayers,
  };
  gameInst = gameModule.create(gameContainer, context, handleMove);
}

// ----------------------------------------------------------------
// Realtime handlers
// ----------------------------------------------------------------

async function handleRoomChange({ new: newRoom }) {
  if (!newRoom) return;
  room = { ...room, ...newRoom };

  if (room.status === 'lobby') {
    window.location.href = `lobby.html?roomId=${roomId}`;
    return;
  }

  if (gameInst) {
    gameInst.handleStateUpdate(room.game_state, players);
  }
}

async function handlePlayersChange() {
  const data = await getRoomWithPlayers(roomId);
  players = data.players;

  if (players.length < 2) {
    showOpponentLeft();
    return;
  }

  if (gameInst) {
    gameInst.handleStateUpdate(room.game_state, players);
  }
}

// ----------------------------------------------------------------
// Move handler — called by game module when local player moves
// ----------------------------------------------------------------

async function handleMove(newGameState) {
  room.game_state = newGameState;
  try {
    await updateGameState(roomId, newGameState);
  } catch (err) {
    console.error('Failed to save move', err);
  }
}

// ----------------------------------------------------------------
// Return to lobby (dispatched by game module)
// ----------------------------------------------------------------

gameContainer.addEventListener('duo:return-to-lobby', async () => {
  try {
    await returnToLobby(roomId);
    // Both clients will redirect via realtime
  } catch (err) {
    console.error('Failed to return to lobby', err);
    window.location.href = `lobby.html?roomId=${roomId}`;
  }
});

// ----------------------------------------------------------------
// Leave button
// ----------------------------------------------------------------

document.getElementById('leave-btn').addEventListener('click', async () => {
  if (!confirm('Leave this game? Your opponent will be notified.')) return;
  unsubscribe(channel);
  clearSession();
  await removePlayer(playerId).catch(() => {});
  window.location.href = 'index.html';
});

// ----------------------------------------------------------------
// Opponent disconnected
// ----------------------------------------------------------------

function showOpponentLeft() {
  const overlay = document.createElement('div');
  overlay.className = 'disconnect-overlay';
  overlay.innerHTML = `
    <div class="disconnect-box">
      <p class="disconnect-msg">Your opponent has left the game.</p>
      <a href="index.html" class="btn btn-primary">Back to home</a>
    </div>`;
  document.body.appendChild(overlay);
}

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------

function myPlayer(currentPlayers) {
  return (currentPlayers ?? players).find(p => p.id === playerId);
}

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
