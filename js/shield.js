/* 「盾甲」在牌桌上的指示：严关的铜盾立到要选的人跟前；定了谁打谁，盾就在出手的人那里，出手的人金边、目标红边。
   打中时盾撞过去，目标画像上亮出两道印子，和盾面上的一样；被闪开或挡下就擦身而过。和 js/sword.js 一样只听对局事件、只读座位的位置，不改结算，也不让对局多等 */
(function (root) {
'use strict';
const CD = root.CD, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, NAME = CD.HEROES.yanguan.skills.find(s => s.id === 'gate').n;
const TAU = Math.PI * 2, GOLD = '#f0b44a', RED = '#e0452c', PAPER = '#fff3dc', DARK = '#1c0d06', WIDE = .714 /* 盾的宽比高 */, lerp = (a, b, t) => a + (b - a) * t, io = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, out = t => 1 - (1 - t) ** 3, R = (a, b) => a + Math.random() * (b - a);
let cv = null, x = null, W = 0, H = 0, K = 1, S = 104 /* 盾高 */, art = null, last = 0, raf = 0;
/* st 是正在演的这一次：p 严关，t 要选的人；from、aim 对局里定下的谁打谁，src、to 画面上已经亮出来的；on 盾停在谁跟前，s 盾，tag 牌子出来了多少，cut 打中的时刻，dust 尘土，n 队里几个动作，q 排着队的动作 */
let st = null;

const wide = () => W > 820, box = p => st.seat(p).getBoundingClientRect(), mid = b => b.left + b.width / 2, mine = p => box(p).top > H * .55, nameH = () => wide() ? 52 : 34, face = p => { const b = box(p); return {x: mid(b), y: b.top + (b.height - nameH()) * .55}; };
/* 盾立在牌的侧面，不盖住名字和体力；手机缩小了靠在画像右边，夹在上面的指示物和下面的手牌数中间 */
function spot(p) { const b = box(p), w = S * WIDE / 2; if (!wide()) return {x: b.right - w - 3, y: b.top + S * .5 + 15}; if (mine(p)) return {x: b.right + w + 6, y: b.top - S * .5 + 14}; return {x: mid(b) > W * .8 ? b.left - w + 8 : b.right + w - 8, y: b.top + b.height * .36}; }
/* 一段动作。后面还有动作排着时快进，不落在对局后面；这一次已经收掉了就停在半路 */
const tick = (ms, f) => { const me = st; if (!me) return new Promise(() => {}); if (calm) { f(1); return Promise.resolve(); } const d = ms * me.rate() * (me.n > 1 ? .5 : 1), t0 = performance.now(); return new Promise(r => { const go = now => { if (st !== me) return; const t = Math.max(0, Math.min(1, (now - t0) / d)); f(t); if (t < 1) requestAnimationFrame(go); else r(); }; requestAnimationFrame(go); }); };
const snd = (k, x) => CD.AUDIO.fx(k, x, st.rate());
const queue = f => { const me = st; me.n++; me.q = me.q.then(() => st === me ? f() : null).then(() => { me.n--; }); };
/* 飞到谁跟前，立住一顿 */
async function move(p, ms) {
  const s = st.s, a = {...s}; st.on = null; snd('gate-fly', s.x); await tick(ms, t => { const to = spot(p), d = Math.sign(to.x - a.x || 1), e = io(t), u = Math.sin(e * Math.PI); s.x = lerp(a.x, to.x, e); s.y = lerp(a.y, to.y, e); s.lift = u * .5; s.r = lerp(a.r, 0, e) + u * .22 * d; s.k = lerp(a.k, 1, e) + u * .14; }); st.on = p; snd('gate-land', s.x);
  if (wide() && !calm) for (let i = 0; i < 9; i++) st.dust.push({x: s.x + R(-.35, .35) * S, y: s.y + S * .48, vx: R(-.7, .7) * S, r: R(.05, .11) * S, t: 0, life: R(.35, .6)}); await tick(150, t => { s.sq = 1 - Math.sin(t * Math.PI) * .07; });
}
async function pick(src, to) { if (st.on !== src) await move(src, 420); st.src = src; st.to = to; st.tag = 0; await tick(240, e => { st.tag = e; }); }
async function hit() {
  const s = st.s, a = {...s}, f = face(st.to), d = Math.hypot(f.x - a.x, f.y - a.y) || 1, u = (f.x - a.x) / d, v = (f.y - a.y) / d, w = Math.sign(u || 1); st.on = null; s.hot = true; await tick(130, e => { s.x = a.x - u * S * .22 * out(e); s.y = a.y - v * S * .22 * out(e); s.r = -.2 * w * e; }); const b = {...s};
  await tick(210, e => { const k = e * e; s.x = lerp(b.x, f.x, k); s.y = lerp(b.y, f.y, k); s.r = lerp(b.r, .12 * w, k); s.k = 1 + k * .2; }); st.cut = performance.now() / 1000; snd('gate-hit', f.x); await tick(280, e => { const z = spot(st.to), o = out(e); s.x = lerp(f.x, z.x, o); s.y = lerp(f.y, z.y, o); s.r = .12 * w * (1 - e); s.k = lerp(1.2, 1, e); }); s.hot = false; st.on = st.to; // 弹回牌的侧面
}
async function miss() { const s = st.s, a = {...s}, b = box(st.to), f = face(st.to), d = Math.sign(f.x - a.x || 1); st.on = null; snd('gate-miss', f.x); await tick(330, e => { const k = e * e; s.x = lerp(a.x, f.x + d * b.width * .8, k); s.y = lerp(a.y, f.y - S * .15, k); s.r = d * .5 * k; }); await move(st.src, 460); }

/* ---------- 每帧 ---------- */
function frame(now) {
  raf = requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(0, now - last) / 1000), T = now / 1000, s = st.s; last = now; x.setTransform(K, 0, 0, K, 0, 0); x.clearRect(0, 0, W, H); if (st.on) Object.assign(s, spot(st.on)); // 手机上出现选项时座位会挪，盾跟着走
  if (st.src) { ring(st.src, GOLD); ring(st.to, RED); } if (st.cut) scar(T);
  const h = S * s.k, w = h * WIDE, al = s.al * st.al; x.save(); x.globalAlpha = al * .4; x.fillStyle = '#04100f'; x.beginPath(); x.ellipse(s.x, s.y + S * .5, w * .5, S * .07, 0, 0, TAU); x.fill(); x.globalAlpha = al; x.translate(s.x, s.y + S * .5 - s.lift * S * .5); x.rotate(s.r); x.scale(1, s.sq); x.shadowColor = s.hot ? '#ffb347' : '#000a'; x.shadowBlur = s.hot ? 26 : 9; x.drawImage(art, -w / 2, -h, w, h); x.restore();
  for (const d of st.dust) { d.t += dt; const k = Math.min(1, d.t / d.life); x.globalAlpha = .45 * (1 - k) * st.al; x.fillStyle = '#d9c19a'; x.beginPath(); x.arc(d.x + d.vx * out(k) * .5, d.y - k * S * .1, d.r * (1 + k), 0, TAU); x.fill(); } st.dust = st.dust.filter(d => d.t < d.life); x.globalAlpha = 1;
  if (st.src) { sign(st.src, '出手', GOLD, '#3a2205'); sign(st.to, '目标', RED, PAPER); }
}
function ring(p, c) { const b = box(p); x.save(); x.globalAlpha = st.tag * st.al; x.shadowColor = c; x.shadowBlur = 16; x.strokeStyle = c; x.lineWidth = wide() ? 4 : 3; x.beginPath(); x.roundRect(b.left - 2, b.top - 2, b.width + 4, b.height + 4, 12); x.stroke(); x.stroke(); x.restore(); }
function sign(p, t, c, ink) { const b = box(p), f = wide() ? 17 : 12, e = 1 + (1 - out(st.tag)) * .9; x.save(); x.globalAlpha = st.al * Math.min(1, st.tag * 2); x.translate(mid(b), b.top - (wide() ? 11 : 4)); x.scale(e, e); x.font = `600 ${f}px system-ui,"PingFang SC",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(t).width + f * 1.2, h = f * 1.6; x.fillStyle = c; x.strokeStyle = DARK; x.lineWidth = 2; x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, 5); x.fill(); x.stroke(); x.fillStyle = ink; x.fillText(t, 0, 1); x.restore(); }
/* 两道印子 */
function scar(T) {
  const k = Math.min(1, (T - st.cut) / .9), b = box(st.to), f = face(st.to), w = b.width * .82, l = w * out(Math.min(1, k * 5)), a = k < .6 ? 1 : 1 - (k - .6) / .4; if (k >= 1) return; x.save(); x.beginPath(); x.roundRect(b.left, b.top, b.width, b.height, 10); x.clip(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = st.al * (1 - k) * .4; x.fillStyle = '#ffb36b'; x.fillRect(b.left, b.top, b.width, b.height); x.globalCompositeOperation = 'source-over'; x.translate(f.x, f.y); x.rotate(-.16); x.globalAlpha = a * st.al;
  for (const o of [-.08 * b.height, .08 * b.height]) for (const [h, c] of [[.07, DARK], [.042, '#ff8a3c'], [.016, '#fff4d8']]) { x.fillStyle = c; x.beginPath(); x.moveTo(-w / 2, o); x.quadraticCurveTo((l - w) / 2, o - h * b.height, l - w / 2, o); x.quadraticCurveTo((l - w) / 2, o + h * b.height, -w / 2, o); x.fill(); } x.restore();
}
function size() { W = innerWidth; H = innerHeight; K = Math.min(2, devicePixelRatio || 1); cv.width = W * K; cv.height = H * K; S = wide() ? 104 : Math.max(31, Math.min(46, 31 + (W - 320) * .18)) /* 屏幕越窄画像越矮，盾也跟着小 */; }

function stop() { if (!st) return; st = null; cancelAnimationFrame(raf); removeEventListener('resize', size); cv.remove(); }
/* G 对局，e 事件，seat(p) 座位的元素，rate() 速度档 */
function begin(e, seat, rate) {
  stop(); if (!cv) { cv = document.createElement('canvas'); cv.id = 'shield'; cv.setAttribute('aria-hidden', 'true'); x = cv.getContext('2d'); art = new Image(); art.src = `art/shield.webp?v=${CD.VER.shield}`; } document.body.append(cv); size(); addEventListener('resize', size);
  st = {p: e.p, t: e.ts[0], seat, rate, from: null, aim: null, src: null, to: null, on: e.p, tag: 0, cut: 0, dust: [], al: 1, n: 0, q: Promise.resolve(), s: null}; const s = st.s = {...spot(e.p), al: 0, r: 0, k: .5, lift: 0, sq: 1, hot: false}; last = performance.now(); raf = requestAnimationFrame(frame);
  queue(async () => { await tick(240, z => { s.al = z; s.k = lerp(.5, 1, out(z)); }); await move(e.ts[0], 480); });
}
function end() { const me = st; me.over = true; queue(async () => { if (me.on !== me.p) { await tick(260, () => {}); await move(me.p, 420); } await tick(380, e => { me.al = 1 - e; }); if (st === me) stop(); }); }
function ev(G, e, seat, rate) {
  if (e.t === 'skill' && e.n === NAME && e.ts && e.ts.length) { if (e.txt) return begin(e, seat, rate); if (st && !st.over) { const a = st.from = e.p, b = st.aim = e.ts[0]; queue(() => pick(a, b)); } return; } if (!st || st.over) return;
  if (/^(idle|turn|phase|over|cast)$/.test(e.t)) return end(); if (!st.aim || e.p !== st.aim) return;
  if (e.t === 'dmg' && !e.lose && e.src === st.from) queue(hit); else if (e.t === 'miss' || e.t === 'block') queue(miss);
}
CD.SHIELD = {ev, stop, get state() { return st; }};
})(window);
