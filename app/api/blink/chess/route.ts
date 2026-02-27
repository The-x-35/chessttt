import {
  ActionGetResponse,
  createActionHeaders,
} from '@solana/actions';
import { getGame } from '@/lib/game/state';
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
    const account = url.searchParams.get('account');
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();

    // If no account, show start screen with an empty board image
    if (!account) {
      const emptyBoardUrl = new URL(
        '/api/blink/chess/board',
        new URL(req.url).origin
      ).toString();
      const payload: ActionGetResponse = {
        title: 'Chess 4x4 Game',
        icon: emptyBoardUrl,
        description: 'Play a 4x4 chess game against the computer! Place 3 pieces, then make moves. First to get 4 in a row wins!',
        label: 'Start Game',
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

    // Check for existing game
    const game = getGame(account);
    if (!game) {
      const payload: ActionGetResponse = {
        title: 'No Active Game',
        icon: iconUrl,
        description: 'You don\'t have an active game. Start a new one!',
        label: 'Start Game',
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
    const boardImageUrl = getBoardImageUrl(req.url, account);
    console.log('[Chess] Main route - Board image URL:', boardImageUrl);

    // Route based on game state
    if (game.status === 'won' || game.status === 'lost') {
      const payload: ActionGetResponse = {
        title: game.status === 'won' ? 'You Won!' : 'You Lost!',
        icon: boardImageUrl,
        description: game.status === 'won' 
          ? 'Congratulations! You got 4 in a row!'
          : 'The computer got 4 in a row. Better luck next time!',
        label: 'Game Over',
        links: {
          actions: [
            {
              label: 'View Result',
              href: `/api/blink/chess/result?gameId=${account}`,
              type: 'post',
            },
            {
              label: 'Play Again',
              href: `/api/blink/chess/start`,
              type: 'transaction',
            },
          ],
        },
      };
      return Response.json(payload, { headers });
    }

    // Count how many of the player's pieces are on the board
    let whiteOnBoard = 0;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const cell: any = (game.board as any)[row]?.[col];
        if (cell && cell.color === 'white') {
          whiteOnBoard++;
        }
      }
    }

    const playerHasInHand = game.playerPieces.length > 0;

    if (game.turn === 'white') {
      // If the player has fewer than 4 pieces on the board and pieces in hand,
      // they must place – do NOT show move UI yet.
      if (whiteOnBoard < 4 && playerHasInHand) {
        const payload: ActionGetResponse = {
          title: `Place Pieces (${whiteOnBoard}/4 on board)`,
          icon: boardImageUrl,
          description: 'Place your pieces until you have 4 on the board.',
          label: 'Place Piece',
          links: {
            actions: [
              {
                label: 'Place Piece',
                href: `/api/blink/chess/place?gameId=${account}`,
                type: 'get',
              },
            ],
          },
        };
        return Response.json(payload, { headers });
      }

      // Once 4 pieces are on the board, only show move UI.
      const payload: ActionGetResponse = {
        title: 'Your Turn',
        icon: boardImageUrl,
        description: 'Choose a piece to move and where to move it.',
        label: 'Your Turn',
        links: {
          actions: [
            {
              label: 'Make Move',
              href: `/api/blink/chess/move?gameId=${account}&piece={piece}&toRow={toRow}&toCol={toCol}`,
              type: 'transaction',
              parameters: [
                {
                  name: 'piece',
                  label: 'Select Piece',
                  type: 'select',
                  required: true,
                  options: [
                    { label: 'Pawn', value: 'pawn' },
                    { label: 'Rook', value: 'rook' },
                    { label: 'Bishop', value: 'bishop' },
                    { label: 'Knight', value: 'knight' },
                  ],
                },
                {
                  name: 'toRow',
                  label: 'To Row',
                  type: 'select',
                  required: true,
                  options: [
                    { label: 'Row 0 (Top)', value: '0' },
                    { label: 'Row 1', value: '1' },
                    { label: 'Row 2', value: '2' },
                    { label: 'Row 3 (Bottom)', value: '3' },
                  ],
                },
                {
                  name: 'toCol',
                  label: 'To Column',
                  type: 'select',
                  required: true,
                  options: [
                    { label: 'Column 0 (Left)', value: '0' },
                    { label: 'Column 1', value: '1' },
                    { label: 'Column 2', value: '2' },
                    { label: 'Column 3 (Right)', value: '3' },
                  ],
                },
              ],
            },
          ],
        },
      };
      return Response.json(payload, { headers });
    }

    // Computer's turn
    const payload: ActionGetResponse = {
      title: 'Computer\'s Turn',
      icon: boardImageUrl,
      description: 'Waiting for computer to make a move...',
      label: 'Computer Turn',
      links: {
        actions: [
          {
            label: 'Check Computer Move',
            href: `/api/blink/chess/move?gameId=${account}&ai=true`,
            type: 'post',
          },
        ],
      },
    };
    return Response.json(payload, { headers });
  } catch (error: any) {
    console.error('[Chess] GET Error:', error);
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();
    const payload: ActionGetResponse = {
      title: 'Error',
      icon: iconUrl,
      description: error.message || 'Internal server error',
      label: 'Chess Game',
      links: { actions: [] },
    };
    return Response.json(payload, { headers });
  }
};

export const OPTIONS = GET;
