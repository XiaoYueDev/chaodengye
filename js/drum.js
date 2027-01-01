/* 「千锋」在牌桌上的指示：聂半价的拨浪鼓挨个敲到三个人跟前，远程蓝边，近战红边；敲完回到聂半价牌边数牌。
   让聂半价摸牌的人亮金边，其余变灰，聂半价头上写摸了几张（不算「坐断」摸的）。和 js/sword.js 一样只听对局事件、只读座位的位置，不改结算，也不让对局多等 */
(function (root) {
'use strict';
const CD = root.CD, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, NAME = CD.HEROES.niebanjia.skills.find(s => s.id === 'thousandedge').n, DIN = CD.KINDS.din.n;
const TAU = Math.PI * 2, GOLD = '#f0b44a', BLUE = '#4fb6e8', RED = '#f0593a', GREY = '#8fa3a8', DARK = '#1c0d06', lerp = (a, b, t) => a + (b - a) * t, io = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, out = t => 1 - (1 - t) ** 3;
let cv = null, x = null, W = 0, H = 0, K = 1, S = 96 /* 鼓连柄的高 */, art = null, raf = 0;
/* st 是正在演的这一次：p 聂半价，ts 目标，melee 近战；info 每个目标的样子（on 边框、hit 声波、word 牌子、good 算不算摸牌、tag 牌子出来了多少）；o 鼓，on 鼓停在谁牌边；sum 摸了几张；n 队里几个动作，q 排着队的动作 */
let st = null;

const wide = () => W > 820, box = p => st.seat(p).getBoundingClientRect(), mid = b => b.left + b.width / 2, mine = p => box(p).top > H * .55, nameH = () => wide() ? 52 : 34, face = p => { const b = box(p); return {x: mid(b), y: b.top + (b.height - nameH()) * .55}; };
/* 鼓停在牌的侧面，手机上贴着画像右边 */
function spot(p) { const b = box(p), r = S * .37; if (!wide()) return {x: b.right - r - 3, y: b.top + 11 + S * .44}; if (mine(p)) return {x: b.right + r + 8, y: b.top - S * .48}; return {x: mid(b) > W * .8 ? b.left - r * .5 : b.right + r * .5, y: b.top + b.height * .3}; }
/* 一段动作。后面还有动作排着时快进，不落在对局后面；这一次已经收掉了就停在半路 */
const tick = (ms, f) => { const me = st; if (!me) return new Promise(() => {}); if (calm) { f(1); return Promise.resolve(); } const d = ms * me.rate() * (me.n > 1 && !me.beat ? .5 : 1), t0 = performance.now(); return new Promise(r => { const go = now => { if (st !== me) return; const t = Math.max(0, Math.min(1, (now - t0) / d)); f(t); if (t < 1) requestAnimationFrame(go); else r(); }; requestAnimationFrame(go); }); };
const snd = (k, x) => CD.AUDIO.fx(k, x, st.rate());
const queue = f => { const me = st; me.n++; me.q = me.q.then(() => st === me ? f() : null).then(() => { me.n--; }); };
async function shake(n, ms) { const o = st.o, r = o.r; await tick(ms, e => { o.r = r + Math.sin(e * TAU * n) * .42 * (1 - e * .4); }); o.r = r; }
async function go(to, ms) { const o = st.o, a = {...o}; st.on = null; await tick(ms, t => { const z = to(), e = io(t), u = Math.sin(e * Math.PI); o.x = lerp(a.x, z.x, e); o.y = lerp(a.y, z.y, e) - u * (wide() ? 26 : 8); o.r = u * .3 * Math.sign(z.x - a.x || 1); }); }
const count = n => { const a = st.sum ? .6 : 0; st.sum += n; snd('thousandedge-count', st.o.x); void shake(1, 220); return tick(240, e => { st.sumA = lerp(a, 1, e); }); };
/* 一个目标有了结果。远程没受伤才摸牌，当场就数；近战摸几张看后面的说明 */
function res(t, hurt) { const i = st.info.get(t); if (!i || i.done) return; i.done = true; const good = hurt === st.melee; queue(async () => { i.good = good; i.word = hurt ? '受伤' : '没受伤'; if (good && !st.melee) void count(1); await tick(240, e => { i.tag = e; }); }); }

/* ---------- 每帧 ---------- */
function frame() {
  raf = requestAnimationFrame(frame); const o = st.o; x.setTransform(K, 0, 0, K, 0, 0); x.clearRect(0, 0, W, H); if (st.on) Object.assign(o, spot(st.on)); // 手机上出现选项时座位会挪，鼓跟着走
  for (const [t, i] of st.info) { if (i.on) ring(t, i.word ? i.good ? GOLD : GREY : st.melee ? RED : BLUE, i.on * (i.word && !i.good ? .5 : 1)); if (i.hit > 0 && i.hit < 1) knock(t, i.hit); } if (st.sum) ring(st.p, GOLD, st.sumA);
  const h = S * o.k, w = h * (art.naturalWidth / art.naturalHeight || .75); x.save(); x.globalAlpha = o.al * st.al; x.translate(o.x, o.y); x.rotate(o.r); x.shadowColor = '#000b'; x.shadowBlur = 9; x.drawImage(art, -w / 2, -h * .44, w, h); x.restore();
  for (const [t, i] of st.info) if (i.word) sign(t, i.word, i.good ? GOLD : GREY, i.good ? '#3a2205' : '#10262b', i.tag); if (st.sum) sign(st.p, `${NAME}摸 ${st.sum} 张`, GOLD, '#3a2205', st.sumA);
}
function ring(p, c, a) { const b = box(p); x.save(); x.globalAlpha = a * st.al; x.shadowColor = c; x.shadowBlur = 16; x.strokeStyle = c; x.lineWidth = wide() ? 4 : 3; x.beginPath(); x.roundRect(b.left - 2, b.top - 2, b.width + 4, b.height + 4, 12); x.stroke(); x.stroke(); x.restore(); }
function sign(p, t, c, ink, a) { const b = box(p), f = wide() ? 17 : 12, e = 1 + (1 - out(a)) * .8; x.save(); x.globalAlpha = st.al * Math.min(1, a * 2); x.font = `600 ${f}px system-ui,"PingFang SC",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(t).width + f * 1.1, h = f * 1.6; x.translate(Math.max(w / 2 + 3, Math.min(W - w / 2 - 3, mid(b))), b.top - (wide() ? 11 : 4)); x.scale(e, e); x.fillStyle = c; x.strokeStyle = DARK; x.lineWidth = 2; x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, 5); x.fill(); x.stroke(); x.fillStyle = ink; x.fillText(t, 0, 1); x.restore(); }
/* 敲中：两圈声波，只在牌面里。手机上不画 */
function knock(p, k) { if (!wide()) return; const b = box(p), f = face(p); x.save(); x.beginPath(); x.roundRect(b.left, b.top, b.width, b.height, 10); x.clip(); for (const d of [0, .25]) { const q = Math.max(0, Math.min(1, (k - d) / .75)); if (!q) continue; x.globalAlpha = (1 - q) * .9 * st.al; x.strokeStyle = st.melee ? RED : BLUE; x.lineWidth = 7 * (1 - q) + 1; x.beginPath(); x.arc(f.x, f.y, b.width * .75 * out(q), 0, TAU); x.stroke(); } x.restore(); }
function size() { W = innerWidth; H = innerHeight; K = Math.min(2, devicePixelRatio || 1); cv.width = W * K; cv.height = H * K; S = wide() ? 96 : Math.max(25, Math.min(40, 25 + (W - 320) * .19)) /* 屏幕越窄画像越矮，鼓也跟着小，不压到手牌数 */; }

function stop() { if (!st) return; st = null; cancelAnimationFrame(raf); removeEventListener('resize', size); cv.remove(); }
/* G 对局，e 事件，seat(p) 座位的元素，rate() 速度档 */
function begin(e, seat, rate) {
  stop(); if (!cv) { cv = document.createElement('canvas'); cv.id = 'drum'; cv.setAttribute('aria-hidden', 'true'); x = cv.getContext('2d'); art = new Image(); art.src = `art/drum.webp?v=${CD.VER.drum}`; } document.body.append(cv); size(); addEventListener('resize', size);
  st = {p: e.p, ts: e.ts.slice(), melee: e.txt.includes(DIN), seat, rate, info: new Map(e.ts.map(t => [t, {on: 0, hit: 0, done: false, good: false, word: '', tag: 0}])), sum: 0, sumA: 0, al: 1, on: e.p, n: 0, q: Promise.resolve(), o: null}; const me = st, o = st.o = {...spot(e.p), al: 0, r: 0, k: .5}; raf = requestAnimationFrame(frame);
  /* 开头这一串要敲得清楚，排着队也不快进 */
  queue(async () => { me.beat = true; await tick(180, z => { o.al = z; o.k = lerp(.5, 1, out(z)); }); snd('thousandedge-start', o.x); await shake(2, 260); for (const t of me.ts) { await go(() => { const b = box(t); return {x: mid(b), y: b.bottom - nameH() - S * .5}; }, 250); const i = me.info.get(t); void tick(420, z => { i.hit = z; i.on = Math.min(1, z * 3); }); snd('thousandedge-beat', o.x); await shake(2, 240); } await go(() => spot(me.p), 420); me.on = me.p; me.beat = false; });
}
function end() { const me = st; me.over = true; if (me.melee) for (const t of me.ts) res(t, false); queue(async () => { await tick(700, () => {}); await tick(380, e => { me.al = 1 - e; }); if (st === me) stop(); }); }
function ev(G, e, seat, rate) {
  if (e.t === 'skill' && e.n === NAME && e.ts && e.ts.length) return begin(e, seat, rate); if (!st || st.over) return;
  if (/^(idle|turn|phase|over|cast)$/.test(e.t)) return end();
  if (e.t === 'note' && e.p === st.p && e.n === NAME) { const n = +(/摸 (\d+) 张/.exec(e.txt) || [])[1] || 0; if (st.melee) { if (n) queue(() => count(n)); } else for (const t of st.ts) res(t, false); return; } // 远程到这里还没结果的，是被取消或者挡掉了
  if (e.t === 'dmg' && e.src === st.p && e.card && !e.lose) res(e.p, true); else if (e.t === 'miss' || e.t === 'block' || e.t === 'as' && e.k === 'hit' || e.t === 'use' && e.resp && e.kind === 'hit') res(e.p, false);
}
CD.DRUM = {ev, stop, get state() { return st; }};
})(window);
