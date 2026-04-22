/**
 * Noughts & Crosses (Tic-Tac-Toe)
 *
 * Standard game module interface:
 *   create(container, context, onMove) → instance { handleStateUpdate(state, players) }
 *   buildInitialState(players)         → initial game_state object for the DB
 *
 * context = { gameState, myPlayer, players }
 * onMove(newGameState)  — called when local player makes a valid move
 */

const WIN_COMBOS = [
  [0,1,2],[3,4,5],[6,7,8], // rows
  [0,3,6],[1,4,7],[2,5,8], // cols
  [0,4,8],[2,4,6],         // diagonals
];

// ----------------------------------------------------------------
// Pure game logic
// ----------------------------------------------------------------

function checkResult(board) {
  for (const combo of WIN_COMBOS) {
    const [a, b, c] = combo;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], combo }; // winner is 'X' or 'O'
    }
  }
  if (board.every(cell => cell !== null)) return { winner: 'draw', combo: null };
  return null;
}

// ----------------------------------------------------------------
// Initial state builder (called by game.js when starting a game)
// ----------------------------------------------------------------

export function buildInitialState(players) {
  const host   = players.find(p => p.is_host);
  const guest  = players.find(p => !p.is_host);
  // Randomly pick who goes first
  const firstPlayerId = Math.random() < 0.5 ? host.id : guest.id;

  return {
    board:         Array(9).fill(null), // null | 'X' | 'O'
    currentTurn:   firstPlayerId,
    hostPlayerId:  host.id,
    guestPlayerId: guest.id,
    winner:        null,               // 'X' | 'O' | 'draw' | null
    winCombo:      null,               // [idx,idx,idx] | null
    rematchVotes:  [],                 // player ids who voted rematch
    scores:        { [host.id]: 0, [guest.id]: 0 },
  };
}

// ----------------------------------------------------------------
// UI renderer
// ----------------------------------------------------------------

export function create(container, { gameState, myPlayer, players }, onMove) {
  container.innerHTML = buildHTML(gameState, myPlayer, players);
  attachEvents(container, gameState, myPlayer, players, onMove);

  // Return instance with update method
  return {
    handleStateUpdate(newState, newPlayers) {
      const updated = renderUpdate(container, newState, myPlayer, newPlayers, onMove);
      return updated;
    },
  };
}

// ----------------------------------------------------------------
// HTML template
// ----------------------------------------------------------------

function buildHTML(state, myPlayer, players) {
  const host  = players.find(p => p.is_host);
  const guest = players.find(p => !p.is_host);

  const hostSymbol  = 'X';
  const guestSymbol = 'O';

  const mySymbol    = myPlayer.is_host ? 'X' : 'O';
  const theirSymbol = myPlayer.is_host ? 'O' : 'X';
  const opponent    = myPlayer.is_host ? guest : host;

  const result     = checkResult(state.board);
  const isMyTurn   = !result && state.currentTurn === myPlayer.id;
  const gameOver   = !!result;

  const turnMsg = gameOver
    ? ''
    : isMyTurn
      ? 'Your turn'
      : `${opponent?.name ?? 'Opponent'}'s turn…`;

  return `
    <div class="ttt">
      <div class="ttt-scoreboard">
        <div class="ttt-player ${state.currentTurn === host.id && !gameOver ? 'active' : ''}">
          <span class="ttt-symbol x">${hostSymbol}</span>
          <span class="ttt-name">${host.name}${host.id === myPlayer.id ? ' (you)' : ''}</span>
          <span class="ttt-score">${state.scores?.[host.id] ?? 0}</span>
        </div>
        <div class="ttt-vs">VS</div>
        <div class="ttt-player ${state.currentTurn === guest?.id && !gameOver ? 'active' : ''}">
          <span class="ttt-symbol o">${guestSymbol}</span>
          <span class="ttt-name">${guest?.name ?? '…'}${guest?.id === myPlayer.id ? ' (you)' : ''}</span>
          <span class="ttt-score">${state.scores?.[guest?.id] ?? 0}</span>
        </div>
      </div>

      <p class="ttt-turn-msg" id="ttt-turn-msg">${turnMsg}</p>

      <div class="ttt-board" id="ttt-board">
        ${state.board.map((cell, i) => `
          <button
            class="ttt-cell${cell ? ' filled ' + cell.toLowerCase() : ''}${result?.combo?.includes(i) ? ' winning' : ''}"
            data-idx="${i}"
            ${!isMyTurn || cell || gameOver ? 'disabled' : ''}
            aria-label="Cell ${i + 1}${cell ? ': ' + cell : ''}"
          >${cell ?? ''}</button>
        `).join('')}
      </div>

      ${gameOver ? buildResultHTML(result, state, myPlayer, players) : ''}
    </div>
  `;
}

function buildResultHTML(result, state, myPlayer, players) {
  const host   = players.find(p => p.is_host);
  const guest  = players.find(p => !p.is_host);

  let headline, subtext;
  if (result.winner === 'draw') {
    headline = "It's a draw!";
    subtext  = 'Evenly matched 🤝';
  } else {
    // result.winner is 'X' or 'O'
    const winnerIsHost = result.winner === 'X';
    const winner = winnerIsHost ? host : guest;
    const iWon   = winner.id === myPlayer.id;
    headline = iWon ? 'You won! 🎉' : 'You lost 💔';
    subtext  = iWon ? `Nice one, ${myPlayer.name}!` : `${winner.name} takes this one.`;
  }

  const myVoted   = state.rematchVotes?.includes(myPlayer.id);
  const bothVoted = state.rematchVotes?.length === 2;

  return `
    <div class="ttt-result" id="ttt-result">
      <div class="ttt-result-inner">
        <h2 class="ttt-headline">${headline}</h2>
        <p class="ttt-subtext">${subtext}</p>
        <div class="ttt-result-actions">
          <button class="btn btn-primary" id="ttt-rematch-btn" ${myVoted ? 'disabled' : ''}>
            ${myVoted ? (bothVoted ? 'Starting…' : 'Waiting for opponent…') : 'Rematch'}
          </button>
          <button class="btn btn-ghost" id="ttt-lobby-btn">Back to lobby</button>
        </div>
        ${state.rematchVotes?.length === 1 && !myVoted ? '<p class="ttt-waiting-msg">Opponent wants a rematch!</p>' : ''}
      </div>
    </div>
  `;
}

// ----------------------------------------------------------------
// Event handling
// ----------------------------------------------------------------

function attachEvents(container, state, myPlayer, players, onMove) {
  // Board cell clicks
  container.addEventListener('click', e => {
    const cell = e.target.closest('[data-idx]');
    if (cell) handleCellClick(parseInt(cell.dataset.idx, 10), state, myPlayer, players, onMove, container);

    if (e.target.id === 'ttt-rematch-btn') handleRematch(state, myPlayer, players, onMove, container);
    if (e.target.id === 'ttt-lobby-btn')   handleLobby(container);
  });
}

function handleCellClick(idx, state, myPlayer, players, onMove, container) {
  // Guard: must be my turn, cell must be empty, game must not be over
  if (state.currentTurn !== myPlayer.id) return;
  if (state.board[idx] !== null) return;
  if (checkResult(state.board)) return;

  const mySymbol  = myPlayer.is_host ? 'X' : 'O';
  const newBoard  = [...state.board];
  newBoard[idx]   = mySymbol;

  const result    = checkResult(newBoard);
  const host      = players.find(p => p.is_host);
  const guest     = players.find(p => !p.is_host);
  const nextTurn  = result
    ? state.currentTurn // doesn't matter, game over
    : (state.currentTurn === host.id ? guest.id : host.id);

  const newScores = { ...state.scores };
  if (result?.winner && result.winner !== 'draw') {
    // result.winner is 'X' or 'O' — map to player id
    const winnerId = result.winner === 'X' ? host.id : guest.id;
    newScores[winnerId] = (newScores[winnerId] ?? 0) + 1;
  }

  const newState = {
    ...state,
    board:       newBoard,
    currentTurn: nextTurn,
    winner:      result?.winner ?? null,
    winCombo:    result?.combo  ?? null,
    scores:      newScores,
  };

  onMove(newState);
}

function handleRematch(state, myPlayer, players, onMove, container) {
  if (state.rematchVotes?.includes(myPlayer.id)) return;

  const votes = [...(state.rematchVotes ?? []), myPlayer.id];

  if (votes.length === 2) {
    // Both voted — start fresh game
    const host  = players.find(p => p.is_host);
    const guest = players.find(p => !p.is_host);
    const firstId = Math.random() < 0.5 ? host.id : guest.id;

    const newState = {
      board:         Array(9).fill(null),
      currentTurn:   firstId,
      hostPlayerId:  host.id,
      guestPlayerId: guest.id,
      winner:        null,
      winCombo:      null,
      rematchVotes:  [],
      scores:        state.scores, // carry scores across rematches
    };
    onMove(newState);
  } else {
    // Record my vote
    onMove({ ...state, rematchVotes: votes });
  }
}

function handleLobby(container) {
  // Dispatch a custom event; game.js listens and calls returnToLobby
  container.dispatchEvent(new CustomEvent('duo:return-to-lobby', { bubbles: true }));
}

// ----------------------------------------------------------------
// In-place DOM update (called on realtime state changes)
// ----------------------------------------------------------------

function renderUpdate(container, newState, myPlayer, players, onMove) {
  // Re-render the whole game — simple and correct for a small board
  container.innerHTML = buildHTML(newState, myPlayer, players);
  attachEvents(container, newState, myPlayer, players, onMove);
}
