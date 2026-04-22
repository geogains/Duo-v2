import { createRoom, joinRoom } from './db.js';
import { saveSession, clearSession } from './session.js';

// Clear any stale session on home page load
clearSession();

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------

function setLoading(btn, loading, defaultText) {
  btn.disabled = loading;
  btn.classList.toggle('loading', loading);
  if (!loading) btn.textContent = defaultText;
}

function showError(el, msg) {
  el.textContent = msg;
  el.classList.add('visible');
  setTimeout(() => el.classList.remove('visible'), 4000);
}

// ----------------------------------------------------------------
// Create room
// ----------------------------------------------------------------

const createNameInput = document.getElementById('create-name');
const createBtn       = document.getElementById('create-btn');
const createError     = document.getElementById('create-error');

createBtn.addEventListener('click', async () => {
  const name = createNameInput.value.trim();
  if (!name) { showError(createError, 'Please enter your name.'); return; }
  if (name.length > 24) { showError(createError, 'Name must be 24 characters or less.'); return; }

  setLoading(createBtn, true, 'Create Room');
  try {
    const { room, player } = await createRoom(name);
    saveSession({ playerId: player.id, roomId: room.id, roomCode: room.code });
    window.location.href = `lobby.html?roomId=${room.id}`;
  } catch (err) {
    showError(createError, err.message ?? 'Something went wrong. Please try again.');
    setLoading(createBtn, false, 'Create Room');
  }
});

createNameInput.addEventListener('keydown', e => { if (e.key === 'Enter') createBtn.click(); });

// ----------------------------------------------------------------
// Join room
// ----------------------------------------------------------------

const joinNameInput = document.getElementById('join-name');
const joinCodeInput = document.getElementById('join-code');
const joinBtn       = document.getElementById('join-btn');
const joinError     = document.getElementById('join-error');

// Auto-uppercase the room code input
joinCodeInput.addEventListener('input', () => {
  const pos = joinCodeInput.selectionStart;
  joinCodeInput.value = joinCodeInput.value.toUpperCase().replace(/[^A-Z]/g, '');
  joinCodeInput.setSelectionRange(pos, pos);
});

joinBtn.addEventListener('click', async () => {
  const name = joinNameInput.value.trim();
  const code = joinCodeInput.value.trim();

  if (!name) { showError(joinError, 'Please enter your name.'); return; }
  if (name.length > 24) { showError(joinError, 'Name must be 24 characters or less.'); return; }
  if (!code || code.length !== 6) { showError(joinError, 'Please enter a valid 6-letter room code.'); return; }

  setLoading(joinBtn, true, 'Join Room');
  try {
    const { room, player } = await joinRoom(code, name);
    saveSession({ playerId: player.id, roomId: room.id, roomCode: room.code });
    window.location.href = `lobby.html?roomId=${room.id}`;
  } catch (err) {
    showError(joinError, err.message ?? 'Something went wrong. Please try again.');
    setLoading(joinBtn, false, 'Join Room');
  }
});

[joinNameInput, joinCodeInput].forEach(el =>
  el.addEventListener('keydown', e => { if (e.key === 'Enter') joinBtn.click(); })
);
