# Dialect Blink Service - Chess 4x4 Game

A Next.js API service that implements a **4x4 Chess-like game** as a Dialect Blink. Play against an AI opponent on a 4x4 board with pawn, rook, bishop, and knight pieces. First to get 4 pieces in a row wins!

## Game Overview

- **Board**: 4x4 grid
- **Pieces**: Pawn, Rook, Bishop, Knight (4 pieces per player)
- **Rules**: 
  - Place 3 pieces first, then place 4th OR move existing pieces
  - Standard chess movement rules apply
  - Captured pieces return to your hand
  - Win by getting 4 in a row (horizontal, vertical, or diagonal)
- **AI**: Minimax algorithm with alpha-beta pruning (depth 2-3)

## Quick Start

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Run Development Server

```bash
pnpm run dev
```

The service will be available at `http://localhost:3000`

### 3. Test the Game

**Main Entry Point:**
```
http://localhost:3000/api/blink/chess
```

**Or use in Dialect:**
```
https://dial.to/?action=solana-action:http://localhost:3000/api/blink/chess
```

## API Endpoints

### Main Game Route

#### GET `/api/blink/chess`

Main entry point that shows current game state or start screen.

**Query Parameters:**
- `account` (optional): User wallet address to check for existing game

**Response:** Returns game state with board image and appropriate actions based on game phase.

### Start Game

#### GET `/api/blink/chess/start`

Shows start screen with "Start New Game" button.

#### POST `/api/blink/chess/start`

Creates a new game. User signs a random message to start.

**Request Body:**
```json
{
  "account": "user_wallet_address"
}
```

**Response:** Returns transaction to sign, then redirects to placement phase.

### Place Pieces

#### GET `/api/blink/chess/place?gameId={address}`

Shows piece placement interface. If less than 3 pieces placed, shows piece selection. After 3 pieces, shows option to place 4th or move.

#### POST `/api/blink/chess/place?gameId={address}&piece={type}&row={0-3}&col={0-3}`

Places a piece on the board.

**Query Parameters:**
- `gameId`: User wallet address (game ID)
- `piece`: Piece type (`pawn`, `rook`, `bishop`, `knight`)
- `row`: Row position (0-3)
- `col`: Column position (0-3)

**Request Body:**
```json
{
  "account": "user_wallet_address"
}
```

### Make Moves

#### GET `/api/blink/chess/move?gameId={address}`

Shows move interface. If computer's turn, shows option to check computer move.

#### POST `/api/blink/chess/move?gameId={address}&piece={type}&toRow={0-3}&toCol={0-3}`

Executes a move.

**Query Parameters:**
- `gameId`: User wallet address
- `piece`: Piece type (`pawn`, `rook`, `bishop`, `knight`) to move
- `toRow`, `toCol`: Destination position

**Request Body:**
```json
{
  "account": "user_wallet_address"
}
```

**AI Move:** After user move, computer automatically makes a move. Check with:
```
GET /api/blink/chess/move?gameId={address}&ai=true
```

### Game Result

#### GET `/api/blink/chess/result?gameId={address}`

Shows win/lose screen with final board image.

## Game Flow

1. **Start**: User clicks "Start New Game" → signs message → game created
2. **Place 3 Pieces**: User places 3 pieces (any order, any positions)
3. **Place 4th or Move**: User can place 4th piece OR move existing pieces
4. **Gameplay**: 
   - User move → AI move (alternating)
   - After each move, check for 4-in-a-row win
5. **End Game**: Show win/lose screen with final board

## AI Engine

The AI uses a **minimax algorithm with alpha-beta pruning**:

- **Evaluation Function**: Scores board position based on:
  - Immediate win/loss detection
  - Pieces in potential winning lines (3-in-a-row, 2-in-a-row)
  - Piece count on board
  - Pieces in hand (flexibility)
  
- **Strategy**:
  - **Defensive**: Blocks user's potential 4-in-a-row
  - **Offensive**: Creates own 4-in-a-row opportunities
  - **Depth**: 2-3 move lookahead

- **Implementation**: `lib/game/ai.ts`
  - `getBestMove()`: Main function that returns best move
  - `minimax()`: Core minimax algorithm
  - `evaluatePosition()`: Board evaluation function
  - `getHeuristicMove()`: Faster heuristic-based alternative

## Architecture

### Game Logic (`lib/game/`)

- **`types.ts`**: Game state types (GameState, Piece, Move, Position)
- **`board.ts`**: Board logic, move validation, win detection
- **`ai.ts`**: AI engine (minimax algorithm)
- **`state.ts`**: In-memory game state storage (Map-based)

### Image Generation (`lib/image/`)

- **`generateBoard.ts`**: Generates SVG board images in real-time
  - Draws 4x4 grid with alternating colors
  - Renders pieces as SVG shapes
  - Highlights last move
  - Returns base64-encoded SVG for Blink responses

### Blink API Routes (`app/api/blink/chess/`)

- **`route.ts`**: Main orchestrator - routes based on game state
- **`start/route.ts`**: Start game endpoint
- **`place/route.ts`**: Piece placement endpoint
- **`move/route.ts`**: Move execution endpoint (handles AI moves)
- **`result/route.ts`**: Win/lose screen endpoint

## Game State Storage

Games are stored **in-memory** (Map-based) keyed by user wallet address:
- Games expire after 1 hour of inactivity
- Automatic cleanup runs every 10 minutes
- Each user can have one active game at a time

## Piece Images

SVG piece images are in `public/pieces/`:
- `pawn-white.svg`, `pawn-black.svg`
- `rook-white.svg`, `rook-black.svg`
- `bishop-white.svg`, `bishop-black.svg`
- `knight-white.svg`, `knight-black.svg`

Board images are generated dynamically as SVG (no canvas required).

## Testing

### Local Testing

1. Start dev server: `pnpm run dev`
2. Open: `http://localhost:3000/api/blink/chess`
3. Or test in Dialect: `https://dial.to/?action=solana-action:http://localhost:3000/api/blink/chess`

### Test Flow

1. Click "Start New Game" → Sign message
2. Place 3 pieces (select piece type, enter row/col 0-3)
3. Place 4th piece OR make a move
4. Play against AI
5. Win by getting 4 in a row!

## Dependencies

- `next`: ^16.0.8
- `@solana/actions`: ^1.6.6
- `@solana/web3.js`: ^1.98.4
- `react`: ^19.2.1
- `react-dom`: ^19.2.1

## Project Structure

```
dialect-blink-service/
├── app/
│   ├── actions.json/          # Blink discovery endpoint
│   ├── api/
│   │   └── blink/
│   │       └── chess/         # Chess game endpoints
│   │           ├── route.ts   # Main orchestrator
│   │           ├── start/     # Start game
│   │           ├── place/     # Place pieces
│   │           ├── move/      # Make moves
│   │           └── result/    # Win/lose screen
│   └── page.tsx               # Home page UI
├── lib/
│   ├── game/                  # Game logic
│   │   ├── types.ts          # Type definitions
│   │   ├── board.ts          # Board logic & validation
│   │   ├── ai.ts             # AI engine (minimax)
│   │   └── state.ts          # State management
│   └── image/
│       └── generateBoard.ts  # SVG board generation
└── public/
    └── pieces/               # Piece SVG images
```

## Notes

- Game state is stored in-memory (lost on server restart)
- Board images are generated as SVG (no native dependencies)
- AI uses minimax with depth 2 for fast responses
- All moves are validated server-side
- Win detection checks all rows, columns, and diagonals
