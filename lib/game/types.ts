export type PieceType = 'pawn' | 'rook' | 'bishop' | 'knight';
export type Color = 'white' | 'black';
export type GameStatus = 'placing' | 'playing' | 'won' | 'lost' | 'draw';

export interface Position {
  row: number; // 0-3
  col: number; // 0-3
}

export interface Piece {
  type: PieceType;
  color: Color;
  position: Position | null; // null if in hand
}

export interface Move {
  from: Position | null; // null if placing from hand
  to: Position;
  pieceType: PieceType;
  color: Color;
}

export interface GameState {
  board: (Piece | null)[][]; // 4x4 grid
  playerPieces: PieceType[]; // Pieces in player's hand
  computerPieces: PieceType[]; // Pieces in computer's hand
  playerPlaced: number; // Number of pieces player has placed (0-4)
  turn: Color; // 'white' for player, 'black' for computer
  status: GameStatus;
  lastMove: Move | null;
  winner: Color | null;
}

export function createEmptyBoard(): (Piece | null)[][] {
  return Array(4).fill(null).map(() => Array(4).fill(null));
}

export function createInitialGameState(): GameState {
  return {
    board: createEmptyBoard(),
    playerPieces: ['pawn', 'rook', 'bishop', 'knight'],
    computerPieces: ['pawn', 'rook', 'bishop', 'knight'],
    playerPlaced: 0,
    turn: 'white',
    status: 'placing',
    lastMove: null,
    winner: null,
  };
}
