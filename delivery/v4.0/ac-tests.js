#!/usr/bin/env node
'use strict';

/* ═══════════════════════════════════════════════════════════════════════════
   ANT COLOSSEUM v4.0 — Headless Node Verification Suite (ac-tests.js)
   Loads <script id="ac-core"> directly from ant_colosseum_v4.0.html using
   vm.runInNewContext(source, { globalThis: {} }) and runs all 9 tests +
   their failing controls. Exits non-zero on any failure.
   ═══════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const htmlPath = process.argv[2] || path.join(__dirname, 'ant_colosseum_v4.0.html');
if (!fs.existsSync(htmlPath)) {
  console.error(`FAIL | Could not find HTML file at: ${htmlPath}`);
  process.exit(1);
}

const html = fs.readFileSync(htmlPath, 'utf8');
const coreMatch = html.match(/<script\s+id=["']ac-core["'][^>]*>([\s\S]*?)<\/script>/);
if (!coreMatch) {
  console.error('FAIL | Could not find <script id="ac-core"> block in HTML file');
  process.exit(1);
}
const coreSource = coreMatch[1];

// Load ac-core in an isolated VM context with only { globalThis: {} }
const sandbox = { globalThis: {} };
vm.runInNewContext(coreSource, sandbox, { filename: 'ac-core.js' });
const ACCore = sandbox.globalThis.ACCore || sandbox.ACCore;
if (!ACCore) {
  console.error('FAIL | ac-core did not expose ACCore on globalThis');
  process.exit(1);
}

// Shared test suite (identical to the in-page Physics Bench <script id="ac-tests">)
var ACTestSuite = (function () {
  'use strict';

  const FORBIDDEN_PATTERNS = [
    { name: 'document',              re: /\bdocument\b/ },
    { name: 'window',                re: /\bwindow\b/ },
    { name: 'Math.random',           re: /\bMath\.random\b/ },
    { name: 'requestAnimationFrame', re: /\brequestAnimationFrame\b/ },
    { name: 'performance',           re: /\bperformance\b/ },
    { name: 'Date.now',              re: /\bDate\.now\b/ }
  ];

  function scanCoreSource(src) {
    const hits = [];
    for (const p of FORBIDDEN_PATTERNS) {
      if (p.re.test(src)) hits.push(p.name);
    }
    return hits;
  }

  function runAll(ACCore, coreSource) {
    const results = [];
    const C = ACCore.CONSTANTS;
    const DT = C.FIXED_DT;

    // ── TEST 1: Evaporation ──
    {
      const A = 10.0;
      const t = 5.0;
      const steps = Math.round(t / DT);
      const h = C.NATURAL.trailHalfLife;
      // Independent closed-form oracle: A * 2^(-t / h)
      const oracle = A * Math.pow(2, -t / h);

      const field = new ACCore.PheromoneField({ diffusionEnabled: false, evaporationEnabled: true, teams: 1 });
      field.deposit(0, C.KIND_TRAIL, 0, 0, A);
      for (let i = 0; i < steps; i++) field.step(DT, false);
      const measured = field.total(0, C.KIND_TRAIL);
      const relErr = Math.abs(measured - oracle) / oracle;
      const pass = relErr < 1e-6;

      // Control: h doubled must fail against A * 2^(-t/h)
      const ctrlField = new ACCore.PheromoneField({
        diffusionEnabled: false, evaporationEnabled: true, teams: 1,
        halfLifeOverride: { trail: h * 2, alarm: C.NATURAL.alarmHalfLife * 2 }
      });
      ctrlField.deposit(0, C.KIND_TRAIL, 0, 0, A);
      for (let i = 0; i < steps; i++) ctrlField.step(DT, false);
      const ctrlMeasured = ctrlField.total(0, C.KIND_TRAIL);
      const ctrlRelErr = Math.abs(ctrlMeasured - oracle) / oracle;
      const controlFailed = !(ctrlRelErr < 1e-6);

      results.push({
        id: 1,
        name: '1. Evaporation (half-life decay)',
        target: `A*2^(-t/h) = ${oracle.toFixed(6)} (<1e-6 rel)`,
        measured: `val=${measured.toFixed(6)}, relErr=${relErr.toExponential(2)} | ctrl(2h) relErr=${ctrlRelErr.toExponential(2)}`,
        pass: pass && controlFailed,
        mainPass: pass,
        controlFailed
      });
    }

    // ── TEST 2: Diffusion conserves scent ──
    {
      const rng = ACCore.createRNG(2026);
      const field = new ACCore.PheromoneField({ diffusionEnabled: true, evaporationEnabled: false, edge: 'reflect', teams: 1 });
      for (let i = 0; i < 40; i++) {
        field.deposit(0, C.KIND_TRAIL, rng.range(-C.ARENA_R, C.ARENA_R), rng.range(-C.ARENA_R, C.ARENA_R), rng.range(0.5, 5.0));
      }
      const totalBefore = field.total(0, C.KIND_TRAIL);
      for (let i = 0; i < 1000; i++) field.step(DT, false);
      const totalAfter = field.total(0, C.KIND_TRAIL);
      const relErr = Math.abs(totalAfter - totalBefore) / totalBefore;
      const pass = relErr < 1e-9;

      // Control: deliberately leaky ('absorb') edge must fail
      const rngC = ACCore.createRNG(2026);
      const ctrlField = new ACCore.PheromoneField({ diffusionEnabled: true, evaporationEnabled: false, edge: 'absorb', teams: 1 });
      for (let i = 0; i < 40; i++) {
        ctrlField.deposit(0, C.KIND_TRAIL, rngC.range(-C.ARENA_R, C.ARENA_R), rngC.range(-C.ARENA_R, C.ARENA_R), rngC.range(0.5, 5.0));
      }
      // Ensure at least one deposit is right at the boundary cell
      ctrlField.depositCell(0, C.KIND_TRAIL, 0, Math.floor(ctrlField.size / 2), 5.0);
      const ctrlBefore = ctrlField.total(0, C.KIND_TRAIL);
      for (let i = 0; i < 1000; i++) ctrlField.step(DT, false);
      const ctrlAfter = ctrlField.total(0, C.KIND_TRAIL);
      const ctrlRelErr = Math.abs(ctrlAfter - ctrlBefore) / ctrlBefore;
      const controlFailed = !(ctrlRelErr < 1e-9);

      results.push({
        id: 2,
        name: '2. Diffusion conserves scent (1,000 steps)',
        target: 'relErr < 1e-9 (reflect)',
        measured: `relErr=${relErr.toExponential(2)} | ctrl(absorb) relErr=${ctrlRelErr.toExponential(2)}`,
        pass: pass && controlFailed,
        mainPass: pass,
        controlFailed
      });
    }

    // ── TEST 3: Diffusion is symmetric ──
    {
      const checkSymmetry = (biasX) => {
        const field = new ACCore.PheromoneField({
          diffusionEnabled: true, evaporationEnabled: false, edge: 'reflect', teams: 1, biasX
        });
        const N = field.size;
        const c = (N - 1) >> 1;
        field.depositCell(0, C.KIND_TRAIL, c, c, 100.0);
        for (let i = 0; i < 60; i++) field.step(DT, false);
        const g = field.getGrid(0, C.KIND_TRAIL);
        let maxDiff = 0;
        for (let dy = 0; dy <= c; dy++) {
          for (let dx = 0; dx <= c; dx++) {
            const vPP = g[(c + dy) * N + (c + dx)];
            const vMP = g[(c + dy) * N + (c - dx)];
            const vPM = g[(c - dy) * N + (c + dx)];
            const vMM = g[(c - dy) * N + (c - dx)];
            const vTR = g[(c + dx) * N + (c + dy)];
            const d1 = Math.abs(vPP - vMP);
            const d2 = Math.abs(vPP - vPM);
            const d3 = Math.abs(vPP - vMM);
            const d4 = Math.abs(vPP - vTR);
            const m = Math.max(d1, d2, d3, d4);
            if (m > maxDiff) maxDiff = m;
          }
        }
        return maxDiff;
      };

      const maxDiff = checkSymmetry(0);
      const pass = maxDiff < 1e-12;
      const ctrlMaxDiff = checkSymmetry(0.15);
      const controlFailed = !(ctrlMaxDiff < 1e-12);

      results.push({
        id: 3,
        name: '3. Diffusion 4-way symmetry',
        target: 'mirror diff < 1e-12',
        measured: `maxDiff=${maxDiff.toExponential(2)} | ctrl(biased) maxDiff=${ctrlMaxDiff.toExponential(2)}`,
        pass: pass && controlFailed,
        mainPass: pass,
        controlFailed
      });
    }

    // ── TEST 4: Nestmates follow scent, not secrets (perturbation test) ──
    {
      const TRIALS = 50;
      const ARRIVAL_R = 3.5;
      const T_SEC = 7.0;
      const STEPS = Math.round(T_SEC / DT);
      const trialRng = ACCore.createRNG(40404);

      const trials = [];
      for (let i = 0; i < TRIALS; i++) {
        const a1 = trialRng.range(0, Math.PI * 2);
        const d1 = trialRng.range(11.0, 16.5);
        const a2 = a1 + trialRng.range(Math.PI * 0.65, Math.PI * 1.35);
        const d2 = trialRng.range(11.0, 16.5);
        const yaw0 = trialRng.range(-Math.PI, Math.PI);
        const seed = 90000 + i * 17;
        trials.push({
          g1x: Math.cos(a1) * d1, g1z: Math.sin(a1) * d1,
          g2x: Math.cos(a2) * d2, g2z: Math.sin(a2) * d2,
          yaw0, seed
        });
      }

      const runTrial = (tr, trailGoal, cheatGoal) => {
        const sim = new ACCore.Simulation({ seed: tr.seed, teams: 1, edge: 'reflect' });
        // Flat gears off for pure scent navigation trial? No, run on the real arena!
        const nm = new ACCore.AntFighter('nm', 'trapjaw', 'nestmate', 0, 0, tr.yaw0, { team: 0, isNestmate: true, rng: sim.rng });
        nm.y = ACCore.sampleArenaSurface(0, 0, sim.gears).y;
        nm.grounded = true;
        sim.ants.push(nm);

        if (trailGoal) {
          // Lay a decaying trail from (0,0) to trailGoal like a rally scout walking it
          const scSteps = Math.round(C.RALLY_SCOUT_DURATION / DT);
          const mc = C.NATURAL;
          for (let s = 1; s <= scSteps; s++) {
            const frac = s / scSteps;
            sim.field.deposit(0, C.KIND_TRAIL, trailGoal.x * frac, trailGoal.z * frac, mc.rallyScoutDeposit * DT);
            sim.field.step(DT, false);
          }
          sim.field.deposit(0, C.KIND_TRAIL, trailGoal.x, trailGoal.z, mc.rallyScoutDeposit * 0.35);
        }

        let hit1 = false, hit2 = false;
        for (let s = 0; s < STEPS; s++) {
          if (cheatGoal) {
            // Control: cheating nestmate that directly steers toward cheatGoal coordinates
            const dyaw = ACCore.wrapAngle(Math.atan2(cheatGoal.x - nm.x, cheatGoal.z - nm.z) - nm.yaw);
            nm.control = 'p1';
            sim.step(DT, { p1: { fwd: 1.0, turn: ACCore.clamp(dyaw * 3.0, -1, 1), strafe: 0 } });
          } else {
            sim.step(DT);
          }
          if (!hit1 && Math.hypot(nm.x - tr.g1x, nm.z - tr.g1z) <= ARRIVAL_R) hit1 = true;
          if (!hit2 && Math.hypot(nm.x - tr.g2x, nm.z - tr.g2z) <= ARRIVAL_R) hit2 = true;
        }
        return { hit1, hit2 };
      };

      let countA = 0, countZ = 0, countNew = 0, countOld = 0;
      let ctrlNew = 0, ctrlOld = 0;
      for (let i = 0; i < TRIALS; i++) {
        const tr = trials[i];
        const rA = runTrial(tr, { x: tr.g1x, z: tr.g1z }, null);
        if (rA.hit1) countA++;
        const rZ = runTrial(tr, null, null);
        if (rZ.hit1) countZ++;
        const rM = runTrial(tr, { x: tr.g2x, z: tr.g2z }, null);
        if (rM.hit2) countNew++;
        if (rM.hit1) countOld++;
        const rC = runTrial(tr, { x: tr.g2x, z: tr.g2z }, { x: tr.g1x, z: tr.g1z });
        if (rC.hit2) ctrlNew++;
        if (rC.hit1) ctrlOld++;
      }

      const rateA = countA / TRIALS;
      const rateZ = countZ / TRIALS;
      const rateNew = countNew / TRIALS;
      const rateOld = countOld / TRIALS;
      const cRateNew = ctrlNew / TRIALS;
      const cRateOld = ctrlOld / TRIALS;

      const pass = (rateA >= rateZ + 0.3) && (rateNew >= 0.8 * rateA) && (rateOld <= rateZ + 0.1);
      const ctrlPass = (cRateNew >= 0.8 * rateA) && (cRateOld <= rateZ + 0.1);
      const controlFailed = !ctrlPass;

      results.push({
        id: 4,
        name: '4. Nestmates follow scent, not secrets (50 trials)',
        target: 'A>=Z+0.3, new>=0.8A, old<=Z+0.1',
        measured: `A=${rateA.toFixed(2)} Z=${rateZ.toFixed(2)} new=${rateNew.toFixed(2)} old=${rateOld.toFixed(2)} | ctrl(cheat) new=${cRateNew.toFixed(2)} old=${cRateOld.toFixed(2)}`,
        pass: pass && controlFailed,
        mainPass: pass,
        controlFailed
      });
    }

    // ── TEST 5: Gears (centred-difference model-matrix oracle) ──
    {
      const testGears = (velocitySign) => {
        const eps = 5e-3;
        const m0 = ACCore.M4.create(), mP = ACCore.M4.create(), mM = ACCore.M4.create();
        let maxErr = 0;
        for (const g of ACCore.DEFAULT_GEARS) {
          const rRim = g.r * 0.72;
          ACCore.gearModelMatrix(m0, g, g.angle);
          ACCore.gearModelMatrix(mP, g, g.angle + g.omega * eps);
          ACCore.gearModelMatrix(mM, g, g.angle - g.omega * eps);

          const p0 = ACCore.M4.transformPoint(m0, rRim, 0, 0);
          const pP = ACCore.M4.transformPoint(mP, rRim, 0, 0);
          const pM = ACCore.M4.transformPoint(mM, rRim, 0, 0);
          // Independent oracle: centred difference of renderer's own model matrix
          const oracleVx = (pP[0] - pM[0]) / (2 * eps);
          const oracleVz = (pP[2] - pM[2]) / (2 * eps);

          const sim = new ACCore.Simulation({ seed: 55, teams: 1, velocitySign });
          // Move watch second hand out of the way for this tick
          sim.watchHands.secondAngle = Math.PI;
          const ant = new ACCore.AntFighter('gTest', 'bullet', 'p1', p0[0], p0[2], 0, { team: 0 });
          ant.y = g.h;
          ant.grounded = true;
          sim.ants.push(ant);
          sim.step(DT, { p1: { fwd: 0, turn: 0, strafe: 0 } });

          const measVx = (ant.x - p0[0]) / DT;
          const measVz = (ant.z - p0[2]) / DT;
          const err = Math.hypot(measVx - oracleVx, measVz - oracleVz);
          if (err > maxErr) maxErr = err;
        }
        return maxErr;
      };

      const maxErr = testGears(1);
      const pass = maxErr < 1e-4;
      const ctrlErr = testGears(-1);
      const controlFailed = !(ctrlErr < 1e-4);

      results.push({
        id: 5,
        name: '5. Gears (model-matrix derivative oracle)',
        target: 'all 4 gears err < 1e-4 u/s',
        measured: `maxErr=${maxErr.toExponential(2)} | ctrl(flipped) maxErr=${ctrlErr.toFixed(3)}`,
        pass: pass && controlFailed,
        mainPass: pass,
        controlFailed
      });
    }

    // ── TEST 6: Terminal velocity, without the clamp ──
    {
      const runDrop = (spId, dragMult) => {
        const sp = ACCore.getSpecies(spId);
        // Independent closed-form oracle from lengthMM
        const L = sp.lengthMM / 10.0;
        const mass = L * L * L;
        const area = L * L;
        const vtOracle = 14.0 * Math.sqrt(mass / (area * 1.15));
        let vy = 0;
        for (let i = 0; i < 600; i++) {
          vy = ACCore.integrateVerticalDrag(vy, vtOracle, DT, 32.0, dragMult);
        }
        return { settled: Math.abs(vy), oracle: vtOracle, relErr: Math.abs(Math.abs(vy) - vtOracle) / vtOracle };
      };

      const dF = runDrop('fire', 1.0);
      const dT = runDrop('trapjaw', 1.0);
      const dB = runDrop('bullet', 1.0);
      const maxErr = Math.max(dF.relErr, dT.relErr, dB.relErr);
      const pass = maxErr < 1e-4;

      // Controls: drag 2x too strong and 0.5x too weak must BOTH fail
      const cStrong = runDrop('trapjaw', 2.0);
      const cWeak = runDrop('trapjaw', 0.5);
      const controlFailed = !(cStrong.relErr < 1e-4) && !(cWeak.relErr < 1e-4);

      results.push({
        id: 6,
        name: '6. Terminal velocity (unclamped drag)',
        target: 'relErr < 1e-4 vs closed-form v_t',
        measured: `maxRel=${maxErr.toExponential(2)} (F:${dF.settled.toFixed(2)} T:${dT.settled.toFixed(2)} B:${dB.settled.toFixed(2)}) | ctrl(2x)=${cStrong.relErr.toFixed(3)} ctrl(0.5x)=${cWeak.relErr.toFixed(3)}`,
        pass: pass && controlFailed,
        mainPass: pass,
        controlFailed
      });
    }

    // ── TEST 7: Network replication (60s seeded AI-vs-AI) ──
    {
      const runNetSim = (dropOneScentEvent) => {
        const host = new ACCore.Simulation();
        const guest = new ACCore.Simulation();
        host.setupAIvAI('trapjaw', 'bullet', 2, 7007, false);
        guest.setupAIvAI('trapjaw', 'bullet', 2, 7007, false);
        guest.isGuest = true;

        const TICKS = 3600; // 60 seconds at 60Hz
        let dropped = false;
        let totalEventsSent = 0;

        for (let i = 1; i <= TICKS; i++) {
          host.step(DT);
          // Send snapshot every 2 ticks (30Hz) and on the final tick
          if (i % 2 === 0 || i === TICKS) {
            const wire = JSON.stringify(host.exportNetPacket());
            const pkt = JSON.parse(wire);
            totalEventsSent += pkt.scentEvents.length;
            if (dropOneScentEvent && !dropped && pkt.scentEvents.length > 0) {
              pkt.scentEvents.shift();
              dropped = true;
            }
            guest.applyNetPacket(pkt, DT);
          }
        }

        const hostCsum = host.field.checksum();
        const guestCsum = guest.field.checksum();
        const csumMatch = hostCsum === guestCsum && host.field.totalAll() > 0;

        let maxPosErr = 0, maxYawErr = 0, maxHpErr = 0, aliveMatch = true;
        for (let i = 0; i < host.ants.length; i++) {
          const ha = host.ants[i], ga = guest.ants[i];
          maxPosErr = Math.max(maxPosErr, Math.abs(ha.x - ga.x), Math.abs(ha.y - ga.y), Math.abs(ha.z - ga.z));
          maxYawErr = Math.max(maxYawErr, Math.abs(ha.yaw - ga.yaw));
          maxHpErr = Math.max(maxHpErr, Math.abs(ha.hp - ga.hp));
          if (ha.alive !== ga.alive) aliveMatch = false;
        }
        const antsMatch = aliveMatch && maxPosErr <= 0.01 + 1e-9 && maxYawErr <= 0.001 + 1e-9 && maxHpErr <= 0.1 + 1e-9;
        return { ok: csumMatch && antsMatch, csumMatch, antsMatch, hostCsum, guestCsum, maxPosErr, totalEventsSent, dropped };
      };

      const main = runNetSim(false);
      const ctrl = runNetSim(true);
      const controlFailed = !ctrl.ok && ctrl.dropped;

      results.push({
        id: 7,
        name: '7. Network replication (60s AI-vs-AI)',
        target: 'exact scent checksum + ant state within rounding',
        measured: `csum=${main.hostCsum.toString(16)}==${main.guestCsum.toString(16)}, posErr=${main.maxPosErr.toFixed(4)}, evs=${main.totalEventsSent} | ctrl(drop1) csumMatch=${ctrl.csumMatch}`,
        pass: main.ok && controlFailed,
        mainPass: main.ok,
        controlFailed
      });
    }

    // ── TEST 8: Determinism (2-minute AI-vs-AI) ──
    {
      const runTwoMin = (seed) => {
        const sim = new ACCore.Simulation();
        sim.setupAIvAI('army', 'leafcutter', 2, seed, false);
        const TICKS = 7200; // 120 seconds at 60Hz
        for (let i = 0; i < TICKS; i++) sim.step(DT);
        return sim.stateHash();
      };

      const h1 = runTwoMin(8008);
      const h2 = runTwoMin(8008);
      const hOther = runTwoMin(8009);
      const pass = h1 === h2;
      const controlFailed = hOther !== h1;

      results.push({
        id: 8,
        name: '8. Determinism (120s AI-vs-AI)',
        target: 'same seed => identical stateHash',
        measured: `seed8008=${h1.toString(16)}==${h2.toString(16)} | ctrl(seed8009)=${hOther.toString(16)}`,
        pass: pass && controlFailed,
        mainPass: pass,
        controlFailed
      });
    }

    // ── TEST 9: Static scan ──
    {
      const src = coreSource || '';
      const hits = scanCoreSource(src);
      const pass = src.length > 0 && hits.length === 0;
      const ctrlHits = scanCoreSource(src + '\n// injected control\nconst x = Math.random();');
      const controlFailed = ctrlHits.length > 0;

      results.push({
        id: 9,
        name: '9. Static scan (DOM/timer/Math.random free)',
        target: '0 forbidden tokens in ac-core',
        measured: `hits=${hits.length === 0 ? 'none' : hits.join(',')} | ctrl(injected) flagged=${ctrlHits.join(',')}`,
        pass: pass && controlFailed,
        mainPass: pass,
        controlFailed
      });
    }

    return results;
  }

  return Object.freeze({ runAll, scanCoreSource, FORBIDDEN_PATTERNS });
})();

if (typeof globalThis !== 'undefined') {
  globalThis.ACTestSuite = ACTestSuite;
}


// Run all tests and report PASS/FAIL per test + control status
const tStart = Date.now();
const results = ACTestSuite.runAll(ACCore, coreSource);
let allPassed = true;

console.log(`ANT COLOSSEUM v4.0 Headless Verification (${path.basename(htmlPath)})`);
console.log('='.repeat(78));
for (const r of results) {
  const status = r.pass ? 'PASS' : 'FAIL';
  const ctrlStatus = r.controlFailed ? 'CONTROL_FAILED_AS_EXPECTED' : 'CONTROL_UNEXPECTEDLY_PASSED';
  console.log(`[${status}] ${r.name}`);
  console.log(`       Target:   ${r.target}`);
  console.log(`       Measured: ${r.measured}`);
  console.log(`       Control:  ${ctrlStatus}`);
  if (!r.pass) allPassed = false;
}
console.log('='.repeat(78));
const passedCount = results.filter(r => r.pass).length;
console.log(`SUMMARY: ${passedCount}/${results.length} PASSED in ${Date.now() - tStart} ms`);

process.exit(allPassed ? 0 : 1);