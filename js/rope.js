/* 「七星」在牌桌上的指示：商套的套索。发动时绳圈在她头上甩一圈，飞过去落在目标的牌上；打中就收紧，写“套中了”，被闪开就从牌上滑下去，再追一张就换一根颜色不同的绳子。
   手机上不飞，绳圈直接落下来。和 js/sword.js 一样只听对局事件、只读座位的位置，不改结算，也不让对局多等 */
(function (root) {
'use strict';
const CD = root.CD, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, SEVEN = CD.HEROES.shangtao.skills.find(s => s.id === 'sevenstars').n;
const TAU = Math.PI * 2, GOLD = ['#f0b44a', '#3a2205'], RED = ['#f0593a', '#fff3e4'], BLUE = ['#5cb8ea', '#07202a'], GREY = ['#8fa3a8', '#10262b'], ROPES = [GOLD, RED, BLUE], DARK = '#1c0d06', lerp = (a, b, t) => a + (b - a) * t, io = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, out = t => 1 - (1 - t) ** 3;
let cv = null, x = null, W = 0, H = 0, K = 1, raf = 0;
/* st：p 谁发动的，t 目标，k 第几根绳（从 0 数），wait 这一根还没见分晓，o 现在这个绳圈，word 目标头上的牌子，n 队里几个动作，q0 排着队的动作 */
let st = null;

const wide = () => W > 820, sz = (a, b) => wide() ? a : b, box = p => st.seat(p).getBoundingClientRect(), mid = b => b.left + b.width / 2;
/* 一段动作。后面还有动作排着时快进，不落在对局后面；牌桌已经收掉就停在半路 */
const tick = (ms, f) => { const me = st; if (!me) return new Promise(() => {}); if (calm) { f(1); return Promise.resolve(); } const d = ms * me.rate() * (me.n > 1 ? .5 : 1), t0 = performance.now(); return new Promise(r => { const go = now => { if (st !== me) return; const t = Math.max(0, Math.min(1, (now - t0) / d)); f(t); if (t < 1) requestAnimationFrame(go); else r(); }; requestAnimationFrame(go); }); };
const queue = f => { const me = st; me.n++; me.q0 = me.q0.then(() => st === me ? f() : null).then(() => { me.n--; }); }, snd = (k, x) => CD.AUDIO.fx(k, x, st.rate());
/* 绳圈套在牌上时的位置和大小：u 是从牌顶往下多少，w 是比牌宽多少 */
const worn = (p, u, w) => { const b = box(p); return {x: mid(b), y: b.top + b.height * u, rx: b.width * w, ry: b.width * sz(.13, .15)}; };
const LOW = () => sz(.38, .3); // 停在画像上，不盖住下面的名字、体力和手牌数
const above = p => { const b = box(p); return {x: mid(b), y: b.top - sz(4, 2), rx: sz(58, 20), ry: sz(19, 7)}; };

function toss(k) {
  const {p, t} = st; queue(async () => {
    st.k = k; st.c = ROPES[k]; const o = st.o = {...above(p), al: 0, on: false, tail: 0, r: 0, turn: 0}; st.word = null; snd('supreme-draw', o.x);
    if (wide()) {
      await tick(k ? 200 : 420, e => { Object.assign(o, above(p)); o.al = Math.min(1, e * 4); o.turn = e * TAU * (k ? 1 : 2); o.r = Math.sin(o.turn) * .16; o.rx *= .6 + .4 * out(e); o.ry *= .6 + .4 * out(e); });
      const a = {...o}; snd('supreme-fly', a.x); await tick(430, e => { const z = worn(t, .02, .66), u = io(e), h = Math.sin(u * Math.PI); o.px = o.x; o.py = o.y; o.x = lerp(a.x, z.x, u); o.y = lerp(a.y, z.y, u) - h * 70; o.rx = lerp(a.rx, z.rx, u); o.ry = lerp(a.ry, z.ry, u); o.r = h * .3 * Math.sign(z.x - a.x || 1); o.tail = h; o.dir = Math.atan2(a.y - z.y, a.x - z.x); }); o.r = o.tail = 0;
    }
    o.on = true; await tick(sz(200, 260), e => { Object.assign(o, worn(t, lerp(wide() ? .02 : -.1, LOW(), io(e)), .6)); o.al = Math.max(o.al, Math.min(1, e * 3)); }); o.at = [LOW(), .6];
  });
}
function caught() { const t = st.t; queue(async () => { const o = st.o; if (o) { snd('supreme-hit', o.x); await tick(260, e => { o.at = [LOW(), .6 - .065 * out(e) + Math.sin(e * 22) * .012 * (1 - e)]; }); o.at = [LOW(), .535]; o.tight = true; } await say(t, '套中了', st.c); }); }
function slip(s) { const t = st.t; queue(async () => { const o = st.o; if (o) { snd('supreme-miss', o.x); o.at = null; void say(t, s, GREY); await tick(420, e => { Object.assign(o, worn(t, lerp(LOW(), 1.03, e * e), .6 + .08 * e)); o.al = 1 - Math.max(0, e - .55) / .45; }); if (st.o === o) st.o = null; } }); }
const say = (p, s, c) => { const w = st.word = {p, s, c, a: 0}; return tick(220, e => { w.a = e; }); };
function finish() { if (st.over) return; st.over = true; queue(async () => { await tick(700, () => {}); await tick(320, e => { st.al = 1 - e; }); stop(); }); }

/* ---------- 每帧 ---------- */
function frame() {
  raf = requestAnimationFrame(frame); x.setTransform(K, 0, 0, K, 0, 0); x.clearRect(0, 0, W, H); x.globalAlpha = 1; const o = st.o, w = st.word;
  if (!st.over) ring(st.p, GOLD[0], .9); if (o?.on || w) ring(st.t, (w ? w.c : st.c)[0], 1);
  if (o) { if (o.at) Object.assign(o, worn(st.t, ...o.at)); loop(o); } if (w) sign(w);
}
/* 一段绳子：深色描边、绳子本色、斜的亮纹 */
function cord(path, c, f) { x.lineCap = 'butt'; for (const [s, w, d] of [[DARK, f + 3, []], [c, f, []], ['#fff8', f * .5, [f * .55, f * .8]]]) { x.strokeStyle = s; x.lineWidth = w; x.setLineDash(d); x.beginPath(); path(); x.stroke(); } x.setLineDash([]); }
function loop(o) {
  const c = st.c[0], f = sz(8, 4) * (o.tight ? 1.1 : 1); x.save(); x.globalAlpha = o.al * st.al; x.translate(o.x, o.y); x.rotate(o.r || 0); x.shadowColor = '#000a'; x.shadowBlur = 8;
  /* 套在牌上时只画前半圈，后半圈被牌挡住；两头伸出牌边，看着才像绕过去的 */
  cord(() => x.ellipse(0, 0, o.rx, o.ry, 0, o.on ? -.1 : 0, o.on ? Math.PI + .1 : TAU), c, f);
  const kx = o.on ? o.rx * .42 : Math.cos(o.turn || 0) * o.rx, ky = o.on ? o.ry * .9 : Math.sin(o.turn || 0) * o.ry, l = sz(28, 9);
  if (o.on) cord(() => { x.moveTo(kx, ky); x.quadraticCurveTo(kx + l * .15, ky + l * .5, kx + l * .05, ky + l); }, c, f * .8);
  else if (o.tail) { const d = o.dir - o.r, n = 150 * o.tail; cord(() => { x.moveTo(kx, ky); x.quadraticCurveTo(kx + Math.cos(d) * n * .5, ky + Math.sin(d) * n * .5 + 26 * o.tail, kx + Math.cos(d) * n, ky + Math.sin(d) * n); }, c, f * .8); }
  x.fillStyle = c; x.strokeStyle = DARK; x.lineWidth = 2; x.beginPath(); x.arc(kx, ky, f * .95, 0, TAU); x.fill(); x.stroke(); x.restore();
}
function ring(p, c, a) { const b = box(p); x.save(); x.globalAlpha = a * st.al; x.shadowColor = c; x.shadowBlur = 16; x.strokeStyle = c; x.lineWidth = sz(4, 3); x.beginPath(); x.roundRect(b.left - 2, b.top - 2, b.width + 4, b.height + 4, 12); x.stroke(); x.stroke(); x.restore(); }
function sign(t) { const b = box(t.p), f = sz(17, 12), e = 1 + (1 - out(t.a)) * .8; x.save(); x.globalAlpha = st.al * Math.min(1, t.a * 2); x.font = `600 ${f}px system-ui,"PingFang SC",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(t.s).width + f * 1.1, h = f * 1.6; x.translate(Math.max(w / 2 + 3, Math.min(W - w / 2 - 3, mid(b))), b.top - sz(11, 0)); x.scale(e, e); x.fillStyle = t.c[0]; x.strokeStyle = DARK; x.lineWidth = 2; x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, 5); x.fill(); x.stroke(); x.fillStyle = t.c[1]; x.fillText(t.s, 0, 1); x.restore(); }
function size() { W = innerWidth; H = innerHeight; K = Math.min(2, devicePixelRatio || 1); cv.width = W * K; cv.height = H * K; }

function stop() { if (!st) return; st = null; cancelAnimationFrame(raf); removeEventListener('resize', size); cv.remove(); }
function open(seat, rate) { if (!cv) { cv = document.createElement('canvas'); cv.id = 'rope'; cv.setAttribute('aria-hidden', 'true'); x = cv.getContext('2d'); } document.body.append(cv); st = {seat, rate, p: null, t: null, k: 0, c: GOLD, wait: false, o: null, word: null, over: false, al: 1, n: 0, q0: Promise.resolve()}; size(); addEventListener('resize', size); raf = requestAnimationFrame(frame); }
/* G 对局，e 事件，seat(p) 座位的元素，rate() 速度档 */
function ev(G, e, seat, rate) {
  if (e.t === 'over') return stop();
  if (e.t === 'skill' && e.n === SEVEN && e.ts && e.ts.length) { stop(); open(seat, rate); st.p = e.p; st.t = e.ts[0]; st.wait = true; toss(0); return; }
  if (!st) return; st.seat = seat; st.rate = rate;
  /* 追的那一张：引擎在用牌之前先报“第几张” */
  if (e.t === 'note' && e.n === SEVEN && e.p === st.p && !st.over) { st.wait = true; toss(Math.min(2, st.k0 = (st.k0 || 0) + 1)); return; }
  if (st.wait && e.p === st.t) { if (e.t === 'miss') { st.wait = false; slip('闪开了'); } else if (e.t === 'dmg' && !e.lose) { st.wait = false; caught(); } else if (e.t === 'block') { st.wait = false; slip('没套住'); } }
  if (/^(idle|turn|phase)$/.test(e.t)) { if (st.wait) { st.wait = false; slip('没套住'); } finish(); }
}
CD.ROPE = {ev, stop, get state() { return st; }};
})(window);
