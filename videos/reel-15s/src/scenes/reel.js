// NEWSITE 15 s reel. Every frame depends only on t and src/beats.json (no clocks, seeded noise).
let B, CUE, GRAIN;
const PURPLE = '#6B46C1', BLUE = '#3B5BDB', DEEP = '#120A2A', WHITE = '#FFFFFF', LILAC = '#C9B8FF';

export async function init() {
  B = await (await fetch(new URL('../beats.json', import.meta.url))).json();
  CUE = Object.fromEntries(B.cues.map(c => [c.id, c.t]));
  for (const w of [300, 500, 900]) await document.fonts.load(`${w} 100px Rubik`, 'אבג abc ₪ ✓');
  // Seeded grain tile, built once.
  GRAIN = document.createElement('canvas'); GRAIN.width = GRAIN.height = 256;
  const g = GRAIN.getContext('2d'), img = g.createImageData(256, 256);
  let s = 1337; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < img.data.length; i += 4) { const v = rnd() * 255; img.data[i] = img.data[i+1] = img.data[i+2] = v; img.data[i+3] = 255; }
  g.putImageData(img, 0, 0);
}

/* ---------- helpers ---------- */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const prog = (t, start, dur) => clamp((t - start) / dur);
const outCubic = u => 1 - (1 - u) ** 3;
const outExpo = u => u >= 1 ? 1 : 1 - 2 ** (-10 * u);
const inCubic = u => u ** 3;
const outBack = (u, k = 1.7) => 1 + (k + 1) * (u - 1) ** 3 + k * (u - 1) ** 2;
const lerp = (a, b, u) => a + (b - a) * u;
const font = (w, px) => `${w} ${px}px Rubik`;

function text(ctx, str, x, y, { w = 900, px = 100, fill = WHITE, alpha = 1, glow = 0, glowColor = PURPLE, grad = null, align = 'center', track = 0 } = {}) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha; ctx.font = font(w, px); ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
  if (track) ctx.letterSpacing = `${track}px`;
  let f = fill;
  if (grad) { const m = ctx.measureText(str).width; const lg = ctx.createLinearGradient(x - m / 2, y - px / 2, x + m / 2, y + px / 2); grad.forEach((c, i) => lg.addColorStop(i / (grad.length - 1), c)); f = lg; }
  if (glow) { ctx.shadowColor = glowColor; ctx.shadowBlur = glow; }
  ctx.fillStyle = f; ctx.fillText(str, x, y);
  if (glow) { ctx.shadowBlur = 0; ctx.fillText(str, x, y); }
  ctx.restore();
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

function background(ctx, t, W, H) {
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, DEEP); bg.addColorStop(1, '#22114F');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const blob = (x, y, r, c, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; };
  blob(W * (0.25 + 0.08 * Math.sin(t * 0.7)), H * (0.3 + 0.05 * Math.cos(t * 0.5)), 900, PURPLE, 0.55);
  blob(W * (0.8 + 0.06 * Math.cos(t * 0.6)), H * (0.72 + 0.05 * Math.sin(t * 0.8)), 850, BLUE, 0.45);
}
function grain(ctx, t, W, H) {
  const f = Math.round(t * 30); ctx.save(); ctx.globalAlpha = 0.05; ctx.globalCompositeOperation = 'overlay';
  const ox = (f * 97) % 256, oy = (f * 61) % 256;
  ctx.translate(-ox, -oy); ctx.fillStyle = ctx.createPattern(GRAIN, 'repeat'); ctx.fillRect(0, 0, W + 256, H + 256); ctx.restore();
}
// Whip transition: content slides up with a short blur-like smear around scene cuts.
function whip(ctx, t, cut, H) { const u = (t - cut) / 0.18; if (u > -1 && u < 0) ctx.translate(0, -H * 0.18 * inCubic(u + 1)); else if (u >= 0 && u < 1) ctx.translate(0, H * 0.18 * (1 - outExpo(u))); }

/* ---------- scenes ---------- */
function hook(ctx, t, W) {
  const a = prog(t, CUE.hook_line, 0.3);
  text(ctx, 'יש לך עסק', W / 2, 760 + 24 * (1 - outCubic(a)), { w: 300, px: 92, alpha: outCubic(a) });
  const s = prog(t, CUE.hook_slam, 0.32);
  if (s > 0) {
    const sc = lerp(2.4, 1, outBack(s, 1.4)), sq = 1 + 0.08 * Math.sin(Math.PI * clamp((t - CUE.hook_slam - 0.32) / 0.2));
    ctx.save(); ctx.translate(W / 2, 960); ctx.scale(sc * sq, sc / sq);
    text(ctx, 'בלי אתר?', 0, 0, { px: 210, grad: [WHITE, LILAC, '#9FB8FF'], glow: 40, alpha: clamp(s * 3) });
    ctx.restore();
  }
}

function problem(ctx, t, W) {
  const a = prog(t, 2.62, 0.3);
  text(ctx, 'בדרך כלל אתר זה…', W / 2, 700, { w: 300, px: 64, alpha: outCubic(a), fill: LILAC });
  const words = [['יקר.', 'prob1', 'strike1'], ['מסובך.', 'prob2', 'strike2'], ['בלי תמיכה.', 'prob3', 'strike3']];
  words.forEach(([wd, inId, stId], i) => {
    const next = words[i + 1] ? CUE[words[i + 1][1]] : 5.6;
    if (t < CUE[inId] || t >= next) return;
    const u = prog(t, CUE[inId], 0.26);
    ctx.save(); ctx.translate(W / 2, 960); const sc = lerp(1.5, 1, outBack(u, 1.2)); ctx.scale(sc, sc);
    text(ctx, wd, 0, 0, { px: 170, alpha: clamp(u * 2.5), glow: 24 });
    const k = prog(t, CUE[stId], 0.22);
    if (k > 0) {
      ctx.font = font(900, 170); const m = ctx.measureText(wd).width + 40;
      ctx.rotate(-0.06); ctx.strokeStyle = '#FF6B8A'; ctx.lineWidth = 16; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(m / 2, 0); ctx.lineTo(m / 2 - m * outCubic(k), 0); ctx.stroke();
    }
    ctx.restore();
  });
}

function siteCard(ctx, t, x, y, w, h) {
  const u = outExpo(prog(t, CUE.card_in, 0.6));
  if (u <= 0) return;
  ctx.save();
  ctx.translate(x, y + 300 * (1 - u));
  ctx.transform(1, -0.06 * (1 - u), 0.04 * (1 - u), 1, 0, 0);
  ctx.globalAlpha = u;
  ctx.shadowColor = 'rgba(10,0,40,.55)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 30;
  rr(ctx, -w / 2, -h / 2, w, h, 36); ctx.fillStyle = WHITE; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.save(); rr(ctx, -w / 2, -h / 2, w, h, 36); ctx.clip();
  const L = -w / 2, T = -h / 2;
  const el = i => outCubic(prog(t, CUE.card_in + 0.25 + i * 0.09, 0.3));
  // browser bar
  ctx.fillStyle = '#EEE9FB'; ctx.fillRect(L, T, w, 64);
  ['#FF8A8A', '#FFD27A', '#7FE0A0'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(L + 40 + i * 30, T + 32, 9, 0, 7); ctx.fill(); });
  // nav
  ctx.globalAlpha = el(0); ctx.fillStyle = PURPLE; rr(ctx, L + w - 150, T + 96, 110, 26, 13); ctx.fill();
  ctx.fillStyle = '#D9D2F2'; [0, 1, 2].forEach(i => { rr(ctx, L + 40 + i * 90, T + 100, 70, 18, 9); ctx.fill(); });
  // hero
  ctx.globalAlpha = el(1); const hg = ctx.createLinearGradient(L, T + 150, L + w, T + 420); hg.addColorStop(0, PURPLE); hg.addColorStop(1, BLUE);
  ctx.fillStyle = hg; rr(ctx, L + 32, T + 150, w - 64, 260, 24); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.95)'; rr(ctx, L + w - 72 - 260, T + 200, 260, 30, 15); ctx.fill(); rr(ctx, L + w - 72 - 190, T + 246, 190, 22, 11); ctx.fill();
  ctx.fillStyle = WHITE; rr(ctx, L + w - 72 - 150, T + 320, 150, 52, 26); ctx.fill();
  // content rows
  ctx.globalAlpha = el(2); ctx.fillStyle = '#ECE8F8';
  [0, 1, 2].forEach(i => { rr(ctx, L + 32 + i * ((w - 64 - 40) / 3 + 20), T + 440, (w - 64 - 40) / 3, 150, 18); ctx.fill(); });
  ctx.globalAlpha = el(3); ctx.fillStyle = '#E2DCF5';
  [0, 1].forEach(i => { rr(ctx, L + w - 32 - (w - 64) * (i ? 0.62 : 0.85), T + 620 + i * 38, (w - 64) * (i ? 0.62 : 0.85), 20, 10); ctx.fill(); });
  ctx.restore(); ctx.restore();
}

function chip(ctx, t, cueT, label, x, y) {
  const u = prog(t, cueT, 0.3); if (u <= 0) return;
  const sc = outBack(u, 2.2);
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
  rr(ctx, -150, -46, 300, 92, 46); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(201,184,255,.85)'; ctx.stroke();
  text(ctx, label, 18, 2, { w: 500, px: 46 });
  ctx.fillStyle = '#7CF0B0'; ctx.beginPath(); ctx.arc(-102, 0, 22, 0, 7); ctx.fill();
  ctx.strokeStyle = DEEP; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-112, 1); ctx.lineTo(-104, 9); ctx.lineTo(-91, -8); ctx.stroke();
  ctx.restore();
}

function solution(ctx, t, W) {
  const a = prog(t, CUE.sol_title, 0.3);
  text(ctx, 'הכול כלול.', W / 2, 400 + 30 * (1 - outCubic(a)), { px: 120, alpha: outCubic(a), glow: 30 });
  // gentle push on hold
  const push = 1 + 0.02 * clamp((t - 7) / 2.8);
  ctx.save(); ctx.translate(W / 2, 880); ctx.scale(push, push); ctx.translate(-W / 2, -880);
  siteCard(ctx, t, W / 2, 880, 560, 720);
  ctx.restore();
  chip(ctx, t, CUE.chip1, 'עיצוב', 720, 1330);
  chip(ctx, t, CUE.chip2, 'דומיין', 360, 1330);
  chip(ctx, t, CUE.chip3, 'אחסון', 720, 1440);
  chip(ctx, t, CUE.chip4, 'SEO', 360, 1440);
}

function price(ctx, t, W) {
  const a = prog(t, 9.85, 0.3);
  text(ctx, 'כל זה ב-', W / 2, 690, { w: 300, px: 80, alpha: outCubic(a), fill: LILAC });
  const r = prog(t, CUE.count_start, CUE.price_land - CUE.count_start);
  if (t >= CUE.count_start) {
    const n = Math.round(299 * outCubic(r));
    const land = prog(t, CUE.price_land, 0.25), pop = 1 + 0.12 * Math.sin(Math.PI * land);
    ctx.save(); ctx.translate(W / 2, 960); ctx.scale(pop, pop);
    ctx.font = font(900, 330); const nw = ctx.measureText(String(n)).width;
    const gw = nw + 190, x0 = -gw / 2 + nw / 2; // centre number+₪ as one group
    text(ctx, String(n), x0, 0, { px: 330, grad: [WHITE, LILAC, '#9FB8FF'], glow: land > 0 ? 50 : 20, align: 'center' });
    text(ctx, '₪', x0 + nw / 2 + 115, 20, { px: 170, fill: LILAC, align: 'center' });
    ctx.restore();
  }
  const s = prog(t, CUE.price_sub, 0.35);
  text(ctx, 'לחודש · בלי חוזה', W / 2, 1170 + 20 * (1 - outCubic(s)), { w: 500, px: 72, alpha: outCubic(s) });
}

function cta(ctx, t, W) {
  const l = prog(t, CUE.logo, 0.5);
  text(ctx, 'NEWSITE', W / 2, 760, { px: 150, alpha: outCubic(l), track: lerp(60, 4, outExpo(l)), glow: 40 });
  const sub = prog(t, CUE.logo + 0.25, 0.35);
  text(ctx, 'אתר מקצועי לעסק שלך', W / 2, 890, { w: 300, px: 64, alpha: outCubic(sub), fill: LILAC });
  const b = prog(t, CUE.cta_btn, 0.35);
  if (b > 0) {
    const sc = outBack(b, 2), breathe = 1 + 0.025 * Math.sin((t - CUE.cta_btn) * 5) * clamp((t - CUE.cta_btn - 0.4) * 2);
    ctx.save(); ctx.translate(W / 2, 1100); ctx.scale(sc * breathe, sc * breathe);
    ctx.shadowColor = 'rgba(167,139,250,.8)'; ctx.shadowBlur = 50;
    rr(ctx, -380, -82, 760, 164, 82); ctx.fillStyle = WHITE; ctx.fill(); ctx.shadowBlur = 0;
    text(ctx, 'דברו איתנו בוואטסאפ', 0, 4, { px: 64, fill: PURPLE });
    ctx.restore();
  }
  const f = prog(t, CUE.cta_btn + 0.35, 0.4);
  text(ctx, 'עיצוב · דומיין · אחסון · SEO', W / 2, 1290, { w: 300, px: 40, alpha: outCubic(f) * 0.9 });
}

export function draw(ctx, t, { W, H }) {
  background(ctx, t, W, H);
  const S = B.scenes; const cuts = [S.problem[0], S.solution[0], S.price[0], S.cta[0]];
  ctx.save();
  for (const c of cuts) whip(ctx, t, c, H);
  if (t < S.hook[1]) hook(ctx, t, W);
  else if (t < S.problem[1]) problem(ctx, t, W);
  else if (t < S.solution[1]) solution(ctx, t, W);
  else if (t < S.price[1]) price(ctx, t, W);
  else cta(ctx, t, W);
  ctx.restore();
  grain(ctx, t, W, H);
}
