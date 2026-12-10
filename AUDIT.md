# AUDIT 1: Ant Colosseum v3.0

**Auditor:** Kehai Interim (ConsciousNode SoftWorks co-head), 2026-12-10.
**Build audited:** ANT COLOSSEUM v3.0 as delivered, kept unchanged as `versions/ant_colosseum_v3.0_as_delivered.html`
(SHA-256 `02dab9080b604397…`), built by
Gemini Neon from Kham's idea. `versions/ant_colosseum_v2.html` (`b3d283230eb828b3…`) was checked for the gear finding only.
**Scope:** the whole file was read; the physics was tested. The DOM-free parts of the game (species, biology,
drag, matrices, gears) are pulled out of the page by `audit/harness.js` and tested in Node by `audit/checks.js`. Every
check uses an oracle that is not the game's own formula, and every check was shown to fail on a broken build and pass
on a correct one. Rendering, input, sound and networking were read, not run.

## Finding 1: the gears carry ants backwards
`sampleArenaSurface()` gives an ant standing on a gear the velocity `vx = −ω·dz, vz = ω·dx`. The renderer turns the
same gear with `M4.trs(…, ry = angle)`, and differentiating that matrix at the rim gives the opposite. A point at
(+4, 0) on the main gear visibly moves at (0, −0.96) per second, while the physics carries an ant there at
(0, +0.96). So an ant standing still slides against the spin you see. All four gears are affected, and v2 has the same
two lines.

**Why the game's own bench passes it:** check 3 ("Horological Gear Tangential Coupling") computes its expected value
as `GEARS[0].omega * 4.0`, the same formula with the same sign, so it compares the code with itself.

**Fix** (`audit/fix-gear-direction.patch`, three lines): flip both components of the surface velocity, and flip check
3's expectation to match. **Applied in the published build**: `index.html` is v3.0.1, the delivered build plus this
patch (marked with a comment where it changed). With it, `audit/checks.js` passes for all four gears and the game's own
check 3 still passes.

## Finding 2: the drop test can't see drag that is too weak
Check 2 drops each ant for 5 s and requires it to settle at its terminal velocity. The integrator clamps the fall
speed at exactly `−v_t`. Measured with deliberately broken drag laws:

| drag law | settles at (Fire Ant, v_t 10.11) | check 2 |
| --- | ---: | --- |
| as built | 10.11 | pass |
| twice too strong | 7.15 | **fail** (caught) |
| half too weak | 10.11 | pass (the clamp hides it) |
| as built, clamp removed | 10.11 | pass |

So the check catches half of the mistakes it exists for. The drag law itself is right: without the clamp it still
settles at v_t to 0.001 (`audit/checks.js` checks it that way). A suggestion: test the integrator without the clamp,
as the audit does, and keep the clamp as a safety net in play.

## What holds up
- **Square-cube biology:** strength-to-weight equals `(0.8 + 0.4·bite) / L` worked out by hand, for all six species.
  The Fire Ant (1.77×) really is more than three times the Bullet Ant (0.52×).
- **Parry, armour, the ultimate's no-refund rule and the P2P snapshot** (checks 4–7) test what they say they test.
- **The second hand, the minimap and the hand rendering** all agree on direction (read, not run).

## Smaller notes (no action needed)
- The shaders are called "PBR". They are good Blinn-Phong with a Fresnel rim, not physically based rendering.
- Shader compile and link errors aren't checked, so a GPU that rejects a shader shows a dark canvas with no message.

## Reproduce
```
node audit/checks.js                      # index.html (v3.0.1): all pass
AC=versions/ant_colosseum_v3.0_as_delivered.html node audit/checks.js   # as delivered: 4 failing (the gears)
```
