import { GameState, Piece, Position, PieceType, Color, Move } from './types';

export function isValidPosition(pos: Position): boolean {
  return pos.row >= 0 && pos.row < 4 && pos.col >= 0 && pos.col < 4;
}

export function getPieceAt(board: (Piece | null)[][], pos: Position): Piece | null {
  if (!isValidPosition(pos)) return null;
  return board[pos.row][pos.col];
}

export function setPieceAt(board: (Piece | null)[][], pos: Position, piece: Piece | null): void {
  if (!isValidPosition(pos)) return;
  board[pos.row][pos.col] = piece;
}

// Count how many pieces of a given color are currently on the board
function countPiecesOnBoard(board: (Piece | null)[][], color: Color): number {
  let count = 0;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const piece = getPieceAt(board, { row, col });
      if (piece && piece.color === color) {
        count++;
      }
    }
  }
  return count;
}

// Get all valid moves for a piece at a given position
export function getValidMoves(
  board: (Piece | null)[][],
  pos: Position,
  pieceType: PieceType,
  color: Color
): Position[] {
  const moves: Position[] = [];
  const piece = getPieceAt(board, pos);
  if (!piece || piece.type !== pieceType || piece.color !== color) return moves;

  switch (pieceType) {
    case 'pawn':
      // Pawn moves forward one square (white up, black down)
      const direction = color === 'white' ? -1 : 1;
      const newRow = pos.row + direction;
      if (newRow >= 0 && newRow < 4) {
        const forwardPos: Position = { row: newRow, col: pos.col };
        if (!getPieceAt(board, forwardPos)) {
          moves.push(forwardPos);
        }
        // Pawn can capture diagonally
        for (const colOffset of [-1, 1]) {
          const captureCol = pos.col + colOffset;
          if (captureCol >= 0 && captureCol < 4) {
            const capturePos: Position = { row: newRow, col: captureCol };
            const target = getPieceAt(board, capturePos);
            if (target && target.color !== color) {
              moves.push(capturePos);
            }
          }
        }
      }
      break;

    case 'rook':
      // Rook moves horizontally and vertically (can't jump over pieces)
      // Vertical moves
      for (const rowOffset of [-1, 1]) {
        for (let i = 1; i < 4; i++) {
          const newRow = pos.row + rowOffset * i;
          if (newRow < 0 || newRow >= 4) break;
          const newPos: Position = { row: newRow, col: pos.col };
          const target = getPieceAt(board, newPos);
          if (!target) {
            moves.push(newPos);
          } else if (target.color !== color) {
            moves.push(newPos); // Can capture
            break;
          } else {
            break; // Blocked by own piece
          }
        }
      }
      // Horizontal moves
      for (const colOffset of [-1, 1]) {
        for (let i = 1; i < 4; i++) {
          const newCol = pos.col + colOffset * i;
          if (newCol < 0 || newCol >= 4) break;
          const newPos: Position = { row: pos.row, col: newCol };
          const target = getPieceAt(board, newPos);
          if (!target) {
            moves.push(newPos);
          } else if (target.color !== color) {
            moves.push(newPos); // Can capture
            break;
          } else {
            break; // Blocked by own piece
          }
        }
      }
      break;

    case 'bishop':
      // Bishop moves diagonally (all squares in diagonal directions, can't jump over pieces)
      for (const [rowOffset, colOffset] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        for (let i = 1; i < 4; i++) {
          const newRow = pos.row + rowOffset * i;
          const newCol = pos.col + colOffset * i;
          if (newRow < 0 || newRow >= 4 || newCol < 0 || newCol >= 4) {
            break; // Out of bounds
          }

          const newPos: Position = { row: newRow, col: newCol };
          const target = getPieceAt(board, newPos);

          if (!target) {
            // Empty square - can move here and keep going
            moves.push(newPos);
          } else {
            // Occupied square - can capture enemy but must stop, cannot jump own pieces
            if (target.color !== color) {
              moves.push(newPos);
            }
            break;
          }
        }
      }
      break;

    case 'knight':
      // Knight moves in L-shape
      const knightMoves = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1]
      ];
      for (const [rowOffset, colOffset] of knightMoves) {
        const newRow = pos.row + rowOffset;
        const newCol = pos.col + colOffset;
        if (newRow >= 0 && newRow < 4 && newCol >= 0 && newCol < 4) {
          const newPos: Position = { row: newRow, col: newCol };
          const target = getPieceAt(board, newPos);
          if (!target || target.color !== color) {
            moves.push(newPos);
          }
        }
      }
      break;
  }

  return moves;
}

// Check if a move is valid
export function isValidMove(
  board: (Piece | null)[][],
  move: Move
): boolean {
  if (!isValidPosition(move.to)) return false;

  // If placing from hand
  if (move.from === null) {
    return getPieceAt(board, move.to) === null;
  }

  // If moving existing piece
  const piece = getPieceAt(board, move.from);
  if (!piece || piece.type !== move.pieceType || piece.color !== move.color) {
    return false;
  }

  const validMoves = getValidMoves(board, move.from, move.pieceType, move.color);
  return validMoves.some(p => p.row === move.to.row && p.col === move.to.col);
}

// Execute a move and return new game state
export function executeMove(state: GameState, move: Move): GameState {
  const newState: GameState = {
    ...state,
    board: state.board.map(row => [...row]),
    lastMove: move,
  };

  // Handle capture
  const targetPiece = getPieceAt(newState.board, move.to);
  if (targetPiece) {
    // Return captured piece to hand
    if (targetPiece.color === 'white') {
      newState.playerPieces = [...newState.playerPieces, targetPiece.type];
    } else {
      newState.computerPieces = [...newState.computerPieces, targetPiece.type];
    }
  }

  // Place or move piece
  if (move.from === null) {
    // Placing from hand
    const piece: Piece = {
      type: move.pieceType,
      color: move.color,
      position: move.to,
    };
    setPieceAt(newState.board, move.to, piece);
    
    // Remove from hand
    if (move.color === 'white') {
      newState.playerPieces = newState.playerPieces.filter(p => p !== move.pieceType);
      newState.playerPlaced++;
    } else {
      newState.computerPieces = newState.computerPieces.filter(p => p !== move.pieceType);
    }
  } else {
    // Moving existing piece
    const piece = getPieceAt(newState.board, move.from);
    if (piece) {
      piece.position = move.to;
      setPieceAt(newState.board, move.from, null);
      setPieceAt(newState.board, move.to, piece);
    }
  }

  // Switch turn
  newState.turn = newState.turn === 'white' ? 'black' : 'white';

  // Check win condition
  const winner = checkWin(newState.board);
  if (winner) {
    newState.winner = winner;
    newState.status = winner === 'white' ? 'won' : 'lost';
  } else {
    // Determine next phase based on how many pieces are on the board
    const whiteOnBoard = countPiecesOnBoard(newState.board, 'white');
    const whiteInHand = newState.playerPieces.length;

    if (newState.turn === 'white' && whiteOnBoard < 4 && whiteInHand > 0) {
      // Player must place until they have 4 pieces on the board
      newState.status = 'placing';
    } else {
      // Otherwise the game is in normal play mode
      newState.status = 'playing';
    }
  }

  return newState;
}

// Check for 4-in-a-row win condition
export function checkWin(board: (Piece | null)[][]): Color | null {
  // Check rows
  for (let row = 0; row < 4; row++) {
    const line = board[row];
    const winner = checkLine(line);
    if (winner) return winner;
  }

  // Check columns
  for (let col = 0; col < 4; col++) {
    const line = [board[0][col], board[1][col], board[2][col], board[3][col]];
    const winner = checkLine(line);
    if (winner) return winner;
  }

  // Check main diagonal
  const mainDiag = [board[0][0], board[1][1], board[2][2], board[3][3]];
  const winner1 = checkLine(mainDiag);
  if (winner1) return winner1;

  // Check anti-diagonal
  const antiDiag = [board[0][3], board[1][2], board[2][1], board[3][0]];
  const winner2 = checkLine(antiDiag);
  if (winner2) return winner2;

  return null;
}

function checkLine(line: (Piece | null)[]): Color | null {
  if (line.length !== 4) return null;
  
  const first = line[0];
  if (!first) return null;

  for (let i = 1; i < 4; i++) {
    if (!line[i] || line[i]!.color !== first.color) {
      return null;
    }
  }

  return first.color;
}

// Get all possible moves for a player
export function getAllPossibleMoves(state: GameState, color: Color): Move[] {
  const moves: Move[] = [];

  const piecesOnBoard = countPiecesOnBoard(state.board, color);
  const piecesInHand =
    color === 'white' ? state.playerPieces : state.computerPieces;

  // Rule:
  // - If you have fewer than 4 pieces on the board and pieces in hand,
  //   you MUST place (no moves allowed).
  // - Once you have 4 pieces on the board, you can only move (no more placing),
  //   even if you have extra pieces in hand from captures.

  if (piecesOnBoard < 4 && piecesInHand.length > 0) {
    // Only placements are allowed in this state
    for (const pieceType of piecesInHand) {
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const pos: Position = { row, col };
          if (!getPieceAt(state.board, pos)) {
            moves.push({
              from: null,
              to: pos,
              pieceType,
              color,
            });
          }
        }
      }
    }
    return moves;
  }

  // Otherwise, only moves of existing pieces are allowed
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const piece = getPieceAt(state.board, { row, col });
      if (piece && piece.color === color) {
        const validMoves = getValidMoves(state.board, { row, col }, piece.type, color);
        for (const to of validMoves) {
          moves.push({
            from: { row, col },
            to,
            pieceType: piece.type,
            color,
          });
        }
      }
    }
  }

  return moves;
}
