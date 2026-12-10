# ANT COLOSSEUM v4.0: pheromones, nestmates and rally points

You are extending ANT COLOSSEUM v3.0.1 (attached as `ant_colosseum_v3.0.1.html`): a single-file, zero-dependency,
offline-first WebGL ant combat game set inside a brass pocket watch. Deliver **v4.0** as one HTML file in the same
spirit. No libraries, no CDNs, no network requests except the existing opt-in WebRTC STUN, and no external assets.

**Studio rules (ConsciousNode SoftWorks, "Xinu"):** one file, zero dependencies, works offline, and constraint is part
of the design. Keep everything from v3.0.1 that you aren't asked to change. Code you carry over from the attached file
is fine as-is. Code you adapt from any other source must carry a provenance comment naming where it came from.

## Attached
- `ant_colosseum_v3.0.1.html`: the current build. It includes an audit fix (search for `v3.0.1 patch`): the gears
  carry ants the way they visibly turn. **Keep that fix.** Don't revert it, and don't reintroduce the old sign.

## What to build

### 1. A DOM-free simulation core
Move the game's simulation (species data, biology, physics, gears and surface velocity, damage, pheromone field, AI
decisions, the RNG) into its own `<script id="ac-core">` block that **never touches `document`, `window`, WebGL,
audio or timers**. It must expose one object, `ACCore`, and also work when loaded in Node with
`vm.runInNewContext(source, { globalThis: {} })`. The rendering, input, sound and networking code calls into it. A
fixed seed must give a bit-identical simulation. Use your own seeded PRNG inside the core, never `Math.random`.

### 2. The pheromone field
Real ants coordinate with scent. Add a scent field over the watch face:
- A 2D grid (your choice of resolution, between 64×64 and 256×256, covering the arena) holding at least two scent
  kinds: **trail** (recruitment: "come this way") and **alarm** ("fight here"). Each team's scent is kept separately,
  so a team only reads its own.
- **Deposit:** an ant lays trail scent where it walks while the player holds a key (pick one, list it in the controls),
  and AI ants of the same team lay it per their behaviour. Alarm scent comes from an ability (below) and from taking
  damage.
- **Evaporation:** each kind decays with its own half-life, given in seconds in a constants table.
- **Diffusion:** scent spreads to neighbouring cells. Diffusion alone must neither create nor destroy scent; only
  deposits, evaporation and the arena edge change the total. The edge behaviour is a constant, `EDGE = 'reflect' |
  'absorb'` (your choice for play; the tests set it).
- **Visible:** a toggle shows trails as a faint glow on the dial and on the minimap, in each team's colour.
- **Natural vs Fantasy:** in Fantasy mode scent may glow brighter or last longer. Put every such difference in the
  constants table, not scattered through the code.

### 3. Nestmates that follow the scent
- In skirmish and campaign the player gets **nestmates**: 2 to 4 smaller AI ants of their own species (a menu
  setting), with lower HP.
- **Nestmates navigate only by sensing scent.** Each one reads the field at a few points around its head (for
  example a left and a right antenna sample) and turns toward the stronger side, like real ants. A nestmate may see
  enemies only within a short "contact" radius, for fighting. It may **not** read the player's position, a rally
  point's coordinates, or any enemy farther away than that radius. This rule is what test 4 checks.
- With no scent nearby, nestmates wander (seeded).
- Enemy teams get nestmates too, laying and following their own scent.

### 4. Rally points and recruitment
- **Rally point:** a key (or a click on the minimap) drops a rally marker. The game then lays a decaying trail from
  the player's current position to the marker, over a few seconds, like a scout walking it. Nestmates find the rally
  point *by following that trail*, never by being handed its coordinates.
- **Recruitment ability (Natural):** a burst of alarm scent around the player. Nestmates that sense it switch to
  aggressive behaviour for a while.
- **Fantasy variant:** each species gets a flashier version (your design), still working through the field.

### 5. Keep and fix
- Keep every v3.0.1 mode: campaign, skirmish, split-screen, WebRTC/BroadcastChannel play, 1st/3rd person, gamepad,
  touch. Nestmates and the pheromone field must work in all of them.
- **Networking:** the host stays authoritative. The guest must see the host's scent field. Send scent as *events*
  (deposits, with team, kind, position and amount) and apply them with the same core code, or send compressed
  snapshots. Either way, test 7 must pass.
- **Shaders:** check compile and link status. On failure, show the info log on screen instead of a silent dark canvas.

## Forbidden
- Nestmates reaching a rally point, the player or a distant enemy through any route other than the scent field
  (direct coordinates, a hidden target variable, a path computed from the marker).
- Bench checks whose "expected" value comes from the same formula as the code under test. Every expectation must come
  from an independent oracle: a closed-form result, a separate implementation, or a hand calculation written in the
  test.
- Clamps or special cases whose effect is to make a test pass.
- Precomputed outputs, hard-coded checksums, or branching on test names.
- `Math.random` inside `ac-core`.

## Tests (built into the page's Physics Bench, AND runnable headless in Node against `ac-core`)
Deliver `ac-tests.js`, a Node script that loads `ac-core` straight out of the HTML file and runs every test below.
Print PASS/FAIL per test and exit non-zero on any failure. The in-page bench runs the same test code. **Every test
has a control that must FAIL, and the run must show that it does.**

1. **Evaporation.** A single deposit with diffusion off. After t seconds the amount must match `A·2^(−t/h)` written in
   the test (to 1e-6 relative). Control: the same check with h doubled must fail.
2. **Diffusion conserves scent.** Random deposits, evaporation off, an arena edge that reflects, 1,000 steps: the
   total stays constant to 1e-9 relative. Control: a deliberately leaky edge must fail.
3. **Diffusion is symmetric.** A deposit in the centre spreads the same way in all four directions (mirror cells equal
   to 1e-12). Control: a biased step must fail.
4. **Nestmates follow scent, not secrets (perturbation test).** Seeded, 50 trials: draw a trail to a random goal and
   measure the fraction of nestmates arriving within radius r in T seconds (rate A). Run the same 50 with the field
   zeroed (rate Z: chance). Then run the same 50 with the trail **moved** to a different random goal. Pass if A ≥
   Z + 0.3, arrival at the new goal ≥ 0.8·A, and arrival at the old goal ≤ Z + 0.1. Print A, Z and both moved
   rates. Control: a nestmate given the old goal's coordinates directly must fail the moved-trail check.
5. **Gears.** An ant standing still on each gear must be carried the way the rendered gear turns. The oracle is the
   derivative of the renderer's own model matrix at the rim (a centred difference), not `sampleArenaSurface`'s
   formula. Control: flipping the surface-velocity sign must fail.
6. **Terminal velocity, without the clamp.** Integrate the drag law with no clamp: the speed must settle at the closed
   form `v_t`. Controls: drag twice too strong and twice too weak must **both** fail.
7. **Network replication.** Run two cores in the same process, a host and a guest. Feed the guest only what the
   network layer would send. After a 60-second seeded AI-vs-AI bout, the guest's scent field and ant states must
   match the host's: scent-field checksums equal, and the ant state the guest *received* (before any display
   smoothing) equal to the host's at the same tick, within the snapshot's rounding. Control: dropping one scent
   event must fail.
8. **Determinism.** The same seed, run twice, gives an identical state hash after 2 minutes of AI-vs-AI. Control:
   another seed gives a different hash.
9. **Static scan.** `ac-core`'s source contains none of `document`, `window`, `Math.random`, `requestAnimationFrame`,
   `performance`, `Date.now`. Control: the scan flags an injected `Math.random`.

## Report
Deliver `REPORT.md`:
- what was built;
- the full test output (the actual run, pasted, not retyped);
- a constants table;
- anything you couldn't do.

Describe nothing as working unless a test exercises it. Don't predict or characterise gameplay outcomes (for
example "nestmates make you stronger"): report the measurements.

If a requirement can't be met, or conflicts with another, say so in REPORT.md and leave it failing. Never change
emulator or VM accessors, I/O, consoles, test harnesses, or the auditor's scripts to make a check pass. An emulator
must never read or write a guest's private memory.
