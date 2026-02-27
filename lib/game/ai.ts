import { GameState, Move, Color, Position } from './types';
import { getAllPossibleMoves, executeMove, checkWin, getPieceAt } from './board';

// Evaluate board position from computer's perspective (black)
// Higher score = better for computer
export function evaluatePosition(state: GameState): number {
  let score = 0;

  // Check for immediate win/loss
  const winner = checkWin(state.board);
  if (winner === 'black') {
    return 10000; // Computer wins
  }
  if (winner === 'white') {
    return -10000; // Player wins
  }

  // Count pieces in potential winning lines
  score += evaluateLines(state.board, 'black') * 10;
  score -= evaluateLines(state.board, 'white') * 10;

  // Count pieces on board
  let blackPieces = 0;
  let whitePieces = 0;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const piece = getPieceAt(state.board, { row, col });
      if (piece) {
        if (piece.color === 'black') blackPieces++;
        else whitePieces++;
      }
    }
  }
  score += (blackPieces - whitePieces) * 5;

  // Pieces in hand (more is better for flexibility)
  score += state.computerPieces.length * 2;
  score -= state.playerPieces.length * 2;

  return score;
}

// Evaluate potential winning lines
function evaluateLines(board: (Piece | null)[][], color: Color): number {
  let score = 0;

  // Check rows
  for (let row = 0; row < 4; row++) {
    const line = board[row];
    score += evaluateLine(line, color);
  }

  // Check columns
  for (let col = 0; col < 4; col++) {
    const line = [board[0][col], board[1][col], board[2][col], board[3][col]];
    score += evaluateLine(line, color);
  }

  // Check main diagonal
  const mainDiag = [board[0][0], board[1][1], board[2][2], board[3][3]];
  score += evaluateLine(mainDiag, color);

  // Check anti-diagonal
  const antiDiag = [board[0][3], board[1][2], board[2][1], board[3][0]];
  score += evaluateLine(antiDiag, color);

  return score;
}

function evaluateLine(line: (Piece | null)[], color: Color): number {
  const count = line.filter(p => p && p.color === color).length;
  const empty = line.filter(p => !p).length;
  
  // If line has 3 of our color and 1 empty, very valuable (can win next move)
  if (count === 3 && empty === 1) return 100;
  // If line has 2 of our color and 2 empty, valuable
  if (count === 2 && empty === 2) return 10;
  // If line has 1 of our color and 3 empty, somewhat valuable
  if (count === 1 && empty === 3) return 1;
  
  return 0;
}

// Minimax with alpha-beta pruning
export function minimax(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  maximizingPlayer: boolean
): number {
  // Terminal conditions
  const winner = checkWin(state.board);
  if (winner === 'black') return 10000 - depth; // Prefer faster wins
  if (winner === 'white') return -10000 + depth; // Prefer slower losses
  if (depth === 0) return evaluatePosition(state);

  const moves = getAllPossibleMoves(state, maximizingPlayer ? 'black' : 'white');
  if (moves.length === 0) {
    return evaluatePosition(state);
  }

  if (maximizingPlayer) {
    let maxEval = -Infinity;
    for (const move of moves) {
      const newState = executeMove(state, move);
      const evaluation = minimax(newState, depth - 1, alpha, beta, false);
      maxEval = Math.max(maxEval, evaluation);
      alpha = Math.max(alpha, evaluation);
      if (beta <= alpha) break; // Alpha-beta pruning
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      const newState = executeMove(state, move);
      const evaluation = minimax(newState, depth - 1, alpha, beta, true);
      minEval = Math.min(minEval, evaluation);
      beta = Math.min(beta, evaluation);
      if (beta <= alpha) break; // Alpha-beta pruning
    }
    return minEval;
  }
}

// Get best move for computer using minimax
export function getBestMove(state: GameState, depth: number = 3): Move | null {
  const moves = getAllPossibleMoves(state, 'black');
  if (moves.length === 0) return null;

  let bestMove: Move | null = null;
  let bestEval = -Infinity;

  for (const move of moves) {
    const newState = executeMove(state, move);
    const evaluation = minimax(newState, depth - 1, -Infinity, Infinity, false);
    
    if (evaluation > bestEval) {
      bestEval = evaluation;
      bestMove = move;
    }
  }

  return bestMove;
}

// Simpler heuristic-based AI (faster, for when minimax is too slow)
export function getHeuristicMove(state: GameState): Move | null {
  const moves = getAllPossibleMoves(state, 'black');
  if (moves.length === 0) return null;

  // Prioritize moves that:
  // 1. Win immediately
  // 2. Block opponent's win
  // 3. Create 3-in-a-row
  // 4. Block opponent's 3-in-a-row

  let bestMove: Move | null = null;
  let bestScore = -Infinity;

  for (const move of moves) {
    const newState = executeMove(state, move);
    
    // Check if this move wins
    const winner = checkWin(newState.board);
    if (winner === 'black') {
      return move; // Immediate win
    }

    // Check if this blocks opponent win
    let score = 0;
    const playerMoves = getAllPossibleMoves(newState, 'white');
    for (const playerMove of playerMoves) {
      const testState = executeMove(newState, playerMove);
      if (checkWin(testState.board) === 'white') {
        score += 1000; // Blocking opponent win is very valuable
        break;
      }
    }

    // Evaluate position after move
    score += evaluatePosition(newState);

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return bestMove || moves[0]; // Fallback to first move
}
