// Engine tests: run with `node tests/engine.test.js` (no dependencies).
// The engine lives inside index.html between the ENGINE START/END markers;
// this file extracts exactly that code, so the tests always cover what ships.
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = html.indexOf('// ==== ENGINE START ====');
const b = html.indexOf('// ==== ENGINE END ====');
if (a < 0 || b < 0) { console.error('Engine markers not found in index.html'); process.exit(1); }

const E = new Function(
  html.slice(a, b) +
  '\nreturn {parseFEN,toFEN,legalMoves,make,analyze,san,uci,parseMove,gameStatus,START_FEN,MATE};'
)();

let failed = 0, passed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log('  ok   ' + name); }
  else { failed++; console.log('  FAIL ' + name + (detail ? '  -> ' + detail : '')); }
}

function perft(s, d) {
  if (d === 0) return 1;
  const ms = E.legalMoves(s);
  if (d === 1) return ms.length;
  let n = 0;
  for (const m of ms) n += perft(E.make(s, m), d - 1);
  return n;
}

console.log('Move generation (perft vs. published reference counts)');
const PERFT = [
  ['start position, depth 4', E.START_FEN, 4, 197281],
  ['Kiwipete (castling, pins, ep), depth 3', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['position 3 (en-passant discovered check), depth 4', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
  ['position 4 (promotions, mirrored), depth 3', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
  ['position 5 (promotion capture), depth 3', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
];
for (const [name, fen, depth, want] of PERFT) {
  const got = perft(E.parseFEN(fen), depth);
  check(name + ' = ' + want, got === want, 'got ' + got);
}

console.log('Notation');
{
  // every legal move must survive a SAN -> move round trip, in tricky positions
  const fens = [
    E.START_FEN,
    'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
    'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
    '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1',
  ];
  let bad = 0, total = 0;
  for (const fen of fens) {
    const s = E.parseFEN(fen), legal = E.legalMoves(s);
    for (const m of legal) {
      total++;
      const back = E.parseMove(s, E.san(s, m, legal));
      if (!back || back.f !== m.f || back.t !== m.t || back.pr !== m.pr) bad++;
    }
  }
  check('SAN round trip for ' + total + ' legal moves', bad === 0, bad + ' failed');
  const s = E.parseFEN(E.START_FEN);
  check('UCI input "e2e4" parses', !!E.parseMove(s, 'e2e4'));
  check('castling input "O-O" is rejected at the start', E.parseMove(s, 'O-O') === null);
}

console.log('Game state');
check('fool\'s mate is checkmate', E.gameStatus(E.parseFEN('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')) === 'checkmate');
check('queen+king vs king corner is stalemate', E.gameStatus(E.parseFEN('k7/2Q5/1K6/8/8/8/8/8 b - - 0 1')) === 'stalemate');
check('K vs K is insufficient material', E.gameStatus(E.parseFEN('4k3/8/8/8/8/8/8/4K3 w - - 0 1')) === 'insufficient');
check('50-move counter triggers a draw', E.gameStatus(E.parseFEN('4k3/8/8/8/8/8/4P3/4K3 w - - 100 80')) === 'fifty');
for (const bad of ['8/8/8/8/8/8/8/8 w - - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w - - 0 1', '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1']) {
  let threw = false; try { E.parseFEN(bad); } catch (e) { threw = true; }
  check('rejects invalid FEN "' + bad.slice(0, 28) + '…"', threw);
}
{
  const s = E.parseFEN(E.START_FEN);
  check('FEN round trip', E.toFEN(s) === E.START_FEN);
}

console.log('Search');
{
  const s = E.parseFEN('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
  const r = E.analyze(s, 500, 6, 3);
  check('finds back-rank mate in 1 (Ra8#)', E.san(s, r.results[0].m) === 'Ra8#', 'played ' + E.san(s, r.results[0].m));
}
{
  // black queen hangs to the knight: the engine must take it
  const s = E.parseFEN('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1');
  const r = E.analyze(s, 500, 6, 3);
  check('wins a hanging queen (Nxd5)', E.san(s, r.results[0].m).startsWith('Nxd5'), 'played ' + E.san(s, r.results[0].m));
}
{
  const s = E.parseFEN('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
  const r = E.analyze(s, 800, 8, 3);
  check('finds Qxf7# (scholar\'s mate)', E.san(s, r.results[0].m) === 'Qxf7#', 'played ' + E.san(s, r.results[0].m));
  check('reports a mate score', r.results[0].score > E.MATE - 100);
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
