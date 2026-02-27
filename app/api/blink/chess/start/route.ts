import {
  ActionGetResponse,
  ActionPostResponse,
  createActionHeaders,
  createPostResponse,
  ActionPostRequest,
  MEMO_PROGRAM_ID,
} from '@solana/actions';
import { Connection, PublicKey, Transaction, TransactionInstruction, clusterApiUrl } from '@solana/web3.js';
import { createGame, getGame } from '@/lib/game/state';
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
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();

    const payload: ActionGetResponse = {
      title: 'Chess 4x4 - Start Game',
      icon: iconUrl,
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
  } catch (error: any) {
    console.error('[Chess] GET Start Error:', error);
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();
    const payload: ActionGetResponse = {
      title: 'Error',
      icon: iconUrl,
      description: error.message || 'Internal server error',
      label: 'Start Game',
      links: { actions: [] },
    };
    return Response.json(payload, { headers });
  }
};

export const POST = async (req: Request) => {
  try {
    const body: ActionPostRequest = await req.json();
    
    let account: PublicKey;
    try {
      account = new PublicKey(body.account);
    } catch (err) {
      return new Response('Invalid "account" provided', {
        status: 400,
        headers,
      });
    }

    // Create new game
    const gameId = account.toString();
    const game = createGame(gameId);
    console.log('[Chess] Start POST - Game created for gameId:', gameId);
    console.log('[Chess] Start POST - Game state:', {
      playerPlaced: game.playerPlaced,
      playerPieces: game.playerPieces,
      status: game.status,
    });
    
    // Verify game was stored
    const verifyGame = getGame(gameId);
    if (!verifyGame) {
      console.error('[Chess] Start POST - ERROR: Game was not stored!');
    } else {
      console.log('[Chess] Start POST - Game verified in storage');
    }
    
    // Get board image URL
    const boardImageUrl = getBoardImageUrl(req.url, gameId);
    console.log('[Chess] Start POST - Board image URL:', boardImageUrl);

    // Create a simple transaction for message signing
    const connection = new Connection(clusterApiUrl('mainnet-beta'));
    const transaction = new Transaction();
    
    // Add memo instruction with random message
    const randomMessage = `Start Chess Game: ${Date.now()}`;
    transaction.add(
      new TransactionInstruction({
        programId: new PublicKey(MEMO_PROGRAM_ID),
        data: Buffer.from(randomMessage, 'utf8'),
        keys: [],
      })
    );

    transaction.feePayer = account;
    const { blockhash } = await connection.getLatestBlockhash('confirmed');
    transaction.recentBlockhash = blockhash;

    // After transaction is signed, show the place form with inline action
    const payload: ActionPostResponse = await createPostResponse({
      fields: {
        type: 'transaction',
        transaction,
        message: 'Game started! Place your first 3 pieces.',
        links: {
          next: {
            type: 'inline',
            action: {
              type: 'action',
              title: 'Place Your First Piece',
              icon: boardImageUrl,
              description: 'Select a piece and position to place on the board. You need to place 3 pieces.',
              label: 'Chess 4x4',
              links: {
                actions: [
                  {
                    label: 'Place Piece',
                    href: `/api/blink/chess/place?gameId=${account.toString()}&piece={piece}&row={row}&col={col}`,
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
                        name: 'row',
                        label: 'Select Row',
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
                        name: 'col',
                        label: 'Select Column',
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
            },
          },
        },
      },
    });

    console.log('[Chess] Start POST - Game created, showing inline form');
    console.log('[Chess] Start POST - Board image URL:', boardImageUrl);

    return Response.json(payload, { headers });
  } catch (error: any) {
    console.error('[Chess] POST Start Error:', error);
    return new Response(JSON.stringify({ message: error.message || 'Internal server error' }), {
      status: 500,
      headers,
    });
  }
};

export const OPTIONS = GET;
