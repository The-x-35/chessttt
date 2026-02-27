import { NextRequest, NextResponse } from 'next/server';
import { createActionHeaders } from '@solana/actions';
import { getGame } from '@/lib/game/state';
import { generateBoardImage } from '@/lib/image/generateBoard';

const headers = createActionHeaders({
  chainId: 'mainnet',
  actionVersion: '2.2.1',
});

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// Generate empty board SVG (same structure as generateBoardImage but without pieces)
function generateEmptyBoardSVG(): string {
  const CELL_SIZE = 100;
  const BOARD_SIZE = CELL_SIZE * 4;
  const BORDER = 20;
  const LIGHT_COLOR = '#f0d9b5';
  const DARK_COLOR = '#b58863';
  
  const width = BOARD_SIZE + BORDER * 2;
  const height = BOARD_SIZE + BORDER * 2;
  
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
    }
  }
  
  svg += '</svg>';
  return svg;
}

export const GET = async (req: NextRequest) => {
  try {
    const url = new URL(req.url);
    const gameId = url.searchParams.get('gameId');

    console.log('[Chess] Board GET - gameId:', gameId);

    if (!gameId) {
      console.log('[Chess] Board GET - Missing gameId, returning empty board');
      const emptySvg = generateEmptyBoardSVG();
      return new NextResponse(emptySvg, {
        headers: {
          ...headers,
          'Content-Type': 'image/svg+xml',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      });
    }

    const game = getGame(gameId);
    if (!game) {
      console.log('[Chess] Board GET - Game not found for gameId:', gameId, '- returning empty board');
      // Return empty board SVG (just the grid, no pieces) instead of error message
      const emptySvg = generateEmptyBoardSVG();
      return new NextResponse(emptySvg, {
        headers: {
          ...headers,
          'Content-Type': 'image/svg+xml',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      });
    }

    console.log('[Chess] Board GET - Game found, generating image');
    console.log('[Chess] Board GET - Current game state:', {
      turn: game.turn,
      status: game.status,
      playerPlaced: game.playerPlaced,
      playerPieces: game.playerPieces,
      computerPieces: game.computerPieces,
      board: JSON.stringify(game.board.map(row => 
        row.map(cell => cell ? `${cell.color}-${cell.type}` : null)
      )),
    });

    // Get origin for piece image URLs
    const origin = url.origin.replace('https://localhost', 'http://localhost');

    // Generate board image as SVG buffer
    const svgBuffer = await generateBoardImage(game, origin);
    const svg = svgBuffer.toString('utf-8');
    
    console.log('[Chess] Board GET - Generated SVG length:', svg.length);

    // Return as SVG with proper headers
    return new NextResponse(svg, {
      headers: {
        ...headers,
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error: any) {
    console.error('[Chess] Board image error:', error);
    // Return empty board on error too
    const emptySvg = generateEmptyBoardSVG();
    return new NextResponse(emptySvg, {
      headers: {
        ...headers,
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  }
};

export const OPTIONS = GET;
