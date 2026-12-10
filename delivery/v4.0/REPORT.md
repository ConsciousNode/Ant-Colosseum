# ANT COLOSSEUM v4.0 — Engineering Report

**Deliverables:**
- `ant_colosseum_v4.0.html` — single-file, zero-dependency, offline-first WebGL build extending `ant_colosseum_v3.0.1.html`
- `ac-tests.js` — headless Node verification script loading `<script id="ac-core">` directly from `ant_colosseum_v4.0.html` via `vm.runInNewContext(source, { globalThis: {} })`
- `REPORT.md` — this report

---

## 1. What Was Built

### 1.1 DOM-Free Simulation Core (`<script id="ac-core">`)
- Extracted species definitions, square-cube biology, unclamped quadratic vertical drag (`integrateVerticalDrag`, RK2 midpoint without any floor clamp), horological gear geometry and surface-velocity coupling (preserving the `v3.0.1 patch` sign), `M4` 4×4 matrix math + `gearModelMatrix`, seeded PRNG (Mulberry32, provenance-commented), `PheromoneField`, `AntFighter`, and `Simulation` into `<script id="ac-core">`.
- Exposes `ACCore` on both top-level scope and `globalThis.ACCore`. Verified loadable in Node via `vm.runInNewContext(source, { globalThis: {} })` and verified free of `document`, `window`, `Math.random`, `requestAnimationFrame`, `performance`, and `Date.now` by Test 9.
- Fixed-seed determinism verified over 120 seconds (7,200 ticks at 60 Hz) of AI-vs-AI combat with nestmates and pheromones by Test 8.

### 1.2 Pheromone Field (`ACCore.PheromoneField`)
- `65 × 65` `Float64Array` 2D grid covering `[-27.6, +27.6]²` (odd grid size gives exact center cell `(32, 32)`).
- Separate channels per `(team, kind)` where `KIND_TRAIL = 0` and `KIND_ALARM = 1`; each team only reads its own channels.
- **Evaporation:** exact per-step exponential half-life decay `2^(-dt / h)` with Natural and Fantasy half-lives defined in `ACCore.CONSTANTS`. Verified against closed-form `A · 2^(-t/h)` by Test 1.
- **Diffusion:** 4-neighbor finite-volume stencil with commutative pairing `((n - v) + (s - v)) + ((w - v) + (e - v))` and configurable boundary `EDGE = 'reflect' | 'absorb'` (default `'reflect'`), substepped when `D · dt > 0.2`. Mass conservation over 1,000 steps verified by Test 2; 4-way mirror symmetry verified by Test 3.
- **Visualization (implemented in `<script id="ac-app">`):** `PheromoneField.fillRGBA` feeds a `65 × 65` RGBA WebGL texture drawn over the watch dial and onto the 2D minimap, toggled with `V` or the `SCENT ON/OFF` HUD button.

### 1.3 Sensory-Only Nestmates
- Menu setting for 2–4 nestmates per team (`NESTMATE_MIN_COUNT = 2`, `NESTMATE_MAX_COUNT = 4`, default `3`), spawned smaller (`0.72×` scale) with lower HP (`0.45×`) for both player and enemy teams across campaign, skirmish, split-screen, and online modes.
- `Simulation.computeNestmateInput(ant, dt, contactEnemies)` receives only the nestmate, `dt`, and enemies pre-filtered to `NESTMATE_CONTACT_RADIUS = 4.5`. Navigation reads only `this.field.sample(team, ...)` at five local antenna points around the head (front, front-left, front-right, rear-left, rear-right) and wanders via the seeded PRNG when no scent exceeds `NESTMATE_SCENT_THRESHOLD`.
- Verified by the 50-trial perturbation experiment in Test 4 (`A = 0.96`, `Z = 0.20`, moved-trail `new = 0.98`, `old = 0.00`).

### 1.4 Rally Points & Recruitment Abilities
- **Trail laying:** holding `T` (P1) or `;` (P2) lays `KIND_TRAIL` scent at the ant's position; AI leaders also lay trail scent while advancing.
- **Rally point:** tapping `Y` (P1), `[` (P2), or clicking the minimap creates a virtual `RallyScout` that walks from the ant's current position to the marker over `RALLY_SCOUT_DURATION = 2.2 s`, depositing decaying `KIND_TRAIL` scent along the path. Nestmates never read rally coordinates.
- **Recruitment ability:** tapping `H` (P1) or `]` (P2) deposits a burst of `KIND_ALARM` scent around the ant in Natural mode, or a species-specific scent pattern (`ring`, `core`, `cone`, `lane`, `rings`, `lance`) in Fantasy mode—all parameterized in `ACCore.CONSTANTS.FANTASY_RECRUIT` and acting solely through `PheromoneField`. Nestmates sensing alarm scent above `NESTMATE_ALARM_THRESHOLD` enter `aggressiveTimer = 6.0 s`. Taking damage also deposits `KIND_ALARM` scent for the victim's team.

### 1.5 Networking, Shaders & In-Page Physics Bench
- **Networking:** `Simulation.depositScent` quantizes `(x, z, amount)` before applying to `host.field` and records tick-stamped scent events. `exportNetPacket()` / `applyNetPacket()` replicates snapshots and replays scent events tick-by-tick through the same `PheromoneField.deposit` and `PheromoneField.step`. Verified over 60 seconds (3,600 ticks, 30 Hz packet cadence) by Test 7. Browser WebRTC DataChannel switched to `{ ordered: true }` to avoid silent event drops.
- **Shaders:** `GLRenderer` checks `gl.getShaderParameter(sh, gl.COMPILE_STATUS)` and `gl.getProgramParameter(prog, gl.LINK_STATUS)` and displays the driver info log in `#shader-error` on failure instead of a silent dark canvas.
- **Shared Test Suite:** `<script id="ac-tests">` inside `ant_colosseum_v4.0.html` contains the exact same `ACTestSuite` executed by `ac-tests.js`.

---

## 2. Full Headless Test Output

Actual output of `node ac-tests.js` run against `ant_colosseum_v4.0.html` (Node `v18.20.4`):

```text
ANT COLOSSEUM v4.0 Headless Verification (ant_colosseum_v4.0.html)
==============================================================================
[PASS] 1. Evaporation (half-life decay)
       Target:   A*2^(-t/h) = 7.071068 (<1e-6 rel)
       Measured: val=7.071068, relErr=1.51e-15 | ctrl(2h) relErr=1.89e-1
       Control:  CONTROL_FAILED_AS_EXPECTED
[PASS] 2. Diffusion conserves scent (1,000 steps)
       Target:   relErr < 1e-9 (reflect)
       Measured: relErr=0.00e+0 | ctrl(absorb) relErr=2.40e-1
       Control:  CONTROL_FAILED_AS_EXPECTED
[PASS] 3. Diffusion 4-way symmetry
       Target:   mirror diff < 1e-12
       Measured: maxDiff=0.00e+0 | ctrl(biased) maxDiff=2.99e+0
       Control:  CONTROL_FAILED_AS_EXPECTED
[PASS] 4. Nestmates follow scent, not secrets (50 trials)
       Target:   A>=Z+0.3, new>=0.8A, old<=Z+0.1
       Measured: A=0.96 Z=0.20 new=0.98 old=0.00 | ctrl(cheat) new=0.00 old=1.00
       Control:  CONTROL_FAILED_AS_EXPECTED
[PASS] 5. Gears (model-matrix derivative oracle)
       Target:   all 4 gears err < 1e-4 u/s
       Measured: maxErr=1.55e-5 | ctrl(flipped) maxErr=3.214
       Control:  CONTROL_FAILED_AS_EXPECTED
[PASS] 6. Terminal velocity (unclamped drag)
       Target:   relErr < 1e-4 vs closed-form v_t
       Measured: maxRel=9.17e-15 (F:10.11 T:12.72 B:19.36) | ctrl(2x)=0.293 ctrl(0.5x)=0.414
       Control:  CONTROL_FAILED_AS_EXPECTED
[PASS] 7. Network replication (60s AI-vs-AI)
       Target:   exact scent checksum + ant state within rounding
       Measured: csum=693c4ddf==693c4ddf, posErr=0.0050, evs=499 | ctrl(drop1) csumMatch=false
       Control:  CONTROL_FAILED_AS_EXPECTED
[PASS] 8. Determinism (120s AI-vs-AI)
       Target:   same seed => identical stateHash
       Measured: seed8008=a37068aa==a37068aa | ctrl(seed8009)=4ca071e6
       Control:  CONTROL_FAILED_AS_EXPECTED
[PASS] 9. Static scan (DOM/timer/Math.random free)
       Target:   0 forbidden tokens in ac-core
       Measured: hits=none | ctrl(injected) flagged=Math.random
       Control:  CONTROL_FAILED_AS_EXPECTED
==============================================================================
SUMMARY: 9/9 PASSED in 6768 ms
EXIT_CODE=0
```

Script syntax and offline-URI scan run on `ant_colosseum_v4.0.html`:

```text
Syntax OK: <script id="ac-core"> (80107 chars)
Syntax OK: <script id="ac-tests"> (18010 chars)
Syntax OK: <script id="ac-app"> (98913 chars)
External/network URIs found: [ 'stun:stun.l.google.com:19302' ]
```

---

## 3. Constants Table (`ACCore.CONSTANTS`)

### 3.1 Core Arena, Physics & Pheromone Grid

| Constant | Value | Units / Notes |
| --- | --- | --- |
| `VERSION` | `'4.0.0'` | Build identifier |
| `ARENA_R` | `27.6` | World units (watch dial radius) |
| `GRAVITY` | `32.0` | World units / s² |
| `FIXED_DT` | `1 / 60` (`0.016667`) | Seconds per fixed simulation tick |
| `DRAG_COEFF` | `1.15` | Aerodynamic drag coefficient |
| `TERMINAL_VEL_SCALE` | `14.0` | Multiplier in `v_t = 14 · sqrt(m / (A · C_d))` |
| `GRID_SIZE` | `65` | `65 × 65` cells (`0.849` world units/cell; exact center `(32, 32)`) |
| `EDGE` | `'reflect'` | Default arena grid boundary (`'reflect' \| 'absorb'`) |
| `KIND_TRAIL` | `0` | Trail pheromone channel index |
| `KIND_ALARM` | `1` | Alarm pheromone channel index |
| `DIFFUSION_D` | `0.45` | Diffusion rate (cells² / s) |
| `MAX_DIFFUSION_ALPHA` | `0.2` | Max explicit substep stability factor (`< 0.25`) |

### 3.2 Natural vs. Fantasy Mode Table

| Constant | `NATURAL` | `FANTASY` | Units / Notes |
| --- | --- | --- | --- |
| `trailHalfLife` | `10.0` | `16.0` | Seconds |
| `alarmHalfLife` | `6.0` | `10.0` | Seconds |
| `trailDepositRate` | `2.0` | `2.8` | Scent units / s while holding trail key |
| `alarmBurstAmount` | `6.5` | `10.0` | Total scent units per Natural recruit burst |
| `alarmBurstRadius` | `3.8` | `5.5` | World units |
| `damageAlarmAmount` | `2.2` | `3.2` | Alarm scent deposited on taking damage |
| `rallyScoutDeposit` | `18.0` | `24.0` | Trail scent units / s along rally scout path |
| `scentGlowGain` | `1.0` | `1.8` | Visual glow gain multiplier |
| `scentGlowAlpha` | `0.52` | `0.82` | Max visual overlay alpha |
| `glandRegen` | `11.0` | `16.0` | Gland resource / s |
| `speedMult` | `1.0` | `1.1` | Movement speed multiplier |
| `biteBonusDmg` | `0` | `5` | Flat bonus primary bite damage |
| `knockMult` | `1.0` | `1.25` | Knockback multiplier |

### 3.3 Nestmates, Rally & Recruitment

| Constant | Value | Units / Notes |
| --- | --- | --- |
| `NESTMATE_DEFAULT_COUNT` | `3` | Default nestmates per team |
| `NESTMATE_MIN_COUNT` | `2` | Minimum menu setting |
| `NESTMATE_MAX_COUNT` | `4` | Maximum menu setting |
| `NESTMATE_HP_MULT` | `0.45` | Nestmate HP fraction of species base HP |
| `NESTMATE_SCALE_MULT` | `0.72` | Nestmate 3D scale & radius multiplier |
| `NESTMATE_DMG_MULT` | `0.55` | Nestmate damage multiplier |
| `NESTMATE_SPEED_MULT` | `0.96` | Nestmate base movement speed multiplier |
| `NESTMATE_CONTACT_RADIUS` | `4.5` | Max radius within which nestmates detect enemies |
| `NESTMATE_ANTENNA_DIST` | `1.85` | Antenna sample distance from ant center (world units) |
| `NESTMATE_ANTENNA_ANGLE` | `0.58` | Front-left / front-right antenna offset (radians) |
| `NESTMATE_REAR_ANGLE` | `1.85` | Rear-left / rear-right antenna offset (radians) |
| `NESTMATE_SCENT_THRESHOLD` | `1e-4` | Minimum combined scent to engage trail-following |
| `NESTMATE_ALARM_THRESHOLD` | `0.08` | Minimum alarm scent to trigger aggressive state |
| `NESTMATE_AGGRESSIVE_DURATION` | `6.0` | Seconds of aggressive state after sensing alarm |
| `NESTMATE_AGGRESSIVE_SPEED_MULT` | `1.22` | Speed multiplier while aggressive |
| `NESTMATE_ALARM_WEIGHT` | `1.5` | Weight of alarm scent relative to trail scent |
| `RALLY_DEFAULT_DIST` | `12.0` | Distance ahead of player for key-triggered rally point |
| `RALLY_SCOUT_DURATION` | `2.2` | Seconds for virtual scout to walk to rally marker |
| `RALLY_MARKER_LIFETIME` | `14.0` | Seconds rally marker remains visible |
| `RECRUIT_COOLDOWN` | `5.0` | Seconds between recruitment activations |
| `RECRUIT_GLAND_COST` | `18.0` | Gland cost per recruitment activation |

### 3.4 Fantasy Recruitment Patterns (`CONSTANTS.FANTASY_RECRUIT`)

| Species | Style | Geometry | Trail Amt | Alarm Amt |
| --- | --- | --- | --- | --- |
| `trapjaw` | `ring` | `radius = 6.2`, 12 samples | `3.5` | `11.0` |
| `bullet` | `core` | `radius = 4.5`, 9 samples + center | `2.5` | `14.0` |
| `wood` | `cone` | `length = 10.5`, 3 rays × 6 steps, `spread = 0.42` | `4.5` | `9.5` |
| `leafcutter` | `lane` | `length = 9.5`, `width = 2.4`, 7 × 3 grid | `6.0` | `8.5` |
| `fire` | `rings` | `radius1 = 3.2`, `radius2 = 6.8`, 10 samples each | `3.0` | `12.0` |
| `army` | `lance` | `length = 12.5`, 9 steps forward | `6.5` | `10.5` |

---

## 4. What Could Not Be Tested / Verified Headlessly

- **Live browser runtime (WebGL rendering, shader error banner UI, Web Audio synth, 2D minimap click-to-rally, split-screen dual viewports, 1st/3rd person camera, gamepad, touch pad, and live WebRTC / `BroadcastChannel` peer sessions):** This environment has Node (`v18.20.4`) without a headless Chromium/Playwright browser runner. All three `<script>` blocks (`ac-core`, `ac-tests`, `ac-app`) were syntax-checked in Node, and all 9 simulation/physics/network/determinism/static-scan tests and their controls were executed headlessly against `ac-core` extracted directly from `ant_colosseum_v4.0.html`. Interactive WebGL, audio, input, and browser P2P transport behavior are implemented in `<script id="ac-app">` but were not exercised in a live browser here.
