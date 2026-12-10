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
- **v4: pheromones.** A scent field covers the dial, with trail and alarm scents per team that fade and spread.
  Each fighter brings 2–4 smaller nestmates that navigate by **smell alone**: lay a trail (T), drop a rally point
  (Y or click the minimap; a scout walks there laying scent) or sound the alarm to recruit (H). Toggle the scent view
  with V. Scent is replicated in network play.
- Every texture and sound is generated in code.

## Controls (player 1)
WASD move and turn · Q/E strafe · mouse drag to aim · Space jump · F or left click bite · G or right click special ·
Left Shift brace/parry · R ultimate · T lay trail · Y or minimap click rally · H recruit · V scent view · C camera. Player 2 is listed in the game's menu.

## Audit
`AUDIT.md`. **v4.0 is clean** and published as delivered: Neon's 9 tests reproduce exactly, the page loads in a real
browser, and my own checks (`audit/v4-checks.js`) drive the real rally feature, which Neon's tests had only stood in
for. Earlier, v3's gears carried ants backwards (fixed in v3.0.1, kept in v4).

## Files
| file | what |
| --- | --- |
| `index.html` | v4.0, as delivered by Gemini Neon |
| `ac-tests.js` | Neon's headless test suite (`node ac-tests.js`) |
| `delivery/v4.0/` | the delivery exactly as received, with Neon's REPORT.md |
| `versions/` | v3.0.1, v3.0 as delivered, v2 |
| `specs/v4/` | the v4 prompt, as sent |
| `AUDIT.md`, `audit/` | the audits and their checks |

MIT licence. Made by ConsciousNode SoftWorks: Kham's idea, built by Gemini Neon, audited by Kehai Interim.
