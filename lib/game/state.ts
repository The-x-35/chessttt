import { GameState, createInitialGameState } from './types';

// In-memory game state storage - use global to persist across module reloads
declare global {
  var __chessGames: Map<string, GameState> | undefined;
  var __chessGameTimestamps: Map<string, number> | undefined;
}

// Initialize globals if they don't exist
if (!globalThis.__chessGames) {
  globalThis.__chessGames = new Map<string, GameState>();
}
if (!globalThis.__chessGameTimestamps) {
  globalThis.__chessGameTimestamps = new Map<string, number>();
}

// Always use global directly to ensure persistence across module reloads
function getGames(): Map<string, GameState> {
  return globalThis.__chessGames!;
}

function getGameTimestamps(): Map<string, number> {
  return globalThis.__chessGameTimestamps!;
}

// Cleanup games older than 1 hour
const GAME_TIMEOUT = 60 * 60 * 1000; // 1 hour

export function createGame(userAddress: string): GameState {
  const games = getGames();
  const gameTimestamps = getGameTimestamps();
  const game = createInitialGameState();
  games.set(userAddress, game);
  gameTimestamps.set(userAddress, Date.now());
  console.log('[Game State] Created game for:', userAddress);
  console.log('[Game State] Total games in memory:', games.size);
  console.log('[Game State] Global games size:', globalThis.__chessGames?.size);
  return game;
}

export function getGame(userAddress: string): GameState | null {
  const games = getGames();
  const gameTimestamps = getGameTimestamps();
  console.log('[Game State] Getting game for:', userAddress);
  console.log('[Game State] Total games in memory:', games.size);
  console.log('[Game State] Global games size:', globalThis.__chessGames?.size);
  console.log('[Game State] Game keys:', Array.from(games.keys()));
  
  const timestamp = gameTimestamps.get(userAddress);
  if (timestamp && Date.now() - timestamp > GAME_TIMEOUT) {
    // Game expired, remove it
    console.log('[Game State] Game expired for:', userAddress);
    games.delete(userAddress);
    gameTimestamps.delete(userAddress);
    return null;
  }
  const game = games.get(userAddress) || null;
  console.log('[Game State] Game found:', !!game);
  return game;
}

export function updateGame(userAddress: string, game: GameState): void {
  const games = getGames();
  const gameTimestamps = getGameTimestamps();
  games.set(userAddress, game);
  gameTimestamps.set(userAddress, Date.now());
}

export function deleteGame(userAddress: string): void {
  const games = getGames();
  const gameTimestamps = getGameTimestamps();
  games.delete(userAddress);
  gameTimestamps.delete(userAddress);
}

export function hasGame(userAddress: string): boolean {
  const games = getGames();
  return games.has(userAddress);
}

// Cleanup old games periodically
export function cleanupOldGames(): void {
  const games = getGames();
  const gameTimestamps = getGameTimestamps();
  const now = Date.now();
  for (const [address, timestamp] of gameTimestamps.entries()) {
    if (now - timestamp > GAME_TIMEOUT) {
      games.delete(address);
      gameTimestamps.delete(address);
    }
  }
}

// Run cleanup every 10 minutes
if (typeof setInterval !== 'undefined') {
  setInterval(cleanupOldGames, 10 * 60 * 1000);
}
