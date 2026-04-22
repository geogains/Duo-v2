/**
 * Game registry — the single place to add new games.
 *
 * Each entry describes a game card shown in the lobby and tells
 * game.js which module to dynamically import at runtime.
 *
 * To add a new game:
 *   1. Create js/games/your-game-id.js exporting { create, buildInitialState }
 *   2. Add an entry below
 */
export const GAMES = {
  'noughts-and-crosses': {
    id:          'noughts-and-crosses',
    name:        'Noughts & Crosses',
    description: 'Classic 3×3 grid game',
    icon:        '⭕',
    minPlayers:  2,
    maxPlayers:  2,
  },
  // Example future entries:
  // 'higher-lower': {
  //   id: 'higher-lower', name: 'Higher or Lower',
  //   description: 'Guess if the next number is higher or lower',
  //   icon: '🃏', minPlayers: 2, maxPlayers: 2,
  // },
};

export function getGame(id) {
  return GAMES[id] ?? null;
}

export function allGames() {
  return Object.values(GAMES);
}
