// Minimal deterministic player: draws frame t on request. Used by tools/render.mjs.
import { W, H } from './data.js';
import { init, draw } from './scenes/reel.js';

const c = document.getElementById('c');
c.width = W; c.height = H;
const ctx = c.getContext('2d');
window.renderFrame = t => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); draw(ctx, t, { W, H }); };
init().then(() => { window.renderFrame(0); window.ready = true; });
