/* 「晚云」「霜叶」在牌桌上的指示：尹旋的帽子就是那张“伞”。「晚云」时帽子飞到被指定的人那里，判中♣就挡到画像前转几圈，没判中就歇在牌边，一直歇到“伞”离开；
   「霜叶」时尹旋的头像跟到帽子底下，额外的出牌阶段从那里算距离，阶段过完才走。和 js/sword.js 一样只听对局事件、只读座位的位置，不改结算，也不让对局多等 */
(function (root) {
'use strict';
const CD = root.CD, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, SK = id => CD.HEROES.yinxuan.skills.find(s => s.id === id).n, DUSK = SK('dusk'), MAPLE = SK('maple');
const TAU = Math.PI * 2, GOLD = '#f0b44a', GREEN = '#58c48f', BROWN = '#3a2205', DARK = '#1c0d06', lerp = (a, b, t) => a + (b - a) * t, io = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, out = t => 1 - (1 - t) ** 3, R = (a, b) => a + Math.random() * (b - a);
let cv = null, x = null, W = 0, H = 0, K = 1, S = 100 /* 帽子宽 */, hat = null, head = null, last = 0, raf = 0;
/* st 是牌桌上现在的样子：o 帽子，held “伞”在谁那里，by 谁移过去的，wait 正等着判定；away 正在额外的阶段；who 收“伞”的尹旋，q 从谁的座位算距离，man 跟过去的头像，seat1 两块牌子出来了多少，extra 额外的阶段已经开始；mark “取消”的牌子；n 队里几个动作，q0 排着队的动作 */
let st = null;

const wide = () => W > 820, box = p => st.seat(p).getBoundingClientRect(), mid = b => b.left + b.width / 2, mine = p => box(p).top > H * .55, nameH = () => wide() ? 52 : 34, face = p => { const b = box(p); return {x: mid(b), y: b.top + (b.height - nameH()) * .55}; };
/* 歇在牌的侧面，不盖名字、体力和手牌数；手机靠画像右边 */
function spot(p) { const b = box(p), r = S / 2; if (!wide()) return {x: b.right - r * .86 - 2, y: b.top + 15 + Math.min(r, 19)}; if (mine(p)) return {x: b.right + r * .8, y: b.top - 24}; return {x: mid(b) > W * .8 ? b.left - r * .5 : b.right + r * .5, y: b.top + b.height * .32}; }
const under = p => { const c = spot(p); return {x: c.x, y: c.y + S * (!wide() ? .04 : mine(p) ? .04 : .36)}; }; // 帽子底下的头像
/* 一段动作。后面还有动作排着时快进，不落在对局后面；牌桌已经收掉就停在半路 */
const tick = (ms, f) => { const me = st; if (!me) return new Promise(() => {}); if (calm) { f(1); return Promise.resolve(); } const d = ms * me.rate() * (me.n > 1 ? .5 : 1), t0 = performance.now(); return new Promise(r => { const go = now => { if (st !== me) return; const t = Math.max(0, Math.min(1, (now - t0) / d)); f(t); if (t < 1) requestAnimationFrame(go); else r(); }; requestAnimationFrame(go); }); };
const snd = (k, x) => CD.AUDIO.fx(k, x, st.rate());
const queue = f => { const me = st; me.n++; me.q0 = me.q0.then(() => st === me ? f() : null).then(() => { me.n--; me.key = ''; if (st === me && !me.n && !me.o && !me.man && !me.away) stop(); }); };
async function fly(p) { const o = st.o, a = {...o}, d = Math.sign(spot(p).x - a.x || 1); o.on = null; snd('dusk-fly', a.x); await tick(520, t => { const z = spot(p), e = io(t), u = Math.sin(e * Math.PI); o.x = lerp(a.x, z.x, e); o.y = lerp(a.y, z.y, e) - u * (wide() ? 60 : 16); o.r = u * .35 * d; o.k = 1 + u * .2; o.turn = Math.cos(e * TAU * 2) * .25 + .75; }); o.on = p; }
/* 挡下来：帽子到画像前转几圈，再回到牌边。“伞”已经拿去改判了就不回来 */
async function save(t, gone) {
  const o = st.o, a = {...o}; if (!o) return; o.on = null; o.hot = true; snd('dusk-block', a.x); await tick(200, e => { const f = face(t), k = io(e); o.x = lerp(a.x, f.x, k); o.y = lerp(a.y, f.y, k); o.k = 1 + k * (wide() ? .3 : .35); });
  if (wide() && !calm) for (let i = 0; i < 16; i++) { const u = i / 16 * TAU + R(-.1, .1), v = R(.7, 1.1) * S; st.dust.push({x: o.x + Math.cos(u) * S * .35, y: o.y + Math.sin(u) * S * .35, vx: Math.cos(u) * v, vy: Math.sin(u) * v, r: R(2, 4), t: 0, life: R(.4, .7)}); }
  st.mark = {p: t, a: 0}; await tick(620, e => { st.mark.a = Math.min(1, e * 3); o.turn = Math.cos(e * TAU * 3) * .22 + .78; o.r = Math.sin(e * TAU * 3) * .12; }); o.hot = false; if (gone()) await fade(); else { const b = {...o}; await tick(300, e => { const z = spot(t), k = io(e); o.x = lerp(b.x, z.x, k); o.y = lerp(b.y, z.y, k); o.k = lerp(b.k, 1, k); }); o.on = t; }
  await tick(700, () => {}); await tick(250, e => { st.mark.a = 1 - e; }); st.mark = null;
}
async function fade() { const o = st.o; if (!o) return; await tick(260, e => { o.al = 1 - e; }); st.o = null; }
/* 「霜叶」：头像跳到帽子底下。收的是自己的“伞”就只亮边框 */
async function follow(p, q) {
  const o = st.o; if (q !== p) { const a = face(p), m = {...a, al: 0, on: null, hat: null}; st.man = m; snd('maple-follow', a.x); await tick(560, e => { const c = under(q), k = io(e); m.al = Math.min(1, e * 4); m.x = lerp(a.x, c.x, k); m.y = lerp(a.y, c.y, k) - Math.sin(k * Math.PI) * (wide() ? 90 : 20); }); m.on = q; if (o) { const b = {...o}; o.on = null; await tick(180, e => { const c = under(q); o.x = lerp(b.x, c.x, e); o.y = lerp(b.y, c.y + LID(), e); o.k = lerp(1, .84, e); o.r = Math.sin(e * Math.PI) * .2; }); } st.o = null; m.hat = {k: .84, r: 0, turn: 1, al: 1}; } else await fade();
  st.who = p; st.q = q; await tick(260, e => { st.seat1 = e; });
}
const LID = () => -S * (wide() ? .36 : .32);

/* ---------- 每帧 ---------- */
function frame(now) {
  raf = requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(0, now - last) / 1000); last = now;
  /* 歇着的时候座位没挪就不重画 */
  if (!st.n && !st.dust.length) { const k = [st.o && st.o.on, st.man && st.q, st.seat1 && st.who].map(p => { if (!p) return ''; const b = box(p); return [p.i, b.left, b.top, b.width, b.height].join(); }).join('|') + W; if (k === st.key) return; st.key = k; }
  const o = st.o, m = st.man; x.setTransform(K, 0, 0, K, 0, 0); x.clearRect(0, 0, W, H); if (o && o.on) Object.assign(o, spot(o.on)); if (m && m.on) Object.assign(m, under(m.on)); // 手机上出现选项时座位会挪，跟着走
  if (st.mark) ring(st.mark.p, GREEN, st.mark.a); if (st.seat1) { ring(st.who, GOLD, st.seat1); if (st.q !== st.who) ring(st.q, GOLD, st.seat1 * .75); }
  if (m) { face1(m); if (m.hat) cap({...m.hat, al: m.al, x: m.x, y: m.y + LID()}); } if (o) cap(o);
  for (const d of st.dust) { d.t += dt; const k = Math.min(1, d.t / d.life); x.globalAlpha = 1 - k; x.fillStyle = '#ffe2a0'; x.beginPath(); x.arc(d.x + d.vx * out(k), d.y + d.vy * out(k), d.r * (1 - k * .6), 0, TAU); x.fill(); } st.dust = st.dust.filter(d => d.t < d.life); x.globalAlpha = 1;
  if (st.mark) sign(st.mark.p, '♣ 取消', GREEN, '#062616', st.mark.a); if (st.seat1) { sign(st.who, '额外出牌', GOLD, BROWN, st.seat1); if (st.q !== st.who) sign(st.q, '距离起点', GOLD, BROWN, st.seat1); }
}
function cap(o) { const w = S * o.k, h = w * .56; x.save(); x.globalAlpha = o.al; x.translate(o.x, o.y); x.rotate(o.r); x.scale(o.turn, 1); x.shadowColor = o.hot ? '#ffcf6b' : '#000a'; x.shadowBlur = o.hot ? 24 : 9; x.drawImage(hat, -w / 2, -h / 2, w, h); x.restore(); }
function face1(m) { const r = S * (wide() ? .34 : .32), w = head.naturalWidth, d = w * .44; x.save(); x.globalAlpha = m.al; x.shadowColor = '#000b'; x.shadowBlur = 10; x.fillStyle = GOLD; x.beginPath(); x.arc(m.x, m.y, r + 3, 0, TAU); x.fill(); x.shadowBlur = 0; x.beginPath(); x.arc(m.x, m.y, r, 0, TAU); x.clip(); x.drawImage(head, w * .46, head.naturalHeight * .08, d, d, m.x - r, m.y - r, r * 2, r * 2); x.restore(); }
function ring(p, c, a) { const b = box(p); x.save(); x.globalAlpha = a; x.shadowColor = c; x.shadowBlur = 16; x.strokeStyle = c; x.lineWidth = wide() ? 4 : 3; x.beginPath(); x.roundRect(b.left - 2, b.top - 2, b.width + 4, b.height + 4, 12); x.stroke(); x.stroke(); x.restore(); }
function sign(p, t, c, ink, a) { const b = box(p), f = wide() ? 17 : 12, e = 1 + (1 - out(a)) * .9; x.save(); x.globalAlpha = Math.min(1, a * 2); x.translate(mid(b), b.top - (wide() ? 11 : 4)); x.scale(e, e); x.font = `600 ${f}px system-ui,"PingFang SC",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(t).width + f * 1.2, h = f * 1.6; x.fillStyle = c; x.strokeStyle = DARK; x.lineWidth = 2; x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, 5); x.fill(); x.stroke(); x.fillStyle = ink; x.fillText(t, 0, 1); x.restore(); }
function size() { W = innerWidth; H = innerHeight; K = Math.min(2, devicePixelRatio || 1); cv.width = W * K; cv.height = H * K; S = wide() ? 100 : Math.max(34, Math.min(44, 34 + (W - 320) * .14)); if (st) st.key = ''; }

function stop() { if (!st) return; st = null; cancelAnimationFrame(raf); removeEventListener('resize', size); cv.remove(); }
function open(seat, rate) {
  if (!cv) { cv = document.createElement('canvas'); cv.id = 'hat'; cv.setAttribute('aria-hidden', 'true'); x = cv.getContext('2d'); const pic = n => { const i = new Image(); i.onload = () => { if (st) st.key = ''; }; i.src = `art/${n}.webp?v=${CD.VER[n]}`; return i; }; hat = pic('hat'); head = pic('h-yinxuan'); }
  document.body.append(cv); st = {seat, rate, o: null, held: null, by: null, wait: false, away: false, who: null, q: null, man: null, seat1: 0, extra: false, mark: null, dust: [], n: 0, q0: Promise.resolve(), key: ''}; size(); addEventListener('resize', size); last = performance.now(); raf = requestAnimationFrame(frame);
}
const fresh = p => ({...spot(p), on: p, al: 0, r: 0, k: 1, turn: 1, hot: false});
/* G 对局，e 事件，seat(p) 座位的元素，rate() 速度档 */
function ev(G, e, seat, rate) {
  if (e.t === 'over') return stop(); if (st) { st.seat = seat; st.rate = rate; }
  if (e.t === 'skill' && e.n === DUSK && e.ts && e.ts.length) { const p = e.p, t = e.ts[0]; if (!st) open(seat, rate); st.held = t; st.by = p; st.wait = true; queue(async () => { const o = st.o = fresh(p); await tick(200, z => { o.al = z; o.k = lerp(.5, 1, out(z)); }); await fly(t); }); return; }
  if (e.t === 'skill' && e.n === MAPLE) { const p = e.p, q = e.ts && e.ts[0] || p; if (!st) open(seat, rate); st.held = null; st.wait = false; st.extra = false; st.away = true; queue(() => follow(p, q)); return; }
  /* 快进过、重连过，帽子还没出来：“伞”在谁那里就补在谁那里 */
  if (!st || !st.held && !st.o) { const t = G.ps.find(p => p.alive && p.m && p.m.brolly); if (t) { if (!st) open(seat, rate); st.held = t; queue(async () => { const o = st.o = fresh(t); await tick(200, z => { o.al = z; }); }); } }
  if (!st) return; const t = st.held, lost = () => !t.alive || !(t.m && t.m.brolly);
  if (t && st.wait) { if (e.t === 'block' && e.p === t) { st.wait = false; if (lost()) st.held = null; queue(() => save(t, lost)); return; } if (e.t === 'did' && e.p === st.by || /^(idle|turn|use)$/.test(e.t)) st.wait = false; }
  if (t && !st.wait && lost()) { st.held = null; queue(fade); }
  if (e.t === 'turn' && st.away) { if (!st.extra && e.extra) st.extra = true; else { st.away = false; queue(async () => { const m = st.man; await tick(350, z => { st.seat1 = Math.min(st.seat1, 1 - z); if (m) m.al = 1 - z; }); st.man = st.who = st.q = null; st.seat1 = 0; }); } }
}
CD.HAT = {ev, stop, get state() { return st; }};
})(window);
