// Provenance: Ant Colosseum v4 audit checks (Kehai Interim, 2026-12-10, MIT). Loads <script id="ac-core"> from the
// HTML given as argv[2] (default ../index.html). Independent of the delivered ac-tests.js: these drive the game's own
// features (dropRallyPoint through the input path, _spawnNestmates) instead of laying scent by hand.
const fs = require('fs'), vm = require('vm'), path = require('path');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '../index.html'), 'utf8');
const src = html.match(/<script\s+id=["']ac-core["'][^>]*>([\s\S]*?)<\/script>/)[1];
const sb = { globalThis: {} }; vm.runInNewContext(src, sb); const A = sb.globalThis.ACCore || sb.ACCore, C = A.CONSTANTS, DT = C.FIXED_DT;
let bad = 0; const out = (ok, name, msg) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${msg}`); };
// R1. Rally through the real input path. Player at the centre, standing still; 3 nestmates spawned by the game.
// Tick 1: the player's input carries rallyPos (what a minimap click sends). Count nestmates within R of the goal at
// any time in T seconds. Baseline: no rally. Moved: rally to a second goal; arrival at the first must stay at baseline.
function trial(seed, goal, other) {
  const sim = new A.Simulation({ seed, teams: 1 });
  const p = new A.AntFighter('p1', 'trapjaw', 'p1', 0, 0, 0, { team: 0 }); p.y = A.sampleArenaSurface(0, 0, sim.gears).y; p.grounded = true; sim.ants.push(p);
  sim._spawnNestmates(0, 'trapjaw', 0, 0, 0, 3, 'p1');
  const nms = sim.ants.filter(a => a.isNestmate), hit = new Set(), hitOther = new Set();
  for (let s = 0; s < Math.round(8 / DT); s++) {
    const inp = { fwd: 0, turn: 0, strafe: 0 }; if (s === 0 && goal) inp.rallyPos = { x: goal.x, z: goal.z };
    sim.step(DT, { p1: inp });
    for (const n of nms) { if (Math.hypot(n.x - goal_(goal, other).x, n.z - goal_(goal, other).z) <= 3.5) hit.add(n.id);
      if (other && Math.hypot(n.x - other.x, n.z - other.z) <= 3.5) hitOther.add(n.id); }
  }
  return { rate: hit.size / nms.length, other: hitOther.size / nms.length };
}
const goal_ = (g, o) => g || o;
const rng = A.createRNG(777); let sA = 0, sZ = 0, sNew = 0, sOld = 0; const N = 40;
for (let i = 0; i < N; i++) {
  const a1 = rng.range(0, 6.283), d1 = rng.range(11, 16.5), a2 = a1 + rng.range(2.0, 4.2), d2 = rng.range(11, 16.5);
  const g1 = { x: Math.cos(a1) * d1, z: Math.sin(a1) * d1 }, g2 = { x: Math.cos(a2) * d2, z: Math.sin(a2) * d2 }, seed = 5000 + i;
  sA += trial(seed, g1, null).rate; sZ += trial(seed, null, g1).rate; const m = trial(seed, g2, g1); sNew += m.rate; sOld += m.other; }
const RA = sA / N, RZ = sZ / N, RN = sNew / N, RO = sOld / N;
out(RA >= RZ + 0.3 && RN >= 0.8 * RA && RO <= RZ + 0.1, 'R1 rally via the real input path (40 seeds x 3 nestmates)', `rally ${RA.toFixed(2)}, no rally ${RZ.toFixed(2)}, moved: new ${RN.toFixed(2)} old ${RO.toFixed(2)}`);
// R2. Gears, through the renderer's own matrix function (centred difference), all four gears. The matrices are
// Float32, so the bar is 1e-4 u/s (rounding noise is ~1e-5); control: the sign-flipped surface must fail it.
const gearErr = sign => { let maxErr = 0; const m = A.M4.create();
  for (const g of A.DEFAULT_GEARS) { const rim = th => { A.gearModelMatrix(m, g, th); return A.M4.transformPoint(m, g.r * 0.5, 0, 0); };
    const e = 1e-2, p = rim(g.angle + g.omega * e), q = rim(g.angle - g.omega * e), v = [(p[0] - q[0]) / (2 * e), (p[2] - q[2]) / (2 * e)];
    const at = rim(g.angle), s = A.sampleArenaSurface(at[0], at[2], A.DEFAULT_GEARS, sign); maxErr = Math.max(maxErr, Math.hypot(s.vx - v[0], s.vz - v[1])); }
  return maxErr; };
{ const e = gearErr(1), c = gearErr(-1); out(e < 1e-4 && !(c < 1e-4), 'R2 gears carry ants with their visible spin', `max error ${e.toExponential(2)} u/s; control (flipped) ${c.toFixed(3)} fails as it must`); }
// R3. Square-cube by hand, all six species
{ let e = 0; for (const sp of A.SPECIES) e = Math.max(e, Math.abs(A.computeAntBiology(sp).strengthToWeight - (0.8 + 0.4 * sp.biteForce) / (sp.lengthMM / 10)));
  out(e < 1e-12, 'R3 strength/weight by hand', `max error ${e.toExponential(2)}`); }
// R4. Unclamped drag, the function the sim calls for airborne ants (core lines ~1423, ~1539, read by hand). From rest
// AND from 3x terminal (the start that catches drag that's too weak), vy must settle at -vt. Control: quarter drag fails.
{ let worst = 0, ctrl = Infinity;
  for (const sp of A.SPECIES) { const vt = A.computeAntBiology(sp).terminalVel;
    for (const v0 of [0, -3 * vt]) { let v = v0, c = v0; for (let i = 0; i < 600; i++) { v = A.integrateVerticalDrag(v, vt, DT); c = A.integrateVerticalDrag(c, vt, DT, C.GRAVITY, 0.25); }
      worst = Math.max(worst, Math.abs(-v - vt) / vt); ctrl = Math.min(ctrl, Math.abs(-c - vt) / vt); } }
  out(worst < 0.005 && ctrl > 0.05, 'R4 falls settle at terminal velocity from rest and from 3x', `worst ${(worst * 100).toFixed(3)}%; quarter-drag control off by >= ${(ctrl * 100).toFixed(1)}%`); }
process.exitCode = bad ? 1 : 0; console.log(bad ? `${bad} failing` : 'all pass');
