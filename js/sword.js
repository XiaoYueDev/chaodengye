/* 「至尊」在牌桌上的指示：朱笔先把会轮到谁按次序连起来，一把剑沿着线挨个飞过去，命中盖一枚“批”字印，被闪开就绕回来再指着他。
   只听对局事件、只读座位的位置，不改结算，也不让对局多等。单人和联机都走 ui.js 的 onEv */
(function (root) {
'use strict';
const CD = root.CD, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, NAME = CD.HEROES.yuezongyan.skills.find(s => s.id === 'supreme').n;
const TAU = Math.PI * 2, RED = '#e0452c', PAPER = '#fff3dc', lerp = (a, b, t) => a + (b - a) * t, io = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, out = t => 1 - (1 - t) ** 3, R = (a, b) => a + Math.random() * (b - a);
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
let cv = null, x = null, W = 0, H = 0, K = 1, L = 100 /* 剑长 */, art = null, last = 0, raf = 0;
/* st 是正在演的这一次：p 谁发动，t 正指着谁，ps 次序，done 命中过的人，missed 这张被闪开了（或还没开始），s 剑，bits 碎纸，fl 闪光，marks 红印，deep 结算套了几层，q 排着队的动作，n 队里几个 */
let st = null;

/* 剑照岳宗砚立绘里兵器架上那几把画，剑尖朝右，尖在 (0,0) */
const SP = 700;
function sprite() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = SP + 200; c.height = 260; g.translate(SP + 100, 130);
  const P = (l, f) => { g.beginPath(); l.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.fillStyle = f; g.fill(); };
  g.shadowColor = '#ffb59a'; g.shadowBlur = 46; P([[0, 0], [-46, -19], [-500, -25], [-500, 25], [-46, 19]], '#eef6f6'); g.shadowBlur = 0;
  P([[0, 0], [-46, -19], [-500, -25], [-500, 0]], '#f7fdfc'); P([[0, 0], [-46, 19], [-500, 25], [-500, 0]], '#9dbcc4'); P([[-30, 0], [-500, -5], [-500, 5]], '#5f8792');
  g.strokeStyle = '#1b3038'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); for (const [a, b] of [[-500, -25], [-46, -19], [0, 0], [-46, 19], [-500, 25]]) g.lineTo(a, b); g.stroke();
  g.lineCap = 'round'; for (const [d, w] of [['#8a5a1c', 17], ['#e9bd62', 10]]) { g.strokeStyle = d; g.lineWidth = w; g.beginPath(); g.moveTo(-668, 0); g.bezierCurveTo(-710, 10, -712, 50, -690, 88); g.stroke(); } P([[-700, 80], [-680, 78], [-668, 122], [-714, 124]], '#e9bd62'); // 穗子
  g.fillStyle = '#5a2a22'; g.strokeStyle = '#1b1210'; g.lineWidth = 5; g.fillRect(-645, -14, 130, 28); g.strokeRect(-645, -14, 130, 28); g.strokeStyle = '#d9a648'; g.lineWidth = 6; for (let i = -632; i < -525; i += 21) { g.beginPath(); g.moveTo(i, -13); g.lineTo(i + 12, 13); g.stroke(); }
  const gold = g.createLinearGradient(0, -50, 0, 50); gold.addColorStop(0, '#ffe9a8'); gold.addColorStop(.5, '#dba544'); gold.addColorStop(1, '#8a5a1c'); g.strokeStyle = '#3a2208'; g.lineWidth = 5; g.fillStyle = gold; // 护手和剑首
  g.beginPath(); g.moveTo(-484, 0); g.quadraticCurveTo(-492, -30, -470, -54); g.quadraticCurveTo(-512, -56, -526, -20); g.lineTo(-526, 20); g.quadraticCurveTo(-512, 56, -470, 54); g.quadraticCurveTo(-492, 30, -484, 0); g.fill(); g.stroke(); g.beginPath(); g.arc(-658, 0, 21, 0, TAU); g.fill(); g.stroke(); return c;
}
const box = p => st.seat(p).getBoundingClientRect(), nameH = () => innerWidth > 820 ? 52 : 34;
/* 画像的正中，避开名字和体力 */
const face = p => { const b = box(p); return {b, x: b.left + b.width / 2, y: b.top + (b.height - nameH()) * .55}; };
/* 悬在目标上方，剑尖斜着指下来。电脑上最顶一排放平些，不挡上面的按钮 */
const poise = p => { const f = face(p), side = f.x > W / 2 ? 1 : -1, a = Math.PI / 2 + side * (f.b.top < L * 1.05 && innerWidth > 820 ? 1.12 : .5); return {a, side, f, x: f.x - Math.cos(a) * L * .26, y: f.y - Math.sin(a) * L * .26}; };
const home = p => { const b = box(p); return {x: b.left + b.width / 2, y: b.top - L * .1, a: -Math.PI / 2}; };

/* 一段动作。后面还有动作排着时快进，不落在对局后面；这一次已经收掉了就停在半路 */
const tick = (ms, f) => { const me = st; if (!me) return new Promise(() => {}); if (calm) { f(1); return Promise.resolve(); } const d = ms * me.rate() * (me.n > 1 ? .45 : 1), t0 = performance.now(); return new Promise(r => { const go = now => { if (st !== me) return; const t = Math.max(0, Math.min(1, (now - t0) / d)); f(t); if (t < 1) requestAnimationFrame(go); else r(); }; requestAnimationFrame(go); }); };
const snd = (k, x) => CD.AUDIO.fx(k, x, st.rate());
const queue = f => { const me = st; me.n++; me.q = me.q.then(() => st === me ? f() : null).then(() => { me.n--; }); };
/* 沿弧线飞：剑头跟着线转，快到时再摆成悬着的角度 */
function fly(to, ms, bend) {
  const s = st.s, a = {...s}, dx = to.x - a.x, dy = to.y - a.y, c = {x: (a.x + to.x) / 2 - dy * bend, y: Math.max(30, (a.y + to.y) / 2 + dx * bend)}; s.bob = false; s.tr = true;
  return tick(ms, t => { const e = io(t), u = 1 - e, h = Math.atan2(u * (c.y - a.y) + e * (to.y - c.y), u * (c.x - a.x) + e * (to.x - c.x)); s.x = u * u * a.x + 2 * u * e * c.x + e * e * to.x; s.y = u * u * a.y + 2 * u * e * c.y + e * e * to.y; s.a = t < .2 ? turn(a.a, h, t / .2) : t > .7 ? turn(h, to.a, (t - .7) / .3) : h; }).then(() => { s.bob = true; s.tr = false; });
}
async function aim(t) {
  const s = st.s, q = poise(t), d = Math.hypot(q.x - s.x, q.y - s.y), o = {...s}; if (d > L * .6) { snd('supreme-fly', s.x); return fly(q, Math.min(620, 380 + d * .35), q.x > s.x ? -.2 : .2); }
  s.bob = false; await tick(420, e => { const u = Math.sin(e * Math.PI) * L * .55; s.a = turn(o.a, q.a, e); s.x = lerp(o.x, q.x, e) - Math.cos(q.a) * u; s.y = lerp(o.y, q.y, e) - Math.sin(q.a) * u; }); s.bob = true; // 还是这个人：往后一收，再指上去
}
async function hit(t) {
  const me = st, s = st.s, q = poise(t), f = q.f, c = Math.cos(q.a), d = Math.sin(q.a), o = {...s}; s.bob = false; s.tr = true;
  await tick(70, e => { s.x = o.x - c * L * .2 * out(e); s.y = o.y - d * L * .2 * out(e); }); const b = {...s}; await tick(90, e => { s.x = lerp(b.x, f.x + c * L * .2, e * e); s.y = lerp(b.y, f.y + d * L * .2, e * e); }); s.tr = false; snd('supreme-hit', f.x);
  me.marks.push({p: t, t: performance.now() / 1000 + .12}); if (!calm) { me.fl.push({x: f.x, y: f.y, t: 0}); for (let i = 0; i < 14; i++) { const a = R(0, TAU), v = R(.6, 2.6) * L; me.bits.push({x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - L, r: R(.04, .1) * L, q: R(1.2, 1.8), sp: R(-9, 9), c: ['#fff6e2', '#f0dfba', '#fffdf6'][i % 3], t: 0, life: R(.5, .95)}); } }
  await tick(120, () => {}); await fly({...q, x: q.x - c * L * .25, y: q.y - d * L * .25}, 240, 0);
}
/* 贴着牌边擦过去，没碰到人，再掉头绕回来 */
async function miss(t) {
  const s = st.s, q = poise(t), o = {...s}, z = {x: q.f.x - q.side * q.f.b.width * .78, y: q.f.y + L * .55}, h = Math.atan2(z.y - o.y, z.x - o.x); s.bob = false; s.tr = true; snd('supreme-miss', q.f.x);
  await tick(200, e => { s.x = lerp(o.x, z.x, e); s.y = lerp(o.y, z.y, e * e); s.a = turn(o.a, h, Math.min(1, e * 2)); }); await fly(q, 420, q.side * .9);
}

/* ---------- 每帧 ---------- */
function frame(now) {
  raf = requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(0, now - last) / 1000), T = now / 1000, s = st.s; last = now; x.setTransform(K, 0, 0, K, 0, 0); x.clearRect(0, 0, W, H); route();
  if (s.tr) s.tail.push([s.x, s.y, T]); const l = s.tail = s.tail.filter(q => T - q[2] < .34); x.save(); x.globalCompositeOperation = 'lighter';
  for (let i = 1; i < l.length; i++) { const k = 1 - (T - l[i][2]) / .34; x.strokeStyle = `rgba(255,96,64,${.5 * k})`; x.lineWidth = L * .13 * k; x.beginPath(); x.moveTo(l[i - 1][0], l[i - 1][1]); x.lineTo(l[i][0], l[i][1]); x.stroke(); } x.restore();
  if (s.al > 0) { const b = s.bob && !calm ? Math.sin(T * 7) * L * .035 : 0, k = L / SP; x.save(); x.globalAlpha = s.al; x.translate(s.x - Math.cos(s.a) * b, s.y - Math.sin(s.a) * b); x.rotate(s.a); x.scale(k, k); x.drawImage(art, -SP - 100, -130); x.restore(); }
  for (const f of st.fl) { f.t = Math.min(1, f.t + dt / .34); const r = L * (.2 + .75 * out(f.t)); x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1 - f.t; x.lineWidth = L * .07 * (1 - f.t) + 1; x.strokeStyle = '#ffe3d6'; x.beginPath(); x.arc(f.x, f.y, r, 0, TAU); x.stroke(); x.fillStyle = '#fff'; x.translate(f.x, f.y); x.rotate(-.7); for (const w of [.7, 1.25]) { x.rotate(Math.PI / 2); x.beginPath(); x.ellipse(0, 0, r * w, L * .05 * (1 - f.t), 0, 0, TAU); x.fill(); } x.restore(); }
  st.fl = st.fl.filter(f => f.t < 1);
  for (const b of st.bits) { b.t += dt; b.vy += 4 * L * dt; b.vx *= .97; b.x += b.vx * dt; b.y += b.vy * dt; x.save(); x.globalAlpha = Math.max(0, 1 - b.t / b.life); x.translate(b.x, b.y); x.rotate(b.sp * b.t); x.scale(1, .3 + .7 * Math.abs(Math.cos(b.sp * b.t))); x.fillStyle = b.c; x.fillRect(-b.r * b.q / 2, -b.r / 2, b.r * b.q, b.r); x.restore(); } st.bits = st.bits.filter(b => b.t < b.life);
  for (const m of st.marks) seal(m.p, calm ? 1 : Math.max(0, Math.min(1, (T - m.t) / .16)));
}
/* 次序线。“军械库”剩下的牌不够走到的座位画淡；只画在牌与牌之间，不盖住牌、台面上的字和自己的按钮 */
function route() {
  const ps = st.ps.filter(p => p.alive || st.done.has(p) || p === st.t), n = ps.length, at = Math.max(0, ps.indexOf(st.t)), far = at + (st.p.v.arms || []).length + (st.missed ? 0 : 1), pts = ps.map(p => face(p)); x.save(); x.beginPath(); x.rect(0, 0, W, H);
  for (const {b} of pts) x.roundRect(b.left - 3, b.top - 3, b.width + 6, b.height + 6, 12); x.clip('evenodd');
  const q = new Path2D(); q.rect(0, 0, W, H); for (const e of document.querySelectorAll('#played .zup,#played .hl,#played .zbd,#ask,#btns button,#skills>*')) { const b = e.getBoundingClientRect(); q.rect(b.left, b.top, b.width, b.height); } x.clip(q, 'evenodd'); x.lineCap = 'round';
  for (let i = 1; i < n; i++) { const k = Math.min(1, st.open * (n - 1) - i + 1); if (k <= 0) break; const on = i <= at, [a, b] = [pts[i - 1], pts[i]]; x.globalAlpha = st.al * (on ? 1 : i < far ? .85 : .25); x.setLineDash(on ? [] : [L * .07, L * .15]); x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(lerp(a.x, b.x, k), lerp(a.y, b.y, k)); x.strokeStyle = '#2a0c08'; x.lineWidth = L * (on ? .13 : .1); x.stroke(); x.strokeStyle = RED; x.lineWidth = L * (on ? .085 : .06); x.stroke(); }
  x.restore(); x.save(); x.textAlign = 'center'; x.textBaseline = 'middle'; const r = L * .135; x.font = `600 ${r * 1.25}px system-ui,sans-serif`; x.lineWidth = 2;
  for (let i = at; i < n; i++) { if (st.open * (n - 1) < i - .2) break; if (st.done.has(ps[i])) continue; const {b, x: cx} = pts[i], on = i === at; x.globalAlpha = st.al * (i < far || on ? 1 : .35); x.fillStyle = on ? RED : PAPER; x.strokeStyle = on ? PAPER : RED; x.beginPath(); x.arc(cx, b.top, r, 0, TAU); x.fill(); x.stroke(); x.fillStyle = on ? PAPER : '#9c2413'; x.fillText(i + 1, cx, b.top + .5); } x.restore();
}
function seal(p, k) {
  const {b, x: cx} = face(p), s = L * .36, e = 1 + (1 - out(k)) * 1.4; x.save(); x.globalAlpha = k * st.al; x.translate(cx + b.width * .24, b.top + b.height - nameH() - s * .5); x.rotate(-.14); x.scale(e, e); x.fillStyle = RED; x.beginPath(); x.roundRect(-s / 2, -s / 2, s, s, s * .12); x.fill(); x.strokeStyle = PAPER; x.lineWidth = s * .05; x.strokeRect(-s * .41, -s * .41, s * .82, s * .82);
  x.fillStyle = PAPER; x.font = `400 ${s * .66}px deng,serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('批', 0, s * .03); x.restore();
}
function size() { W = innerWidth; H = innerHeight; K = Math.min(2, devicePixelRatio || 1); cv.width = W * K; cv.height = H * K; L = W > 820 ? 118 : Math.max(62, Math.min(84, W * .2)); if (st && st.s.bob && st.t && !st.n) Object.assign(st.s, poise(st.t)); }

function stop() { if (!st) return; st = null; cancelAnimationFrame(raf); removeEventListener('resize', size); cv.remove(); }
/* G 对局，e 事件，seat(p) 座位的元素，rate() 速度档 */
function begin(G, e, seat, rate) {
  stop(); const p = e.p, d = /逆/.test(e.txt) ? 1 : -1, n = G.ps.length, ps = []; for (let i = e.ts[0].i; G.ps[i] !== p && ps.length < n; i = (i + d + n) % n) if (G.ps[i].alive) ps.push(G.ps[i]);
  if (!cv) { cv = document.createElement('canvas'); cv.id = 'sword'; cv.setAttribute('aria-hidden', 'true'); x = cv.getContext('2d'); art = sprite(); } document.body.append(cv); size(); addEventListener('resize', size);
  st = {p, ps, seat, rate, t: null, done: new Set(), missed: true, open: calm ? 1 : 0, al: 1, bits: [], fl: [], marks: [], deep: 0, n: 0, q: Promise.resolve(), s: null}; const h = home(p), s = st.s = {...h, y: h.y + L * 1.05, al: 0, tail: [], bob: false, tr: false}; last = performance.now(); raf = requestAnimationFrame(frame);
  snd('supreme-line', s.x); tick(760, e => { st.open = io(e); }); queue(() => (snd('supreme-draw', s.x), tick(520, e => { s.al = Math.min(1, e * 3); s.y = h.y + L * 1.05 * (1 - out(e)); })).then(() => { s.bob = true; }));
}
function end() {
  const me = st; if (me.over) return; me.over = true; queue(async () => { const s = me.s; await tick(420, () => {}); tick(700, e => { me.al = 1 - e; }); if (me.t) await fly(home(me.p), 460, .25); await tick(300, e => { s.al = 1 - e; }); if (st === me) stop(); });
}
function ev(G, e, seat, rate) {
  if (e.t === 'skill' && e.n === NAME && e.ts.length) return begin(G, e, seat, rate); if (!st || st.over) return;
  if (/^(idle|turn|phase|over)$/.test(e.t)) return end(); if (e.t === 'open') st.deep++; else if (e.t === 'shut') st.deep--;
  if (st.deep !== 1) return; /* 中途插进来的别的牌不算 */ const t = e.t === 'use' ? e.ts[0] : e.p;
  if (e.t === 'use' && e.by === NAME && t) { st.t = t; st.missed = false; queue(() => aim(t)); }
  else if (t !== st.t) return; else if (e.t === 'dmg' && !e.lose && e.src === st.p) { st.missed = false; if (!st.done.has(t)) { st.done.add(t); queue(() => hit(t)); } }
  else if (e.t === 'miss') { st.missed = true; queue(() => miss(t)); } else if (e.t === 'block') queue(() => miss(t)); // 防具挡下的不算闪开，接着轮到下一个
}
CD.SWORD = {ev, stop, get state() { return st; }};
})(window);
