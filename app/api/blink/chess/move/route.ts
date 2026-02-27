import {
  ActionGetResponse,
  ActionPostResponse,
  createActionHeaders,
  createPostResponse,
  ActionPostRequest,
  MEMO_PROGRAM_ID,
} from '@solana/actions';
import { Connection, PublicKey, Transaction, TransactionInstruction, clusterApiUrl } from '@solana/web3.js';
import { getGame, updateGame } from '@/lib/game/state';
import { executeMove, isValidMove, getAllPossibleMoves } from '@/lib/game/board';
import { getBoardImageUrl } from '@/lib/image/generateBoard';
import { getBestMove } from '@/lib/game/ai';
import { Move } from '@/lib/game/types';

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
    const aiMove = url.searchParams.get('ai') === 'true';
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();

    if (!gameId) {
      const payload: ActionGetResponse = {
        title: 'Error',
        icon: iconUrl,
        description: 'Missing game ID',
        label: 'Move',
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
        label: 'Move',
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

    // Handle AI move
    if (aiMove && game.turn === 'black' && game.status === 'playing') {
      const aiMoveResult = getBestMove(game, 2); // Depth 2 for faster response
      if (aiMoveResult) {
        const newState = executeMove(game, aiMoveResult);
        updateGame(gameId, newState);
        
        const boardImageUrl = getBoardImageUrl(req.url, gameId);
        console.log('[Chess] Move (AI) - Board image URL:', boardImageUrl);
        
        const payload: ActionGetResponse = {
          title: 'Computer Moved',
          icon: boardImageUrl,
          description: `Computer made a move. ${newState.status === 'lost' ? 'You lost!' : 'Your turn!'}`,
          label: 'Game Status',
          links: {
            actions:
              newState.status === 'won' || newState.status === 'lost'
                ? [
                    {
                      label: 'View Result',
                      href: `/api/blink/chess/result?gameId=${gameId}`,
                      type: 'post',
                    },
                  ]
                : [
                    {
                      label: 'Make Your Move',
                      href: `/api/blink/chess/move?gameId=${gameId}`,
                      type: 'transaction',
                    },
                  ],
          },
        };
        return Response.json(payload, { headers });
      }
    }

    // Get board image URL
    const boardImageUrl = getBoardImageUrl(req.url, gameId);
    console.log('[Chess] Move - Board image URL:', boardImageUrl);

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
              href: `/api/blink/chess/result?gameId=${gameId}`,
              type: 'post',
            },
          ],
        },
      };
      return Response.json(payload, { headers });
    }

    if (game.turn !== 'white') {
      const payload: ActionGetResponse = {
        title: 'Waiting for Computer',
        icon: boardImageUrl,
        description: 'Computer is thinking...',
        label: 'Computer Turn',
        links: {
          actions: [
            {
              label: 'Check Computer Move',
              href: `/api/blink/chess/move?gameId=${gameId}&ai=true`,
              type: 'post',
            },
          ],
        },
      };
      return Response.json(payload, { headers });
    }

    // Get possible moves (respecting "must place until 4 on board" rule)
    const possibleMoves = getAllPossibleMoves(game, 'white');
    if (possibleMoves.length === 0) {
      const payload: ActionGetResponse = {
        title: 'No Moves Available',
        icon: boardImageUrl,
        description: 'You have no valid moves. Game may be a draw.',
        label: 'Game Status',
        links: {
          actions: [
            {
              label: 'View Result',
              href: `/api/blink/chess/result?gameId=${gameId}`,
              type: 'post',
            },
          ],
        },
      };
      return Response.json(payload, { headers });
    }

    // Show move options – only allow moves here. Placements are handled by place route.
    const payload: ActionGetResponse = {
      title: 'Your Turn - Make a Move',
      icon: boardImageUrl,
      description: 'Select which piece to move and where to move it.',
      label: 'Your Turn',
      links: {
        actions: [
          {
            label: 'Move Piece',
            href: `/api/blink/chess/move?gameId=${gameId}&piece={piece}&toRow={toRow}&toCol={toCol}`,
            type: 'transaction',
            parameters: [
              {
                name: 'piece',
                label: 'Select Piece',
                type: 'select',
                required: true,
                // We keep the options static; validation will fail if that piece is not on the board.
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
  } catch (error: any) {
    console.error('[Chess] GET Move Error:', error);
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();
    const payload: ActionGetResponse = {
      title: 'Error',
      icon: iconUrl,
      description: error.message || 'Internal server error',
      label: 'Move',
      links: { actions: [] },
    };
    return Response.json(payload, { headers });
  }
};

export const POST = async (req: Request) => {
  try {
    const url = new URL(req.url);
    const gameId = url.searchParams.get('gameId');
    const pieceParam = url.searchParams.get('piece');
    const toRow = url.searchParams.get('toRow');
    const toCol = url.searchParams.get('toCol');
    const aiMove = url.searchParams.get('ai') === 'true';

    // Handle AI move
    if (aiMove) {
      return GET(req); // Redirect to GET which handles AI move
    }

    if (!gameId || !pieceParam || toRow === null || toCol === null) {
      return new Response(JSON.stringify({ message: 'Missing required parameters' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const body: ActionPostRequest = await req.json();
    let account: PublicKey;
    try {
      account = new PublicKey(body.account);
    } catch (err) {
      return new Response(JSON.stringify({ message: 'Invalid "account" provided' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    if (account.toString() !== gameId) {
      return new Response(JSON.stringify({ message: 'Game ID does not match account' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const game = getGame(gameId);
    if (!game) {
      return new Response(JSON.stringify({ message: 'Game not found' }), {
        status: 404,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const toRowNum = parseInt(toRow);
    const toColNum = parseInt(toCol);

    if (
      isNaN(toRowNum) || isNaN(toColNum) ||
      toRowNum < 0 || toRowNum > 3 || toColNum < 0 || toColNum > 3
    ) {
      return new Response(JSON.stringify({ message: 'Invalid position' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const pieceType = pieceParam as any;
    if (!['pawn', 'rook', 'bishop', 'knight'].includes(pieceType)) {
      return new Response(JSON.stringify({ message: 'Invalid piece type' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    // Find the piece on the board – we only ever have 0 or 1 of each type.
    let fromRowNum = -1;
    let fromColNum = -1;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const cell = game.board[row][col];
        if (cell && cell.color === 'white' && cell.type === pieceType) {
          fromRowNum = row;
          fromColNum = col;
          break;
        }
      }
      if (fromRowNum !== -1) break;
    }

    if (fromRowNum === -1) {
      return new Response(JSON.stringify({ message: 'Selected piece is not on the board' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const move: Move = {
      from: { row: fromRowNum, col: fromColNum },
      to: { row: toRowNum, col: toColNum },
      pieceType,
      color: 'white',
    };

    if (!isValidMove(game.board, move)) {
      return new Response(JSON.stringify({ message: 'Invalid move' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const newState = executeMove(game, move);
    updateGame(gameId, newState);

    // Create transaction
    const connection = new Connection(clusterApiUrl('mainnet-beta'));
    const transaction = new Transaction();
    transaction.add(
      new TransactionInstruction({
        programId: new PublicKey(MEMO_PROGRAM_ID),
        data: Buffer.from(
          `Moved ${pieceType} from (${fromRowNum},${fromColNum}) to (${toRowNum},${toColNum})`,
          'utf8'
        ),
        keys: [],
      })
    );

    transaction.feePayer = account;
    const { blockhash } = await connection.getLatestBlockhash('confirmed');
    transaction.recentBlockhash = blockhash;

    let nextAction: any;
    let finalState = newState;
    let message = '';

    if (newState.status === 'won' || newState.status === 'lost') {
      message = newState.status === 'won' ? 'You won! 4 in a row!' : 'You lost!';
      nextAction = {
        type: 'post',
        href: `/api/blink/chess/result?gameId=${gameId}`,
      };
    } else if (newState.turn === 'black' && newState.status === 'playing') {
      // AI's turn - execute immediately
      console.log('[Chess] Move POST - Executing AI move immediately');
      const aiMove = getBestMove(newState, 2);
      if (aiMove) {
        const aiState = executeMove(newState, aiMove);
        updateGame(gameId, aiState);
        finalState = aiState;
        console.log('[Chess] Move POST - AI move executed');
        
        const updatedBoardImageUrl = getBoardImageUrl(req.url, gameId);
        
        if (aiState.status === 'won' || aiState.status === 'lost') {
          message = `Computer moved. ${aiState.status === 'lost' ? 'You won!' : 'You lost!'}`;
          nextAction = {
            type: 'post',
            href: `/api/blink/chess/result?gameId=${gameId}`,
          };
        } else {
          message = 'Computer made its move. Your turn!';
          // Show both options if player has 3 pieces, or just move if all 4 placed
          if (aiState.playerPlaced === 3 && aiState.playerPieces.length > 0) {
            // Player has 3 pieces - can place 4th OR move
            nextAction = {
              type: 'inline',
              action: {
                type: 'action',
                title: 'Computer Moved - Your Turn',
                icon: updatedBoardImageUrl,
                description: 'Computer made its move. You can place your 4th piece or move an existing piece.',
                label: 'Chess 4x4',
                links: {
                  actions: [
                    {
                      label: 'Place 4th Piece',
                      href: `/api/blink/chess/place?gameId=${gameId}`,
                      type: 'get',
                    },
                    {
                      label: 'Move Piece',
                      href: `/api/blink/chess/move?gameId=${gameId}&piece={piece}&toRow={toRow}&toCol={toCol}`,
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
              },
            };
          } else {
            // All pieces placed or no pieces in hand - just move
            nextAction = {
              type: 'inline',
              action: {
                type: 'action',
                title: 'Computer Moved',
                icon: updatedBoardImageUrl,
                description: 'Computer made its move. Your turn!',
                label: 'Chess 4x4',
                links: {
                  actions: [
                    {
                      label: 'Make Your Move',
                      href: `/api/blink/chess/move?gameId=${gameId}&piece={piece}&toRow={toRow}&toCol={toCol}`,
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
              },
            };
          }
        }
      } else {
        message = 'Move made. Your turn!';
        nextAction = {
          type: 'post',
          href: `/api/blink/chess/move?gameId=${gameId}`,
        };
      }
    } else {
      message = 'Move made. Your turn!';
      nextAction = {
        type: 'post',
        href: `/api/blink/chess/move?gameId=${gameId}`,
      };
    }

    const payload: ActionPostResponse = await createPostResponse({
      fields: {
        type: 'transaction',
        transaction,
        message,
        links: {
          next: nextAction,
        },
      },
    });

    return Response.json(payload, { headers });
  } catch (error: any) {
    console.error('[Chess] POST Move Error:', error);
    return new Response(JSON.stringify({ message: error.message || 'Internal server error' }), {
      status: 500,
      headers,
    });
  }
};

export const OPTIONS = GET;
