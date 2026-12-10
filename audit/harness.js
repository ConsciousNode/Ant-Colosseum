// Provenance: Ant Colosseum audit harness (Kehai Interim, 2026-12-10, MIT). Pulls the DOM-free parts of the game out of ../index.html (or $AC).
// Extract the pure parts of Ant Colosseum v3 (no DOM): utilities, species/biology, drag integrator, M4, gears/surface.
const fs=require('fs'); const h=fs.readFileSync(process.env.AC || __dirname + '/../index.html','utf8');
const js=h.slice(h.indexOf("<script>")+8, h.lastIndexOf("</script>"));
const cut=(a,b)=>js.slice(js.indexOf(a), js.indexOf(b));
const src=[cut('function clamp','function copyText'), js.slice(js.indexOf('const SPECIES'), js.indexOf('function getSpecies')), cut('function getSpecies','/* ═══════════════════════════════════════════════════════════════════════════\n   3.'),
  cut('const M4 =','// Procedural 2D Canvas'), cut('const ARENA_R','/* ═══════════════════════════════════════════════════════════════════════════\n   6.')].join('\n');
module.exports = new Function(src.replace('const DustMotes','var DustMotes')+'\nreturn {clamp,lerp,wrapAngle,SPECIES,getSpecies,computeAntBiology,integrateVerticalDrag,M4,GEARS,sampleArenaSurface,WATCH_HANDS,ARENA_R};')();
