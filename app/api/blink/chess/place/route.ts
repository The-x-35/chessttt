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
import { executeMove, isValidMove } from '@/lib/game/board';
import { getBoardImageUrl } from '@/lib/image/generateBoard';
import { getBestMove } from '@/lib/game/ai';
import { Move, PieceType } from '@/lib/game/types';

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

    console.log('[Chess] Place GET - gameId:', gameId);

    if (!gameId) {
      console.log('[Chess] Place GET - Missing gameId');
      const payload: ActionGetResponse = {
        title: 'Error',
        icon: iconUrl,
        description: 'Missing game ID',
        label: 'Place Piece',
        links: { actions: [] },
      };
      return Response.json(payload, { headers });
    }

    const game = getGame(gameId);
    if (!game) {
      console.log('[Chess] Place GET - Game not found for gameId:', gameId);
      const payload: ActionGetResponse = {
        title: 'Game Not Found',
        icon: iconUrl,
        description: 'Game not found. Please start a new game.',
        label: 'Place Piece',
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

    console.log('[Chess] Place GET - Game found, playerPlaced:', game.playerPlaced);

    // Get board image URL
    const boardImageUrl = getBoardImageUrl(req.url, gameId);
    console.log('[Chess] Place - Board image URL:', boardImageUrl);

    // Count how many of the player's pieces are currently on the board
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

    // If player already has 4 pieces on board or nothing in hand, redirect them to move instead.
    if (whiteOnBoard >= 4 || !playerHasInHand) {
      const payload: ActionGetResponse = {
        title: 'All Pieces Placed',
        icon: boardImageUrl,
        description: 'You already have 4 pieces on the board. Make a move instead.',
        label: 'Your Turn',
        links: {
          actions: [
            {
              label: 'Make Move',
              href: `/api/blink/chess/move?gameId=${gameId}`,
              type: 'get',
            },
          ],
        },
      };
      return Response.json(payload, { headers });
    }

    // Player has fewer than 4 pieces on the board and pieces in hand – show placement form only.
    {
      const pieceOptions: { label: string; value: PieceType }[] = [];
      if (game.playerPieces.includes('pawn')) pieceOptions.push({ label: 'Pawn', value: 'pawn' });
      if (game.playerPieces.includes('rook')) pieceOptions.push({ label: 'Rook', value: 'rook' });
      if (game.playerPieces.includes('bishop')) pieceOptions.push({ label: 'Bishop', value: 'bishop' });
      if (game.playerPieces.includes('knight')) pieceOptions.push({ label: 'Knight', value: 'knight' });

      const payload: ActionGetResponse = {
        title: `Place Piece (${whiteOnBoard}/4 on board)`,
        icon: boardImageUrl,
        description: `Select a piece and position to place on the board until you have 4 pieces on the board.`,
        label: 'Place Piece',
        links: {
          actions: [
            {
              label: 'Place Piece',
              href: `/api/blink/chess/place?gameId=${gameId}&piece={piece}&row={row}&col={col}`,
              type: 'transaction',
              parameters: [
                {
                  name: 'piece',
                  label: 'Select Piece',
                  type: 'select',
                  required: true,
                  options: pieceOptions.map(p => ({ label: p.label, value: p.value })),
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
      };
      return Response.json(payload, { headers });
    }
  } catch (error: any) {
    console.error('[Chess] GET Place Error:', error);
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();
    const payload: ActionGetResponse = {
      title: 'Error',
      icon: iconUrl,
      description: error.message || 'Internal server error',
      label: 'Place Piece',
      links: { actions: [] },
    };
    return Response.json(payload, { headers });
  }
};

export const POST = async (req: Request) => {
  try {
    const url = new URL(req.url);
    const gameId = url.searchParams.get('gameId');
    const piece = url.searchParams.get('piece') as PieceType;
    const row = url.searchParams.get('row');
    const col = url.searchParams.get('col');

    console.log('[Chess] Place POST - gameId:', gameId, 'piece:', piece, 'row:', row, 'col:', col);

    if (!gameId || !piece || row === null || col === null) {
      console.log('[Chess] Place POST - Missing parameters');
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

    console.log('[Chess] Place POST - account:', account.toString(), 'gameId:', gameId);

    if (account.toString() !== gameId) {
      console.log('[Chess] Place POST - Game ID mismatch');
      return new Response(JSON.stringify({ message: 'Game ID does not match account' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const game = getGame(gameId);
    if (!game) {
      console.log('[Chess] Place POST - Game not found for gameId:', gameId);
      console.log('[Chess] Place POST - Available games:', Array.from(new Set([gameId])));
      // Return JSON error response
      return new Response(JSON.stringify({ 
        message: 'Game not found. Please start a new game.',
        error: 'GAME_NOT_FOUND'
      }), {
        status: 404,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    console.log('[Chess] Place POST - Game found, playerPlaced:', game.playerPlaced);

    const rowNum = parseInt(row);
    const colNum = parseInt(col);

    if (isNaN(rowNum) || isNaN(colNum) || rowNum < 0 || rowNum > 3 || colNum < 0 || colNum > 3) {
      return new Response('Invalid position', {
        status: 400,
        headers,
      });
    }

    if (!game.playerPieces.includes(piece)) {
      console.log('[Chess] Place POST - Piece not available:', piece, 'Available:', game.playerPieces);
      return new Response(JSON.stringify({ message: 'Piece not available' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const move: Move = {
      from: null,
      to: { row: rowNum, col: colNum },
      pieceType: piece,
      color: 'white',
    };

    if (!isValidMove(game.board, move)) {
      console.log('[Chess] Place POST - Invalid move');
      return new Response(JSON.stringify({ message: 'Invalid move - position already occupied or invalid' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const newState = executeMove(game, move);
    updateGame(gameId, newState);
    console.log('[Chess] Place POST - Piece placed, new state:', {
      playerPlaced: newState.playerPlaced,
      status: newState.status,
      turn: newState.turn,
    });
    console.log('[Chess] Place POST - Board after move:', JSON.stringify(newState.board.map(row => 
      row.map(cell => cell ? `${cell.color}-${cell.type}@[${cell.position.row},${cell.position.col}]` : null)
    )));

    // Verify game was saved
    const verifyGame = getGame(gameId);
    if (verifyGame) {
      console.log('[Chess] Place POST - Verified saved game, board:', JSON.stringify(verifyGame.board.map(row => 
        row.map(cell => cell ? `${cell.color}-${cell.type}` : null)
      )));
    } else {
      console.error('[Chess] Place POST - ERROR: Game not found after saving!');
    }

    // Get board image URL (with cache-busting timestamp)
    const boardImageUrl = getBoardImageUrl(req.url, gameId);

    // Create transaction
    const connection = new Connection(clusterApiUrl('mainnet-beta'));
    const transaction = new Transaction();
    transaction.add(
      new TransactionInstruction({
        programId: new PublicKey(MEMO_PROGRAM_ID),
        data: Buffer.from(`Placed ${piece} at (${rowNum},${colNum})`, 'utf8'),
        keys: [],
      })
    );

    transaction.feePayer = account;
    const { blockhash } = await connection.getLatestBlockhash('confirmed');
    transaction.recentBlockhash = blockhash;

    // Determine next action based on game state
    let nextAction: any;
    let finalState = newState; // Will be updated if AI moves
    let message = '';
    
    if (newState.status === 'won' || newState.status === 'lost') {
      // Game over - show result
      nextAction = {
        type: 'post',
        href: `/api/blink/chess/result?gameId=${gameId}`,
      };
    } else if (newState.turn === 'black' && newState.status === 'playing') {
      // AI's turn - execute immediately (even during placement phase)
      console.log('[Chess] Place POST - Executing AI move immediately');
      console.log('[Chess] Place POST - AI state before move:', {
        computerPieces: newState.computerPieces,
        playerPlaced: newState.playerPlaced,
        board: JSON.stringify(newState.board.map(row => 
          row.map(cell => cell ? `${cell.color}-${cell.type}` : null)
        )),
      });
      const aiMove = getBestMove(newState, 2); // Depth 2 for faster response
      console.log('[Chess] Place POST - AI move selected:', aiMove ? {
        from: aiMove.from,
        to: aiMove.to,
        pieceType: aiMove.pieceType,
        color: aiMove.color,
      } : 'null');
      if (aiMove) {
        const aiState = executeMove(newState, aiMove);
        updateGame(gameId, aiState);
        finalState = aiState; // Use AI state for response
        console.log('[Chess] Place POST - AI move executed');
        console.log('[Chess] Place POST - AI state after move:', {
          computerPieces: aiState.computerPieces,
          board: JSON.stringify(aiState.board.map(row => 
            row.map(cell => cell ? `${cell.color}-${cell.type}` : null)
          )),
        });
        
        // Get updated board image
        const updatedBoardImageUrl = getBoardImageUrl(req.url, gameId);
        
        if (aiState.status === 'won' || aiState.status === 'lost') {
          // Game over
          message = `Placed ${piece}. Computer moved and ${aiState.status === 'lost' ? 'you lost!' : 'you won!'}`;
          nextAction = {
            type: 'post',
            href: `/api/blink/chess/result?gameId=${gameId}`,
          };
        } else {
          message = `Placed ${piece}. Computer made its move. Your turn!`;
          // Player's turn again - show placement form if still placing
          if (aiState.playerPlaced < 3) {
            const remainingPieces = aiState.playerPieces;
            const pieceOptions = [];
            if (remainingPieces.includes('pawn')) pieceOptions.push({ label: 'Pawn', value: 'pawn' });
            if (remainingPieces.includes('rook')) pieceOptions.push({ label: 'Rook', value: 'rook' });
            if (remainingPieces.includes('bishop')) pieceOptions.push({ label: 'Bishop', value: 'bishop' });
            if (remainingPieces.includes('knight')) pieceOptions.push({ label: 'Knight', value: 'knight' });

            nextAction = {
              type: 'inline',
              action: {
                type: 'action',
                title: `Place Piece ${aiState.playerPlaced + 1}/3`,
                icon: updatedBoardImageUrl,
                description: `Computer moved. Place your next piece (${3 - aiState.playerPlaced} more needed).`,
                label: 'Chess 4x4',
                links: {
                  actions: [
                    {
                      label: 'Place Piece',
                      href: `/api/blink/chess/place?gameId=${gameId}&piece={piece}&row={row}&col={col}`,
                      type: 'transaction',
                      parameters: [
                        {
                          name: 'piece',
                          label: 'Select Piece',
                          type: 'select',
                          required: true,
                          options: pieceOptions,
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
            };
          } else {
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
                            options: pieceOptions,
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
        }
      } else {
        // No AI move available
        message = `Placed ${piece}. Your turn!`;
        nextAction = {
          type: 'post',
          href: `/api/blink/chess/move?gameId=${gameId}`,
        };
      }
    } else if (newState.playerPlaced === 3 && newState.playerPieces.length > 0) {
      // Player has 3 pieces - can place 4th OR move
      const remainingPieces = newState.playerPieces;
      const pieceOptions = [];
      if (remainingPieces.includes('pawn')) pieceOptions.push({ label: 'Pawn', value: 'pawn' });
      if (remainingPieces.includes('rook')) pieceOptions.push({ label: 'Rook', value: 'rook' });
      if (remainingPieces.includes('bishop')) pieceOptions.push({ label: 'Bishop', value: 'bishop' });
      if (remainingPieces.includes('knight')) pieceOptions.push({ label: 'Knight', value: 'knight' });

      nextAction = {
        type: 'inline',
        action: {
          type: 'action',
          title: 'Place 4th Piece or Move',
          icon: boardImageUrl,
          description: 'You can place your 4th piece or move an existing piece.',
          label: 'Chess 4x4',
          links: {
            actions: [
                {
                  label: 'Place 4th Piece',
                  href: `/api/blink/chess/place?gameId=${gameId}&piece={piece}&row={row}&col={col}`,
                  type: 'transaction',
                  parameters: [
                    {
                      name: 'piece',
                      label: 'Select Piece',
                      type: 'select',
                      required: true,
                      options: pieceOptions,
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
                      options: pieceOptions,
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
    } else if (newState.playerPlaced < 3) {
      // Still placing pieces - show inline form for next piece
      const remainingPieces = newState.playerPieces;
      const pieceOptions = [];
      if (remainingPieces.includes('pawn')) pieceOptions.push({ label: 'Pawn', value: 'pawn' });
      if (remainingPieces.includes('rook')) pieceOptions.push({ label: 'Rook', value: 'rook' });
      if (remainingPieces.includes('bishop')) pieceOptions.push({ label: 'Bishop', value: 'bishop' });
      if (remainingPieces.includes('knight')) pieceOptions.push({ label: 'Knight', value: 'knight' });

      nextAction = {
        type: 'inline',
        action: {
          type: 'action',
          title: `Place Piece ${newState.playerPlaced + 1}/3`,
          icon: boardImageUrl,
          description: `Select a piece and position. You need to place ${3 - newState.playerPlaced} more pieces.`,
          label: 'Chess 4x4',
          links: {
            actions: [
              {
                label: 'Place Piece',
                href: `/api/blink/chess/place?gameId=${gameId}&piece={piece}&row={row}&col={col}`,
                type: 'transaction',
                parameters: [
                  {
                    name: 'piece',
                    label: 'Select Piece',
                    type: 'select',
                    required: true,
                    options: pieceOptions,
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
      };
    } else {
      // All 4 pieces placed - only move option
      message = `Placed ${piece}. Your turn!`;
      nextAction = {
        type: 'inline',
        action: {
          type: 'action',
          title: 'All Pieces Placed',
          icon: boardImageUrl,
          description: 'All your pieces are placed. Make a move!',
          label: 'Chess 4x4',
          links: {
            actions: [
              {
                label: 'Make Move',
                href: `/api/blink/chess/move?gameId=${gameId}`,
                type: 'get',
              },
            ],
          },
        },
      };
    }

    // Set message if not already set
    if (!message) {
      message = newState.playerPlaced < 3 
        ? `Placed ${piece}. Place ${3 - newState.playerPlaced} more pieces.`
        : `Placed ${piece}. Your turn!`;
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
    console.error('[Chess] POST Place Error:', error);
    return new Response(JSON.stringify({ message: error.message || 'Internal server error' }), {
      status: 500,
      headers,
    });
  }
};

export const OPTIONS = GET;
