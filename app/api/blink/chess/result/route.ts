import {
  ActionGetResponse,
  createActionHeaders,
  ActionPostRequest,
} from '@solana/actions';
import { PublicKey } from '@solana/web3.js';
import { getGame, deleteGame } from '@/lib/game/state';
import { getBoardImageUrl } from '@/lib/image/generateBoard';

const headers = createActionHeaders({
  chainId: 'mainnet',
  actionVersion: '2.2.1',
});

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export const GET = async (req: Request) => {
  try {
    const url = new URL(req.url);
    const gameId = url.searchParams.get('gameId');
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();

    if (!gameId) {
      const payload: ActionGetResponse = {
        title: 'Error',
        icon: iconUrl,
        description: 'Missing game ID',
        label: 'Result',
        links: { actions: [] },
      };
      return Response.json(payload, { headers });
    }

    const game = getGame(gameId);
    if (!game) {
      const payload: ActionGetResponse = {
        title: 'Game Not Found',
        icon: iconUrl,
        description: 'Game not found. Please start a new game.',
        label: 'Result',
        links: {
          actions: [
            {
              label: 'Start New Game',
              href: `/api/blink/chess/start`,
              type: 'transaction',
            },
          ],
        },
      };
      return Response.json(payload, { headers });
    }

    // Get board image URL
    const boardImageUrl = getBoardImageUrl(req.url, gameId);
    console.log('[Chess] Result - Board image URL:', boardImageUrl);

    const isWin = game.status === 'won';
    const isLoss = game.status === 'lost';
    const isDraw = game.status === 'draw' || (!isWin && !isLoss && game.winner === null);

    let title = 'Game Over';
    let description = '';

    if (isWin) {
      title = '🎉 You Won!';
      description = 'Congratulations! You got 4 pieces in a row! Well played!';
    } else if (isLoss) {
      title = '😔 You Lost';
      description = 'The computer got 4 pieces in a row. Better luck next time!';
    } else {
      title = '🤝 Draw';
      description = 'The game ended in a draw. Good game!';
    }

    const payload: ActionGetResponse = {
      title,
      icon: boardImageUrl,
      description,
      label: 'Game Result',
      links: {
        actions: [
          {
            label: 'Play Again',
            href: `/api/blink/chess/start`,
            type: 'transaction',
          },
        ],
      },
    };

    return Response.json(payload, { headers });
  } catch (error: any) {
    console.error('[Chess] GET Result Error:', error);
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();
    const payload: ActionGetResponse = {
      title: 'Error',
      icon: iconUrl,
      description: error.message || 'Internal server error',
      label: 'Result',
      links: { actions: [] },
    };
    return Response.json(payload, { headers });
  }
};

export const POST = async (req: Request) => {
  // POST just redirects to GET
  return GET(req);
};

export const OPTIONS = GET;
