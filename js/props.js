/* 四名角色在牌桌上的指示，道具都从立绘里抠：
   雷大筒「霸王」落下那次，够得着的人亮红边，打到谁，烟花就在谁的牌上炸开；夏萤「月光」，萤火虫飞过去停在牌边，一枚“月”一只，「新月」时围着那个人转；
   白渡「宿命」，木桨挨个点出水纹，写出距离加了多少，收回时水纹往回收；常叙「御战」，红封停在被打的人牌边，还手时飞去打人。
   和 js/sword.js 一样只听对局事件、只读座位的位置，不改结算，也不让对局多等 */
(function (root) {
'use strict';
const CD = root.CD, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, SK = (h, id) => CD.HEROES[h].skills.find(s => s.id === id).n, KING = SK('leidatong', 'fuse'), SPARK = SK('xiaying', 'spark'), CHASE = SK('xiaying', 'chase'), FERRY = SK('baidu', 'ferry'), GUARD = SK('changxu', 'vanguard');
const TAU = Math.PI * 2, GOLD = ['#f0b44a', '#3a2205'], BLUE = ['#5cb8ea', '#07202a'], RED = ['#f0593a', '#fff3e4'], GREEN = ['#c6e04a', '#26300a'], GREY = ['#8fa3a8', '#10262b'], DARK = '#1c0d06', BUGS = 3 /* 一个人身上最多画几只 */, lerp = (a, b, t) => a + (b - a) * t, io = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, out = t => 1 - (1 - t) ** 3;
let cv = null, x = null, W = 0, H = 0, K = 1, raf = 0, last = 0, tide = new Map() /* 上一个事件时谁身上有几张“潮” */; const IM = {};
/* st：bugs 每个人牌边的萤火虫，acts 正在演的几次，一名角色一份；key、last 用来判断歇着时要不要重画。
   一份里有：p 谁发动的，rings 边框，tags 牌子，sp 道具，fx 画完就没的，n 队里几个动作，q 排着队的动作，gone 已经收掉 */
let st = null;

const wide = () => W > 820, sz = (a, b) => wide() ? a : b, box = p => st.seat(p).getBoundingClientRect(), mid = b => b.left + b.width / 2, mine = p => box(p).top > H * .55, nameH = () => sz(52, 34), face = p => { const b = box(p); return {x: mid(b), y: b.top + (b.height - nameH()) * .55}; };
/* 道具停在牌的侧面，w 是道具的宽；手机贴着画像右边，不压下面的手牌数 */
function side(p, w, h) { const b = box(p); if (!wide()) return {x: b.right - w / 2 - 2, y: b.top + 11 + h / 2}; if (mine(p)) return {x: b.right + w / 2 + 8, y: b.top - 34}; return {x: mid(b) > W * .8 ? b.left - w * .32 : b.right + w * .32, y: b.top + b.height * .34}; }
const perch = (p, i) => () => { const b = box(p), s = mid(b) > W * .8 ? -1 : 1; return wide() ? {x: (s > 0 ? b.right : b.left) + s * 7, y: b.top + 44 + i * 25} : {x: b.right - 6, y: b.top + 18 + i * (W < 360 ? 9 : 13)}; };

/* 一段动作。off() 为真就停在半路 */
const run = (ms, f, off) => { if (calm) { f(1); return Promise.resolve(); } const t0 = performance.now(); return new Promise(r => { const go = now => { if (!st || off()) return; const t = Math.max(0, Math.min(1, (now - t0) / ms)); f(t); if (t < 1) requestAnimationFrame(go); else r(); }; requestAnimationFrame(go); }); };
/* 后面还有动作排着时快进，不落在对局后面 */
const tick = (a, ms, f) => run(ms * st.rate() * (a.n > 1 ? .5 : 1), f, () => a.gone);
const snd = (k, x) => CD.AUDIO.fx(k, x, st.rate());
const queue = (a, f) => { a.n++; a.q = a.q.then(() => a.gone || !st ? null : f()).then(() => { a.n--; }); };
const drop = (l, o) => { const i = l.indexOf(o); if (i >= 0) l.splice(i, 1); };
function act(k, p) { const old = st.acts.get(k); if (old) old.gone = true; const a = {k, p, rings: new Map(), tags: new Map(), sp: [], fx: [], al: 1, n: 0, q: Promise.resolve(), gone: false, over: false}; st.acts.delete(k); st.acts.set(k, a); return a; }
const lit = (a, p, c, ms = 220) => { const r = {c, a: a.rings.get(p)?.a || 0}, z = r.a; a.rings.set(p, r); return tick(a, ms, e => { r.a = lerp(z, 1, e); }); };
const tag = (a, p, s, c) => { const t = {s, c, a: 0}; a.tags.set(p, t); return tick(a, 240, e => { t.a = e; }); };
const dark = (a, p, ms = 300) => { const r = a.rings.get(p), t = a.tags.get(p); return tick(a, ms, e => { if (r) r.a = 1 - e; if (t) t.a = 1 - e; }).then(() => { if (a.rings.get(p) === r) a.rings.delete(p); if (a.tags.get(p) === t) a.tags.delete(p); }); };
const fx = (a, ms, draw) => { const f = {k: 0, draw: () => draw(f.k)}; a.fx.push(f); return tick(a, ms, e => { f.k = e; }).then(() => drop(a.fx, f)); };
async function go(a, o, to, ms, up, spin = .25) { const b = {...o}; o.at = null; await tick(a, ms, t => { const z = to(), e = io(t), u = Math.sin(e * Math.PI); o.x = lerp(b.x, z.x, e); o.y = lerp(b.y, z.y, e) - u * up; o.r = lerp(b.r || 0, z.r || 0, e) + u * spin * Math.sign(z.x - b.x || 1); }); }

/* ---------- 每帧 ---------- */
function frame(now) {
  raf = requestAnimationFrame(frame); const acts = [...st.acts.values()];
  /* 只剩歇着的萤火虫：电脑上慢慢明暗，手机上座位没挪就不重画 */
  if (!acts.length && !st.fly) { if (!st.bugs.size) return stop(); const k = [...st.bugs].map(([p, l]) => { const b = box(p); return [p.i, l.length, b.left, b.top, b.width].join(); }).join('|') + W; if (k === st.key && (!wide() || calm || now - last < 110)) return; st.key = k; } else st.key = ''; last = now;
  x.setTransform(K, 0, 0, K, 0, 0); x.clearRect(0, 0, W, H); const tags = new Map();
  for (const a of acts) for (const [p, r] of a.rings) ring(p, r.c[0], r.a * a.al);
  for (const l of st.bugs.values()) for (const o of l) { if (o.at) Object.assign(o, o.at()); pic(o, 1, now); }
  for (const a of acts) { for (const o of a.sp) { if (o.at) Object.assign(o, o.at()); pic(o, a.al, now); } for (const f of a.fx) { x.save(); x.globalAlpha = a.al; f.draw(); x.restore(); } for (const [p, t] of a.tags) { tags.delete(p); tags.set(p, [t, a.al]); } } // 一个人头上只挂最新的一块
  for (const [p, [t, al]] of tags) sign(p, t, al);
}
function pic(o, al, now) { const im = IM[o.im]; if (o.al <= 0 || !im.naturalWidth) return; const h = o.h * (o.k || 1), w = h * im.naturalWidth / im.naturalHeight; x.save(); x.globalAlpha = o.al * al; x.translate(o.x, o.y); x.rotate(o.r || 0); if (o.im === 'fly') { x.shadowColor = '#d8f24a'; x.shadowBlur = h * .6; if (!calm && wide()) x.globalAlpha *= .8 + .2 * Math.sin(now / 420 + o.ph); } else { x.shadowColor = '#000b'; x.shadowBlur = 8; } x.drawImage(im, -w / 2, -h / 2, w, h); x.restore(); }
function ring(p, c, a) { const b = box(p); x.save(); x.globalAlpha = a; x.shadowColor = c; x.shadowBlur = 16; x.strokeStyle = c; x.lineWidth = sz(4, 3); x.beginPath(); x.roundRect(b.left - 2, b.top - 2, b.width + 4, b.height + 4, 12); x.stroke(); x.stroke(); x.restore(); }
function sign(p, t, al) { const b = box(p), f = sz(17, 12), e = 1 + (1 - out(t.a)) * .8; x.save(); x.globalAlpha = al * Math.min(1, t.a * 2); x.font = `600 ${f}px system-ui,"PingFang SC",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(t.s).width + f * 1.1, h = f * 1.6; x.translate(Math.max(w / 2 + 3, Math.min(W - w / 2 - 3, mid(b))), b.top - sz(11, 0)); x.scale(e, e); x.fillStyle = t.c[0]; x.strokeStyle = DARK; x.lineWidth = 2; x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, 5); x.fill(); x.stroke(); x.fillStyle = t.c[1]; x.fillText(t.s, 0, 1); x.restore(); }
/* 火星：拖一小截尾巴飞过去 */
const spark = (a, p, q, ms) => fx(a, ms, k => { const s = p(), z = face(q); x.shadowColor = '#ffb14a'; x.shadowBlur = 10; for (let i = 0; i < 7; i++) { const e = Math.max(0, io(k) - i * .035); x.globalAlpha = a.al * (1 - i / 7); x.fillStyle = i ? '#ffb14a' : '#fff6d8'; x.beginPath(); x.arc(lerp(s.x, z.x, e), lerp(s.y, z.y, e) - Math.sin(e * Math.PI) * 60, 5 * (1 - i / 9), 0, TAU); x.fill(); } });
const bloom = (a, p) => fx(a, 760, k => { const f = face(p), im = IM.boom, w = box(p).width * sz(1.5, 1.35) * (.25 + .75 * out(Math.min(1, k * 1.9))), h = w * (im.naturalHeight / im.naturalWidth || .8); x.globalAlpha *= k < .5 ? 1 : 1 - (k - .5) * 2; if (im.naturalWidth) x.drawImage(im, f.x - w / 2, f.y - h / 2 + k * k * 10, w, h); });
const ripple = (a, p, back) => fx(a, 900, k => { const b = box(p); for (const d of [0, .22, .44]) { let q = (k - d) / .56; if (q <= 0 || q >= 1) continue; x.globalAlpha = a.al * Math.sin(q * Math.PI); if (back) q = 1 - q; x.strokeStyle = d ? '#7fd0f5' : '#e6f8ff'; x.lineWidth = sz(3.5, 2); x.beginPath(); x.ellipse(mid(b), b.bottom + sz(6, 1), b.width * (.16 + .5 * q), sz(15, 8) * (.3 + .7 * q), 0, 0, TAU); x.stroke(); } });
const scatter = (a, p, c) => fx(a, 560, k => { const f = face(p); x.globalAlpha *= 1 - k; x.fillStyle = x.shadowColor = c; x.shadowBlur = 9; for (let i = 0; i < 12; i++) { const u = i / 12 * TAU + .2, d = sz(74, 34) * out(k) * (i % 2 ? 1 : .7); x.beginPath(); x.arc(f.x + Math.cos(u) * d, f.y + Math.sin(u) * d, sz(4, 2.3), 0, TAU); x.fill(); } });
function size() { W = innerWidth; H = innerHeight; K = Math.min(2, devicePixelRatio || 1); cv.width = W * K; cv.height = H * K; if (st) { st.key = ''; for (const l of st.bugs.values()) for (const o of l) o.h = sz(40, 22); } }

/* ---------- 萤火虫 ---------- */
/* 多一只：from 有就从那里飞过来，没有（重连、快进过）就直接停好。手机上不飞 */
function hatch(p, from, wait) {
  const l = st.bugs.get(p) || st.bugs.set(p, []).get(p), o = {im: 'fly', h: sz(40, 22), al: 0, ph: l.length * 2, x: 0, y: 0, r: 0, dead: false}, to = perch(p, l.length); l.push(o); st.fly++; const off = () => o.dead, done = () => { if (st) st.fly--; o.home = true; };
  if (!from || !wide()) { if (from) snd('spark-fly', face(p).x); o.at = to; run(300, e => { o.al = e; }, () => false).then(done); return; }
  const a = face(from); Object.assign(o, a); run(1 + wait * st.rate(), () => {}, () => false).then(() => { o.al = 1; if (!o.dead) snd('spark-fly', a.x); return run(620 * st.rate(), t => { if (o.dead) return; const z = to(), e = io(t), u = Math.sin(e * Math.PI); o.x = lerp(a.x, z.x, e); o.y = lerp(a.y, z.y, e) - u * 46; o.r = u * .4; }, () => false); }).then(() => { if (!o.dead) { o.r = 0; o.at = to; } done(); });
}
function sync(G) { for (const p of G.ps) { const n = p.alive && p.m && p.m.moon ? Math.min(BUGS, p.m.moon) : 0, l = st && st.bugs.get(p), c = l ? l.length : 0; if (n > c) for (let i = c; i < n; i++) hatch(p); else if (n < c) { for (const o of l.splice(n)) o.dead = true; if (!n) st.bugs.delete(p); st.key = ''; } } }

/* ---------- 四名角色 ---------- */
function king(e) { const a = act('king', e.p), l = a.ts = e.ts.slice(); queue(a, async () => { snd('fuse-light', face(a.p).x); if (wide()) { const o = a.o = {im: 'tube', h: 108, al: 0, r: .16, k: .5}; o.at = () => { const s = side(a.p, 34, 108); return {x: s.x + (mine(a.p) ? 10 : 0), y: s.y}; }; a.sp.push(o); void tick(a, 200, t => { o.al = t; o.k = lerp(.5, 1, out(t)); }); } void lit(a, a.p, GOLD); for (const t of l) { const n = t.m && t.m.king ? t.m.king.length : 0; void lit(a, t, RED, 320); void tag(a, t, n ? `${KING} ${n}${wide() ? ' 够得着' : ''}` : '够得着', RED); } await tick(a, 320, () => {}); }); }
function burst(a, t) { queue(a, async () => { const o = a.o; if (o) { snd('fuse-rise', o.x); await spark(a, () => ({x: o.x + 8, y: o.y - 50}), t, 210); } snd('fuse-boom', face(t).x); void bloom(a, t); }); }
function moon(e) { const a = act('moon', e.p); e.ts.forEach((t, i) => { if ((st.bugs.get(t)?.length || 0) < Math.min(BUGS, t.m.moon || 1)) hatch(t, a.p, i * 140); const n = t.m.moon || 1; queue(a, async () => { if (!i) { void lit(a, a.p, GREEN); await tick(a, wide() ? 620 : 1, () => {}); } void lit(a, t, GREEN); void tag(a, t, `月 ${n}`, GREEN); await tick(a, 120, () => {}); }); }); }
function chase(e) { const t = e.ts[0], l = (st.bugs.get(t) || []).slice(); st.bugs.delete(t); const a = act('moon', e.p); a.hit = t; a.swarm = l; for (const o of l) { o.dead = true; o.at = o.at || null; a.sp.push(o); }
  queue(a, async () => { a.hum = snd('chase-circle', face(t).x); void lit(a, t, GREEN); void tag(a, t, '月光照到', GREEN); for (const o of l) { o.al = 1; o.at = null; } if (!wide()) { l.forEach((o, i) => { o.at = perch(t, i); }); return; } const from = l.map(o => ({x: o.x, y: o.y})); l.forEach((o, i) => { void (async () => { for (let turn = 0; !a.gone && a.swarm === l && !calm; turn++) await run(1100, k => { if (a.swarm !== l) return; const f = face(t), u = (i / l.length + k) * TAU, j = turn ? 1 : Math.min(1, k * 4); o.x = lerp(from[i].x, f.x + Math.cos(u) * 50, j); o.y = lerp(from[i].y, f.y + Math.sin(u) * 42, j); }, () => a.gone || a.swarm !== l); })(); }); await tick(a, 300, () => {}); }); }
function caught(a) { const t = a.hit; queue(a, async () => { const l = a.swarm || []; a.swarm = null; l.forEach(o => drop(a.sp, o)); a.hum?.(); snd('chase-hit', face(t).x); void scatter(a, t, '#d8f24a'); void lit(a, t, GOLD); await tag(a, t, '找到了', GOLD); }); }
function lost(a, s) { const t = a.hit; queue(a, async () => { const l = a.swarm || []; a.swarm = null; a.hum?.(); snd('chase-miss', face(t).x); l.forEach((o, i) => { const y = o.y, q = o.x; o.at = null; void tick(a, 900, k => { o.y = y - k * sz(120, 40); o.x = q + Math.sin(k * 6 + i * 2) * sz(18, 6) + (i - .5) * k * 40; o.al = 1 - k; }).then(() => drop(a.sp, o)); }); void lit(a, t, GREY); await tag(a, t, s, GREY); }); }
function ferry(e) { const a = act('tide', e.p), S = sz(190, 62); a.ts = e.ts.slice(); queue(a, async () => { const o = {im: 'oar', h: S, al: 0, r: .5, ...side(a.p, sz(50, 16), S)}; a.sp.push(o); void lit(a, a.p, BLUE); await tick(a, 160, t => { o.al = t; }); for (const t of a.ts) { await go(a, o, () => { const b = box(t); return {x: mid(b) + S * .2, y: b.bottom - S * .36, r: .45}; }, 300, sz(24, 8), .15); snd('ferry-dip', o.x); void ripple(a, t); await tick(a, 220, k => { o.r = .45 + Math.sin(k * Math.PI) * .22; }); } await tick(a, 240, k => { o.al = 1 - k; }); drop(a.sp, o); }); }
/* 真扣下了才写数：有“潮”的人 +1，白渡加场上的总数 */
function laid(a, t, n) { queue(a, async () => { if (t !== a.p) { void lit(a, t, BLUE); void tag(a, t, '距离 +1', BLUE); } if (!a.total) void ripple(a, a.p); a.total = n; void tag(a, a.p, `距离 +${n}`, BLUE); await tick(a, 120, () => {}); }); }
function ebb(p) { const l = [...tide.keys()], n = [...tide.values()].reduce((s, v) => s + v, 0); if (!n) return; const a = act('tide', p); queue(a, async () => { snd('ferry-back', face(p).x); for (const t of l) void ripple(a, t, true); await tick(a, 480, () => {}); void lit(a, p, GOLD); void ripple(a, p); await tag(a, p, `收回 ${n} 张`, GOLD); }); }
const EH = () => sz(60, Math.max(22, Math.min(27, 22 + (W - 320) * .07)));
function lend(e) { const a = act('guard', e.p), t = a.kin = e.ts[0], n = (/获得 (\d+) 点/.exec(e.txt) || [])[1]; queue(a, async () => { const h = EH(), w = h * .82, o = a.o = {im: 'env', h, al: 0, r: 0, ...side(a.p, w, h)}; a.sp.push(o); snd('vanguard-give', o.x); void lit(a, a.p, GOLD); await tick(a, 160, k => { o.al = k; }); await go(a, o, () => side(t, w, h), sz(560, 420), sz(30, 10)); o.at = () => side(t, w, h); void dark(a, a.p); void lit(a, t, GOLD); void tag(a, t, n ? `护盾 +${n}` : '护盾', GOLD); }); }
function back(e) { let a = st.acts.get('guard'); const t = e.ts[0], q = e.ts[1]; if (!a || a.over || !a.o) { a = act('guard', e.p); const h = EH(); a.o = {im: 'env', h, al: 1, r: 0, ...side(t, h * .82, h)}; a.sp.push(a.o); } a.kin = null; queue(a, async () => { const o = a.o; void dark(a, t); void lit(a, q, RED); void tag(a, q, `${GUARD} 1 点`, RED); await go(a, o, () => face(q), 420, sz(30, 10), .5); snd('vanguard-strike', face(q).x); void scatter(a, q, '#ffb14a'); await tick(a, 240, k => { o.k = 1 + k * .5; o.al = 1 - k; }); drop(a.sp, o); a.o = null; }); }
function spent(a) { const t = a.kin; a.kin = null; queue(a, async () => { const o = a.o; a.o = null; snd('vanguard-spent', face(t).x); void lit(a, t, GREY); void tag(a, t, '护盾没了', GREY); if (o) { const y = o.y; o.at = null; await tick(a, 480, k => { o.al = 1 - k; o.y = y + k * sz(46, 16); o.r = k * .6; }); drop(a.sp, o); } }); }

function stop() { if (!st) return; for (const a of st.acts.values()) a.gone = true; st = null; cancelAnimationFrame(raf); removeEventListener('resize', size); cv.remove(); }
function open(seat, rate) {
  if (!cv) { cv = document.createElement('canvas'); cv.id = 'props'; cv.setAttribute('aria-hidden', 'true'); x = cv.getContext('2d'); for (const n of ['tube', 'boom', 'fly', 'oar', 'env']) { const i = IM[n] = new Image(); i.onload = () => { if (st) st.key = ''; }; i.src = `art/${n}.webp?v=${CD.VER[n]}`; } }
  document.body.append(cv); st = {seat, rate, bugs: new Map(), acts: new Map(), fly: 0, key: ''}; size(); addEventListener('resize', size); raf = requestAnimationFrame(frame);
}
function finish() { for (const a of st.acts.values()) { if (a.over) continue; a.over = true; if (a.missed) queue(a, async () => { void lit(a, a.p, GREY); await tag(a, a.p, `${CHASE}失效`, GREY); }); queue(a, async () => { await tick(a, 750, () => {}); await tick(a, 350, e => { a.al = 1 - e; }); a.gone = true; if (st && st.acts.get(a.k) === a) st.acts.delete(a.k); }); } }
/* G 对局，e 事件，seat(p) 座位的元素，rate() 速度档 */
function ev(G, e, seat, rate) {
  if (e.t === 'over') { stop(); tide.clear(); return; } const need = () => { if (!st) open(seat, rate); else { st.seat = seat; st.rate = rate; } }, ts = e.ts && e.ts.length; if (st) need();
  if (e.t === 'skill' && ts) { if (e.n === KING && /^波及/.test(e.txt)) { need(); king(e); } else if (e.n.startsWith(SPARK)) { need(); moon(e); } else if (e.n === CHASE) { need(); chase(e); } else if (e.n === FERRY) { need(); ferry(e); } else if (e.n === GUARD) { need(); if (e.ts.length > 1) back(e); else lend(e); } }
  const has = new Map(G.ps.filter(p => p.alive && p.m && p.m.tideCards && p.m.tideCards.length).map(p => [p, p.m.tideCards.length]));
  if (e.t === 'note' && e.n === FERRY && tide.size) { need(); ebb(e.p); } tide = has;
  if (G.ps.some(p => p.alive && p.m && p.m.moon)) need(); if (!st) return; sync(G);
  if (/^(idle|turn|phase|cast)$/.test(e.t)) return finish();
  const on = k => { const a = st.acts.get(k); return a && !a.over ? a : null; }; let a;
  if (e.t === 'did' && (a = on('tide')) && a.ts && a.ts.includes(e.p) && has.has(e.p)) { a.ts = a.ts.slice(); laid(a, e.p, [...has.values()].reduce((s, v) => s + v, 0)); }
  if (e.t === 'dmg' && !e.lose) {
    if ((a = on('king')) && e.src === a.p && a.ts.includes(e.p)) { a.ts = a.ts.filter(q => q !== e.p); burst(a, e.p); }
    if ((a = on('moon')) && a.hit === e.p && e.src === a.p) { a.missed = false; caught(a); a.hit = null; }
    if ((a = on('guard')) && a.kin === e.p && !e.p.shield) spent(a);
  } else if (e.t === 'miss' && (a = on('moon')) && a.hit === e.p && !a.missed) { a.missed = true; lost(a, '躲开了'); } else if (e.t === 'block' && (a = on('moon')) && a.hit === e.p) { lost(a, '挡下了'); a.hit = null; }
}
CD.PROPS = {ev, stop, get state() { return st; }};
})(window);
