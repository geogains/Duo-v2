import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { CONFIG } from './config.js';

if (
  !CONFIG.SUPABASE_URL  || CONFIG.SUPABASE_URL  === 'YOUR_SUPABASE_URL' ||
  !CONFIG.SUPABASE_ANON_KEY || CONFIG.SUPABASE_ANON_KEY === 'YOUR_SUPABASE_ANON_KEY'
) {
  throw new Error(
    '[Duo] Supabase credentials are not set.\n' +
    'Open js/config.js and replace the placeholder values with your project URL and anon key.\n' +
    'Find them at: Supabase Dashboard → Project Settings → API'
  );
}

export const supabase = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);

// --------------- Room code generation ---------------

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O (confusable)

function generateCode() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

// --------------- Room operations ---------------

export async function createRoom(hostName) {
  // Retry a few times to avoid (extremely unlikely) code collision
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode();

    const { data: room, error: roomErr } = await supabase
      .from('rooms')
      .insert({ code, status: 'waiting' })
      .select()
      .single();

    if (roomErr) {
      if (roomErr.code === '23505') continue; // unique violation → retry
      throw roomErr;
    }

    const { data: player, error: playerErr } = await supabase
      .from('players')
      .insert({ room_id: room.id, name: hostName, is_host: true })
      .select()
      .single();

    if (playerErr) throw playerErr;

    // Open the room now that the host is seated
    await supabase.from('rooms').update({ status: 'lobby' }).eq('id', room.id);

    return { room: { ...room, status: 'lobby' }, player };
  }
  throw new Error('Could not generate a unique room code. Please try again.');
}

export async function joinRoom(code, guestName) {
  const { data: rooms, error: roomErr } = await supabase
    .from('rooms')
    .select('*, players(*)')
    .eq('code', code.trim().toUpperCase())
    .eq('status', 'lobby');

  if (roomErr) throw roomErr;
  if (!rooms || rooms.length === 0) throw new Error('Room not found or no longer available.');

  const room = rooms[0];
  if (room.players.length >= 2) throw new Error('This room is already full.');

  const { data: player, error: playerErr } = await supabase
    .from('players')
    .insert({ room_id: room.id, name: guestName, is_host: false })
    .select()
    .single();

  if (playerErr) throw playerErr;
  return { room, player };
}

export async function getRoomWithPlayers(roomId) {
  const { data, error } = await supabase
    .from('rooms')
    .select('*, players(*)')
    .eq('id', roomId)
    .single();

  if (error) throw error;
  return data;
}

// --------------- Player operations ---------------

export async function setReady(playerId, isReady) {
  const { error } = await supabase
    .from('players')
    .update({ is_ready: isReady })
    .eq('id', playerId);
  if (error) throw error;
}

export async function heartbeat(playerId) {
  await supabase
    .from('players')
    .update({ last_seen: new Date().toISOString() })
    .eq('id', playerId);
}

export async function removePlayer(playerId) {
  await supabase.from('players').delete().eq('id', playerId);
}

// --------------- Lobby / game start ---------------

export async function selectGame(roomId, gameType) {
  const { error } = await supabase
    .from('rooms')
    .update({ game_type: gameType })
    .eq('id', roomId);
  if (error) throw error;
}

export async function startGame(roomId, initialGameState) {
  const { error } = await supabase
    .from('rooms')
    .update({ status: 'in_game', game_state: initialGameState })
    .eq('id', roomId);
  if (error) throw error;
}

export async function updateGameState(roomId, gameState) {
  const { error } = await supabase
    .from('rooms')
    .update({ game_state: gameState })
    .eq('id', roomId);
  if (error) throw error;
}

export async function returnToLobby(roomId) {
  const { error } = await supabase
    .from('rooms')
    .update({ status: 'lobby', game_type: null, game_state: {} })
    .eq('id', roomId);
  if (error) throw error;

  // Reset ready state for all players
  await supabase
    .from('players')
    .update({ is_ready: false })
    .eq('room_id', roomId);
}
