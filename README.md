# Ant Colosseum

Ants fight in an arena built inside a brass pocket watch. Spinning gears are the platforms, the second hand sweeps
the floor, and ruby jewel bearings stand like pillars. It all happens in **one HTML file**, with no downloads, no
server and no dependencies, and it works offline.

**▶ Play:** https://consciousnode.github.io/Ant-Colosseum/ (once GitHub Pages is switched on for this repo)

## The game
- **Six real ant species**, each with its own four-stage campaign: Trap-Jaw, Bullet, Wood, Leafcutter Major, Fire and
  Army Ant. Their stats come from biology. The square-cube law makes the tiny Fire Ant the strongest for its weight,
  and heavier ants fall faster.
- **Two rule sets:** Natural (abilities from real ant biology: spring-loaded jaws, formic acid, venom) and Fantasy
  (the same ants, zazzed up).
- **Combat** with bites, species specials, a brace with a perfect-parry window, and an Overdrive ultimate.
- **1st or 3rd person**, a pocket-watch minimap, gamepad support, and touch controls.
- **Modes:** campaign, skirmish (up to a 4-ant royal rumble), 2-player split-screen, and serverless P2P play over
  WebRTC (or between two tabs on one computer).
- Every texture and sound is generated in code.

## Controls (player 1)
WASD move and turn · Q/E strafe · mouse drag to aim · Space jump · F or left click bite · G or right click special ·
Left Shift brace/parry · R ultimate · C camera. Player 2 is listed in the game's menu.

## Audit
`AUDIT.md`: the main finding is that **the gears carry ants backwards**. The physics moves an ant the opposite way
from the visible spin, on all four gears (in v2 too), and the game's own bench can't see it because it checks the
code against itself. The published build (`index.html`, **v3.0.1**) carries the three-line fix, marked in the code; the
build as delivered is kept in `versions/` for honesty. Also: the drop test catches drag that's too strong but not too weak. The square-cube biology checks out by hand.

## Files
| file | what |
| --- | --- |
| `index.html` | v3.0.1: v3.0 plus the audit's gear fix |
| `versions/` | v3.0 as delivered, and v2 |
| `AUDIT.md`, `audit/` | the audit and its checks (`node audit/checks.js`) |

MIT licence. Made by ConsciousNode SoftWorks: Kham's idea, built by Gemini Neon, audited by Kehai Interim.
