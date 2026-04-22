import { supabase } from './db.js';

/**
 * Subscribe to all changes for a room (room row + all player rows).
 * Returns the channel so the caller can unsubscribe on teardown.
 *
 * onRoomChange(payload)    — fired when the rooms row updates
 * onPlayersChange(payload) — fired on INSERT/UPDATE/DELETE in players for this room
 */
export function subscribeToRoom(roomId, { onRoomChange, onPlayersChange }) {
  const channel = supabase
    .channel(`room-${roomId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
      onRoomChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` },
      onPlayersChange,
    )
    .subscribe();

  return channel;
}

export function unsubscribe(channel) {
  if (channel) supabase.removeChannel(channel);
}
