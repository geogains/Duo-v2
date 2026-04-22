const KEY = 'duo_session';

export function saveSession({ playerId, roomId, roomCode }) {
  localStorage.setItem(KEY, JSON.stringify({ playerId, roomId, roomCode }));
}

export function getSession() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(KEY);
}
