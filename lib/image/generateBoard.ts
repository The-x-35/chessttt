import { GameState, Piece } from '../game/types';
import fs from 'fs';
import path from 'path';

const CELL_SIZE = 100;
const BOARD_SIZE = CELL_SIZE * 4;
const BORDER = 20;

const LIGHT_COLOR = '#f0d9b5';
const DARK_COLOR = '#b58863';

// Cache for piece SVGs
const pieceSvgCache = new Map<string, string>();

function getPieceSvg(pieceType: string, color: string): string {
  const cacheKey = `${pieceType}-${color}`;
  if (pieceSvgCache.has(cacheKey)) {
    console.log(`[Board Image] Using cached SVG for ${cacheKey}`);
    return pieceSvgCache.get(cacheKey)!;
  }

  try {
    const piecePath = path.join(process.cwd(), 'public', 'pieces', `${pieceType}-${color}.svg`);
    console.log(`[Board Image] Loading piece SVG from: ${piecePath}`);
    const svgContent = fs.readFileSync(piecePath, 'utf-8');
    console.log(`[Board Image] Loaded SVG content (${svgContent.length} chars) for ${cacheKey}`);
    // Extract the inner content (remove outer <svg> tags)
    const innerContent = svgContent
      .replace(/<svg[^>]*>/, '')
      .replace(/<\/svg>/, '')
      .trim();
    pieceSvgCache.set(cacheKey, innerContent);
    console.log(`[Board Image] Extracted inner content (${innerContent.length} chars) for ${cacheKey}`);
    return innerContent;
  } catch (error) {
    console.error(`[Board Image] Error loading piece SVG ${cacheKey}:`, error);
    // Fallback to simple circle
    const fallback = `<circle cx="50" cy="50" r="30" fill="${color === 'white' ? 'white' : 'black'}" stroke="${color === 'white' ? 'black' : 'white'}" stroke-width="2"/>`;
    console.log(`[Board Image] Using fallback for ${cacheKey}`);
    return fallback;
  }
}

export async function generateBoardImage(state: GameState, origin: string = ''): Promise<Buffer> {
  const svg = generateBoardSVG(state, origin);
  return Buffer.from(svg, 'utf-8');
}

function generateBoardSVG(state: GameState, origin: string = ''): string {
  const width = BOARD_SIZE + BORDER * 2;
  const height = BOARD_SIZE + BORDER * 2;
  
  // Log board state for debugging
  console.log('[Board Image] Generating board image');
  const boardState = state.board.map(row => 
    row.map(cell => cell ? `${cell.color}-${cell.type}` : null)
  );
  console.log('[Board Image] Board state:', JSON.stringify(boardState));
  
  // Count pieces
  let whiteCount = 0;
  let blackCount = 0;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const piece = state.board[row][col];
      if (piece) {
        if (piece.color === 'white') whiteCount++;
        else blackCount++;
      }
    }
  }
  console.log(`[Board Image] Pieces on board: White=${whiteCount}, Black=${blackCount}`);
  
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
  
  // Background
  svg += `<rect width="${width}" height="${height}" fill="#ffffff"/>`;
  
  // Draw board squares
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = BORDER + col * CELL_SIZE;
      const y = BORDER + row * CELL_SIZE;
      
      const isLight = (row + col) % 2 === 0;
      const color = isLight ? LIGHT_COLOR : DARK_COLOR;
      svg += `<rect x="${x}" y="${y}" width="${CELL_SIZE}" height="${CELL_SIZE}" fill="${color}"/>`;
      
      // Draw piece if present
      const piece = state.board[row][col];
      if (piece) {
        console.log(`[Board Image] Drawing piece at [${row},${col}]: ${piece.color}-${piece.type}`);
        svg += drawPieceSVG(piece, x, y, origin);
      }
    }
  }
  
  // Highlight last move if available
  if (state.lastMove && state.lastMove.to) {
    const { row, col } = state.lastMove.to;
    const x = BORDER + col * CELL_SIZE;
    const y = BORDER + row * CELL_SIZE;
    svg += `<rect x="${x + 2}" y="${y + 2}" width="${CELL_SIZE - 4}" height="${CELL_SIZE - 4}" fill="none" stroke="#ff0000" stroke-width="4"/>`;
  }
  
  svg += '</svg>';
  return svg;
}

function drawPieceSVG(piece: Piece, x: number, y: number, origin: string): string {
  // Get the piece SVG content
  const pieceSvgContent = getPieceSvg(piece.type, piece.color);
  console.log(`[Board Image] Drawing ${piece.color} ${piece.type} at (${x}, ${y}), SVG content length: ${pieceSvgContent.length}`);
  
  // Embed the piece SVG content with proper transform
  return `<g transform="translate(${x + 5}, ${y + 5}) scale(${(CELL_SIZE - 10) / 100})">
    ${pieceSvgContent}
  </g>`;
}

export async function generateBoardImageBase64(state: GameState): Promise<string> {
  const svg = generateBoardSVG(state);
  const base64 = Buffer.from(svg).toString('base64');
  return `data:image/svg+xml;base64,${base64}`;
}

export function getBoardImageUrl(reqUrl: string, gameId: string): string {
  const url = new URL(reqUrl);
  // Force http for localhost, keep https for production
  const origin = url.origin.replace('https://localhost', 'http://localhost');
  // Add timestamp to prevent caching
  const timestamp = Date.now();
  return `${origin}/api/blink/chess/board?gameId=${gameId}&t=${timestamp}`;
}
