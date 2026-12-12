# ♞ Chess Move Advisor

A zero-dependency, single-file chess analysis tool that runs entirely in your browser. Enter moves for **both** sides (by clicking the board or typing notation) and get the engine's strongest continuations for **White and Black at the same time**, plus a post-game style review of every move you play.

![Chess Move Advisor screenshot](docs/screenshot.png)

## Features

- **Best moves for both colors, in parallel.** The engine ranks the top 3 moves for the side to move *and* for the opponent "as if it were their turn", which is handy for spotting threats. Each suggestion shows a score and an estimated win chance.
- **Move-quality review.** Every move gets a badge (★ best, ?! inaccuracy, ? mistake, ?? blunder) based on how much win chance it cost versus the engine's evaluation. Per-side accuracy is computed with the same curve Lichess uses.
- **Evaluation graph** of the whole game and a live evaluation bar.
- **Opening recognition** (40+ lines: Sicilian Najdorf, Ruy Lopez Morphy, Queen's Gambit Declined, ...).
- **Flexible input:** click-to-move with legal-move hints, or type SAN (`Nf3`, `O-O`, `exd5`), UCI (`e2e4`) or a whole line (`1. e4 e5 2. Nf3 Nc6`).
- **Position setup:** position editor, FEN import/export, and **board import from an image** (screenshot/photo) using Claude's vision API with your own key.
- **PGN export**, undo, board flip, adjustable thinking time (0.4 s to 10 s per side).
- Full rules: castling, en passant, promotion (with an in-page piece picker), check/checkmate/stalemate, 50-move rule, threefold repetition, insufficient material.

## Run it

No build step and no dependencies.

```bash
# just open the file
open index.html            # or double-click it

# or serve it locally
python -m http.server 8000   # then visit http://localhost:8000
```

## Tests

The engine is tested against published **perft** node counts (the standard correctness check for a move generator), plus SAN round-trips, game-end detection, and a few tactical positions the search must solve.

```bash
npm test        # = node tests/engine.test.js, needs Node 18+, no packages to install
```

The test file extracts the engine straight out of `index.html` (between the `ENGINE START/END` markers), so it always tests exactly what ships.

| Check | Result |
|---|---|
| Perft: start position (d4), Kiwipete (d3), CPW positions 3, 4, 5 | match reference counts exactly |
| SAN → move round trip over 100 legal moves in tricky positions | pass |
| Mate-in-1, winning a hanging queen, scholar's mate | found |

## How it works

### Engine (inside `index.html`)

| Piece | Choice |
|---|---|
| Board | 64-square `Int8Array` (mailbox); signed pieces (`+` White, `-` Black), so "is this my piece?" is a sign check |
| Move generation | Pseudo-legal generation, then legality filter by testing king safety after each move |
| Search | Negamax alpha-beta with **iterative deepening**, run against a wall-clock deadline so time controls are exact |
| Pruning/ordering | Transposition table, killer moves, MVV-LVA capture ordering, null-move pruning, late-move reductions, check extensions |
| Quiescence | Captures-only search at the horizon to avoid the horizon effect |
| Hashing | Zobrist keys, two independent 32-bit halves per position (64 bits total, no BigInt cost) |
| Evaluation | Material + piece-square tables + a king table that switches to centralization in the endgame |
| Win chance | `1 / (1 + 10^(-cp/400))`, a logistic mapping of centipawns to expected score |

### Why these choices (and what I'd improve)

- **Single file, no framework.** The goal was an app anyone can open instantly with nothing to install. The trade-off is that the file is large; the engine/UI split is marked with comments, and the engine is isolated enough to be extracted and tested in Node.
- **Web Workers.** Analysis for White and for Black runs in two workers so the UI never freezes and both searches get the full time budget. If workers are unavailable (e.g. some `file://` setups) it falls back to the main thread. The engine source is read out of the page and loaded into workers through a `Blob` URL, so there is still just one file.
- **Mailbox over bitboards.** Bitboards are faster, but JavaScript has no native 64-bit integers (BigInt is slow), so a typed-array mailbox is the pragmatic fit and much easier to verify.
- **Evaluation is hand-crafted, not NNUE.** It plays sensible chess but is nowhere near Stockfish. It's a clear next step: add pawn-structure and king-safety terms, mobility, bishop pair, then tune the weights from game data.
- **Review accuracy depends on search depth.** Move badges compare two independent shallow searches, so I use Lichess-style thresholds (10/20/30 win-chance points) and treat the engine's own first choice as lossless to absorb noise. Longer thinking time gives a more reliable review.
- **Repetition is only handled at game level**, not inside the search tree, so the engine may not steer toward or away from repetition by itself.
- **Possible extensions:** opening book from a larger ECO file, endgame tablebase hints, PV (principal variation) display, aspiration windows, a Texel-tuned evaluation.

## Image import and privacy

Everything runs locally except the optional **Import from image** feature. It sends the image to the Anthropic API directly from your browser using **your own API key**, which is only stored in `localStorage` if you tick "remember in this browser". There is no backend, no analytics and no telemetry. Recognition can be wrong, so the result always opens in the position editor for you to verify before analysis.

## Credits

Designed and built by **Arnav K**: the chess engine, the interface, the review and analysis tools, and the test suite.

## Project layout

```
index.html                  the whole app: UI + engine
tests/engine.test.js        perft, notation, game-state and search tests
docs/screenshot.png
```
