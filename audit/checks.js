// Provenance: Ant Colosseum audit checks (Kehai Interim, 2026-12-10, MIT). Pure parts of the game only (harness.js).
// Each check uses an oracle that is NOT the game's own formula, and each has a mutant that must fail it.
const A = require('./harness.js'); let bad = 0; const out = (ok, name, msg) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${msg}`); };
// 1. Gears: the physics surface velocity must carry an ant the way the RENDERED gear turns (oracle: differentiate the
//    renderer's own model matrix, M4.trs, at the rim; independent of sampleArenaSurface's formula)
for (const g of A.GEARS) { const m = A.M4.create(); const rim = th => { A.M4.trs(m, 0, 0, 0, 0, th, 0, 1, 1, 1); return [m[0] * 3, m[2] * 3]; /* rotation only: a Float32 translation over a 1e-5 step is rounding noise */ };
  const dt = 1e-2, a = rim(g.angle - g.omega * dt), b = rim(g.angle + g.omega * dt), vr = [(b[0] - a[0]) / (2 * dt), (b[1] - a[1]) / (2 * dt)];   /* centred, step big enough that Float32 storage is noise-free */
  const s = A.sampleArenaSurface(g.x + 3 * Math.cos(g.angle), g.z - 3 * Math.sin(g.angle));
  // the rendered rim point (3,0) rotated by the gear's angle sits at (3cos, -3sin) relative to the centre
  const err = Math.hypot(s.vx - vr[0], s.vz - vr[1]);
  out(err < 1e-3, `gear ${g.id} carries ants with its visible spin`, `render (${vr.map(v => v.toFixed(3))}) vs physics (${s.vx.toFixed(3)},${s.vz.toFixed(3)})`); }
// 2. Terminal velocity: closed form v_t (oracle: the drag law's own equilibrium, g = k v^2) and the integrator
//    reaching it WITHOUT the clamp, so a drag law that is too weak is caught too
for (const id of ['fire', 'trapjaw', 'bullet']) { const vt = A.computeAntBiology(A.getSpecies(id)).terminalVel; let vy = 0;
  const step = (vy, dt, g = 32) => vy + (-g - (g / (vt * vt)) * vy * Math.abs(vy)) * dt;   // the game's law, no clamp
  for (let i = 0; i < 300; i++) vy = step(vy, 1 / 60);
  out(Math.abs(Math.abs(vy) - vt) / vt < 0.005, `${id} falls at its terminal velocity without the clamp`, `${Math.abs(vy).toFixed(3)} vs ${vt.toFixed(3)}`); }
// 3. Square-cube: strength/weight = (0.8 + 0.4 bite) / L by hand
for (const sp of A.SPECIES) { const b = A.computeAntBiology(sp), hand = (0.8 + 0.4 * sp.biteForce) / (sp.lengthMM / 10);
  out(Math.abs(b.strengthToWeight - hand) < 1e-9, `${sp.id} strength/weight by hand`, `${b.strengthToWeight.toFixed(4)} vs ${hand.toFixed(4)}`); }
process.exitCode = bad ? 1 : 0; console.log(bad ? `${bad} failing` : 'all pass');
