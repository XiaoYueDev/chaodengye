/* 「胡笳」在牌桌上的指示：温伯推出一碗热粥，到了谁跟前，热气就飘向还能接着传的人；转给谁，碗就推到谁那里，牌顶标上第几个。
   失去体力是把粥喝完，交出装备牌就把牌搁在碗上送回去。和 js/sword.js 一样只听对局事件、只读座位的位置，不改结算，也不让对局多等 */
(function (root) {
'use strict';
const CD = root.CD, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, NAME = CD.HEROES.wenbo.skills.find(s => s.id === 'debt').n;
const TAU = Math.PI * 2, WARM = '#f08a3c', DEEP = '#c65a14', PAPER = '#fff3dc', STEAM = '#fff2da', lerp = (a, b, t) => a + (b - a) * t, io = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, out = t => 1 - (1 - t) ** 3, R = (a, b) => a + Math.random() * (b - a);
let cv = null, x = null, W = 0, H = 0, K = 1, S = 88 /* 碗宽 */, full = null, empty = null, cards = null, last = 0, raf = 0;
/* st 是正在演的这一次：p 谁发动，t 结算到谁，rest 还能传几次，seen 轮到过的人（对局走到哪）；at 碗到过的人、left 牌子上的次数、near 还能接的人（画面演到哪）；on 碗停在谁跟前，s 碗，fog 热气，n 队里几个动作，q 排着队的动作 */
let st = null;

const pic = n => { const i = new Image(); i.src = `art/${n}.webp?v=${CD.VER[n]}`; return i; }, wide = () => W > 820, BH = () => S * .667, nameH = 34, box = p => st.seat(p).getBoundingClientRect(), mine = p => box(p).top > H * .55, mid = b => b.left + b.width / 2;
/* 碗放在谁跟前：电脑上搁在牌的侧面，不盖住名字、体力和台面标题；手机没有空地，压在画像上 */
function spot(p) {
  const b = box(p); if (!wide()) return {x: mid(b), y: b.top + (b.height - nameH) * .5}; if (mine(p)) return {x: b.right + S / 2 + 2, y: b.top - BH() * .5 + 8};
  return {x: mid(b) > W * .8 ? b.left - S / 2 + 15 : b.right + S / 2 - 15, y: b.top + b.height * .4};
}
/* 一段动作。后面还有动作排着时快进，不落在对局后面；这一次已经收掉了就停在半路 */
const tick = (ms, f) => { const me = st; if (!me) return new Promise(() => {}); if (calm) { f(1); return Promise.resolve(); } const d = ms * me.rate() * (me.n > 1 ? .5 : 1), t0 = performance.now(); return new Promise(r => { const go = now => { if (st !== me) return; const t = Math.max(0, Math.min(1, (now - t0) / d)); f(t); if (t < 1) requestAnimationFrame(go); else r(); }; requestAnimationFrame(go); }); };
const snd = (k, x) => CD.AUDIO.fx(k, x, st.rate());
const queue = f => { const me = st; me.n++; me.q = me.q.then(() => st === me ? f() : null).then(() => { me.n--; }); };
/* 推过去：起步往后一让，到了轻轻一晃 */
function slide(p) {
  let to = spot(p); const s = st.s; snd('debt-push', (s.x + to.x) / 2); const a = {x: s.x, y: s.y}, dx = to.x - a.x, dy = to.y - a.y, d = Math.sign(dx || 1), bend = (wide() ? -.1 : -.18) * d; s.go = true; st.on = null;
  return tick(Math.min(640, 400 + Math.hypot(dx, dy) * .3), t => { to = spot(p); const c = {x: (a.x + to.x) / 2 - dy * bend, y: (a.y + to.y) / 2 + dx * bend}, e = t < .16 ? -Math.sin(t / .16 * Math.PI) * .03 : io((t - .16) / .84), u = 1 - e; s.x = u * u * a.x + 2 * u * e * c.x + e * e * to.x; s.y = u * u * a.y + 2 * u * e * c.y + e * e * to.y; s.r = Math.sin(Math.max(0, e) * Math.PI) * .2 * d; })
    .then(() => { s.go = false; st.on = p; return tick(190, t => { s.r = -Math.sin(t * TAU) * .09 * (1 - t) * d; }); });
}
async function arrive(t, near, left) { st.near = []; st.left = null; await slide(t); st.at.push(t); st.left = left; st.near = near; st.nearT = performance.now(); }
async function drink() { const s = st.s; snd('debt-drink', s.x); st.near = []; st.left = null; await tick(460, e => { const u = Math.sin(e * Math.PI); s.lift = u * .2; s.r = u * .62; s.full = 1 - io(Math.min(1, e * 1.5)); }); await leave(700); }
async function pay(k) { const s = st.s; st.near = []; st.left = null; s.gift = k; snd('debt-pay', s.x); await tick(260, e => { s.ga = out(e); }); await slide(st.p); await leave(350); }
async function leave(ms) { const me = st; await tick(ms, () => {}); await tick(420, e => { me.al = 1 - e; }); if (st === me) stop(); }

/* ---------- 每帧 ---------- */
function frame(now) {
  raf = requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(0, now - last) / 1000), T = now / 1000, s = st.s, al = st.al * s.al; last = now; if (st.on) Object.assign(s, spot(st.on)); // 手机上出现选项时座位会挪，碗跟着走
  x.setTransform(K, 0, 0, K, 0, 0); x.clearRect(0, 0, W, H); wisps(T, now);
  if (wide() && s.full > .3 && !calm && Math.random() < dt * (s.go ? 46 : 20)) st.fog.push({x: s.x + R(-.26, .26) * S, y: s.y - BH() * .3, r: R(.07, .13) * S, t: 0, life: R(.7, 1.3), w: R(0, TAU)});
  const h = BH(); x.save(); x.globalAlpha = al * .4; x.fillStyle = '#04100f'; x.beginPath(); x.ellipse(s.x, s.y + h * .46 * s.k, S * s.k * .36, h * s.k * .13, 0, 0, TAU); x.fill(); x.translate(s.x, s.y - s.lift * S); x.rotate(s.r); x.scale(s.k, s.k); if (s.full < 1) { x.globalAlpha = al; x.drawImage(empty, -S / 2, -h / 2, S, h); } x.globalAlpha = al * s.full; x.drawImage(full, -S / 2, -h / 2, S, h); x.restore();
  for (const f of st.fog) { f.t += dt; const k = Math.min(1, f.t / f.life), r = f.r * (1 + k * 1.7), g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, '#fff8ea'); g.addColorStop(1, '#fff8ea00'); x.save(); x.globalAlpha = al * .34 * Math.sin(k * Math.PI); x.translate(f.x + Math.sin(f.t * 5 + f.w) * S * .05, f.y - k * S * .62); x.scale(r, r * 1.35); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.fill(); x.restore(); } st.fog = st.fog.filter(f => f.t < f.life);
  if (s.gift) gift(s, al); order(); plate(s);
}
/* 能接的人牌边亮起来。热气只在电脑上有：只在牌与牌之间飘，不盖住牌、台面上的字和自己的按钮；手机画面小，只亮边 */
function clip() { x.beginPath(); x.rect(0, 0, W, H); for (const p of st.all) { const b = box(p); x.roundRect(b.left - 3, b.top - 3, b.width + 6, b.height + 6, 12); } x.clip('evenodd'); for (const e of document.querySelectorAll('#played .zup,#played .hl,#played .zbd,#ask,#btns button,#skills>*')) { const b = e.getBoundingClientRect(), o = new Path2D(); o.rect(0, 0, W, H); o.rect(b.left, b.top, b.width, b.height); x.clip(o, 'evenodd'); } }
function wisps(T, now) {
  if (!st.near.length) return; const a = calm ? 1 : Math.min(1, (now - st.nearT) / 420), s = st.s, l = st.near.filter(p => p.alive); x.save(); x.shadowColor = '#ffdba0'; x.shadowBlur = 12; x.strokeStyle = '#ffe9c4'; x.lineWidth = wide() ? 3 : 2.5; x.globalAlpha = a * st.al; for (const p of l) { const b = box(p); x.beginPath(); x.roundRect(b.left - 2, b.top - 2, b.width + 4, b.height + 4, 12); x.stroke(); } x.restore(); if (!wide()) return;
  x.save(); clip(); x.lineCap = 'round'; x.strokeStyle = STEAM; for (const p of l) { const b = box(p), dx = mid(b) - s.x, dy = b.top + b.height / 2 - s.y, d = Math.hypot(dx, dy) || 1, n = Math.max(8, d / 9 | 0);
    for (const [o, w, al] of [[0, 9, .2], [0, 4, .8], [1.9, 3, .45]]) { const f = z => { const v = Math.sin(z * d / 24 - T * 5 * !calm + o) * S * .07 * Math.sin(z * Math.PI); return [s.x + dx * z - dy / d * v, s.y + dy * z + dx / d * v]; }; x.lineWidth = w * S / 90; for (let i = 0; i < n * a; i++) { x.globalAlpha = al * st.al * (.45 + .55 * Math.sin(i / n * 9 - T * 6 * !calm) ** 2); x.beginPath(); x.moveTo(...f(i / n)); x.lineTo(...f((i + 1) / n)); x.stroke(); } } } x.restore();
}
function order() { const r = wide() ? 15 : 10.5; x.save(); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${r * 1.25}px system-ui,sans-serif`; x.lineWidth = 2; x.globalAlpha = st.al; st.at.forEach((p, i) => { const b = box(p), on = i === st.at.length - 1, c = mid(b); x.fillStyle = on ? DEEP : PAPER; x.strokeStyle = on ? PAPER : DEEP; x.beginPath(); x.arc(c, b.top, r, 0, TAU); x.fill(); x.stroke(); x.fillStyle = on ? PAPER : '#7d3206'; x.fillText(i + 1, c, b.top + .5); }); x.restore(); }
function gift(s, al) { const l = CD.SHEETS.cards, i = l.k.indexOf(s.gift), cw = cards.width / l.cols, ch = cards.height / l.rows, w = S * .46, h = w * ch / cw; if (i < 0 || !cw) return; x.save(); x.globalAlpha = al * s.ga; x.translate(s.x, s.y - BH() * .5); x.rotate(s.r + .1); x.shadowColor = '#000a'; x.shadowBlur = 8; x.fillStyle = PAPER; x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, 5); x.fill(); x.shadowColor = 'transparent'; x.drawImage(cards, i % l.cols * cw, (i / l.cols | 0) * ch, cw, ch, -w / 2, -h / 2, w, h); x.restore(); }
function plate(s) {
  if (st.left == null || s.go) return; const t = st.left ? `还能传 ${st.left} 次` : '不能再传', f = wide() ? 14 : 11, p = st.at.at(-1); x.save(); x.font = `600 ${f}px system-ui,"PingFang SC",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(t).width + f * 1.1, h = f * 1.65; let px = s.x, y = s.y - BH() / 2 - h * .8;
  if (!wide()) y = box(p).bottom - nameH - h * .62; else if (mine(p)) { px += S / 2 + w / 2 + 6; y = s.y; } px = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, px)); x.globalAlpha = st.al; x.fillStyle = '#1c0d06e8'; x.strokeStyle = WARM; x.lineWidth = 1.5; x.beginPath(); x.roundRect(px - w / 2, y - h / 2, w, h, h / 2); x.fill(); x.stroke(); x.fillStyle = PAPER; x.fillText(t, px, y + .5); x.restore();
}
function size() { W = innerWidth; H = innerHeight; K = Math.min(2, devicePixelRatio || 1); cv.width = W * K; cv.height = H * K; S = wide() ? 88 : Math.max(44, Math.min(58, W * .135)); }

function stop() { if (!st) return; st = null; cancelAnimationFrame(raf); removeEventListener('resize', size); cv.remove(); }
/* 卡面：转给“其攻击范围内的一名其他角色（你除外）”，要弃一张手牌，每人限一次 */
const near = (G, q) => st.rest > 0 && q.hand.length ? G.ps.filter(z => z.alive && z !== q && z !== st.p && !st.seen.includes(z) && G.inR(q, z)) : [];
function pass(G, t) { st.t = t; st.seen.push(t); const l = near(G, t), n = st.rest; queue(() => arrive(t, l, n)); }
/* G 对局，e 事件，seat(p) 座位的元素，rate() 速度档 */
function begin(G, e, seat, rate) {
  stop(); if (!cv) { cv = document.createElement('canvas'); cv.id = 'porridge'; cv.setAttribute('aria-hidden', 'true'); x = cv.getContext('2d'); full = pic('bowl'); empty = pic('bowl0'); cards = pic('cards'); } document.body.append(cv); size(); addEventListener('resize', size);
  st = {p: e.p, all: G.ps, seat, rate, t: null, on: e.p, rest: +(/\d+/.exec(e.txt) || [0])[0], seen: [], at: [], near: [], nearT: 0, fog: [], left: null, al: 1, n: 0, q: Promise.resolve(), s: null}; const s = st.s = {...spot(e.p), k: .3, al: 0, r: 0, full: 1, lift: 0, go: false, ga: 0, gift: ''}; last = performance.now(); raf = requestAnimationFrame(frame);
  queue(() => tick(300, e => { s.al = Math.min(1, e * 3); s.k = lerp(.3, 1, out(e)) + Math.sin(e * Math.PI) * .12; })); pass(G, e.ts[0]);
}
const end = f => { st.over = true; queue(f); };
function ev(G, e, seat, rate) {
  if (e.t === 'skill' && e.n === NAME && e.ts && e.ts.length) { if (e.txt) return begin(G, e, seat, rate); if (st && !st.over && e.p === st.p) { st.rest--; pass(G, e.ts[0]); } return; } if (!st || st.over) return;
  if (e.t === 'dmg' && e.lose && e.p === st.t && e.src === st.p) end(drink); else if (e.t === 'move' && e.k && e.from === st.t && e.to === st.p) end(() => pay(e.k)); else if (/^(idle|turn|phase|over)$/.test(e.t)) end(() => leave(200)); // 最后一种：中途有人免掉了，碗就停在那里
}
CD.PORRIDGE = {ev, stop, get state() { return st; }};
})(window);
