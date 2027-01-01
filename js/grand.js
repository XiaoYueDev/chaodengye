/* 全屏特效：限定技发动、觉醒技觉醒、使命技成功或失败时，盖住整个画面演一小段。
   kind：once 限定技，wake 觉醒，won 使命成功，lost 使命失败。每名角色有自己的画面（SCENES），底图是 art/e-*.webp。哪次发动要演，由 G.skill 的最后一个参数定（见 docs/技能钩子.md） */
(function (root) {
'use strict';
const CD = root.CD, ART = CD.ART, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const WORD = {once: '限定技', wake: '觉醒技', won: '使命成功', lost: '使命失败'}, KINDS = {once: s => s.once, wake: s => s.tag === '觉醒技', won: s => s.quest, lost: s => s.quest};
let cur = null; // 正在演的那一段：{end}
const R = (a, b) => a + Math.random() * (b - a);
/* 每名角色自己的画面，取自 js/world.js 里的背景故事。art 底图，fx 飘的东西，move 底图怎么动，e 主色，w 字色，k 压在字后面的暗色 */
const SCENES = {
  wenbo: {once: {art: 'wenbo', fx: 'steam', move: 'rise', e: '#ffac4a', w: '#fff0cf', k: '#7a3c14'}}, // 粥铺：一锅粥、两碗两碗地盛
  keyuan: {once: {art: 'keyuan', fx: 'sail', move: 'pan', e: '#ffd27a', w: '#fff6dc', k: '#3c5a68'}}, // 船从海图里开出来，去图上没画的地方
  leidatong: {once: {art: 'leidatong', fx: 'fireworks', move: 'shake', e: '#58a8ff', w: '#fff3d6', k: '#48508c'}}, // 天亮前放的那支蓝烟火
  luoqi: {won: {art: 'luoqi-won', fx: 'coins', move: 'zoom', e: '#ffd35c', w: '#fff5cf', k: '#4d6a2c'}, lost: {art: 'luoqi-lost', fx: 'tiles', move: 'sink', e: '#7fae8c', w: '#e4efe2', k: '#5c7468'}}, // 赌桌：牌立着，或者全倒了，还剩一枚铜钱
  niudun: {once: {art: 'niudun', fx: 'forge', move: 'hit', e: '#ff8a34', w: '#ffeccb', k: '#70301a'}}, // 打铁，一锤下去
  ancheng: {once: {art: 'ancheng', fx: 'mist', move: 'wake', e: '#a8dcae', w: '#f6ffec', k: '#48664e'}}, // 雾里的老茶树，喝一口醒过来
  tiange: {won: {art: 'tiange-won', fx: 'chalk', move: 'dive', e: '#d6e8ff', w: '#ffffff', k: '#46566e'}, lost: {art: 'tiange-lost', fx: 'washed', move: 'sink', e: '#7f9cb8', w: '#dfe9f2', k: '#64748a'}}, // 石灰线穿过六道墙；画错了，巷子都是死的
  daiduo: {once: {art: 'daiduo', fx: 'tides', move: 'flip', e: '#7cc4ff', w: '#f2f8ff', k: '#46586c'}}, // 一面灰一面蓝，两条船当中
  guying: {once: {art: 'guying', fx: 'voice', move: 'pulse', e: '#ffc868', w: '#fff3d4', k: '#5c4a3c'}}, // 隔着水喊话
  wuqiao: {wake: {art: 'wuqiao', fx: 'salt', move: 'pan', e: '#c4dcff', w: '#f4f9ff', k: '#4c5a74'}}, // 盐原上的大船，桅杆绑着红嫁衣
  yuexian: {wake: {art: 'yuexian', fx: 'hook', move: 'hit', e: '#ff5a78', w: '#ffeae6', k: '#643048'}}, // 飞钩咬住船舷
  wuyang: {once: {art: 'wuyang', fx: 'patches', move: 'spin', e: '#ffc070', w: '#fff5e0', k: '#5a4658'}}, // 五色补布、五样家伙
  fuzai: {won: {art: 'fuzai-won', fx: 'papers', move: 'zoom', e: '#ffd890', w: '#fff8e4', k: '#6a4a34'}, lost: {art: 'fuzai-lost', fx: 'rain', move: 'sink', e: '#8ea6c0', w: '#e4ecf4', k: '#5c6a80'}}, // 书箱里的卷子；榜上没有，灯还亮着
  jingkuan: {wake: {art: 'jingkuan', fx: 'flood', move: 'rise', e: '#8fd0ff', w: '#f0f9ff', k: '#3c5a74'}}, // 后山的塘满了，水漫过做闸板的那块匾
  shachong: {once: {art: 'shachong', fx: 'shot', move: 'hit', e: '#ff8a34', w: '#fff0d2', k: '#7a3018'}}, // 三步短铳，一把铁砂
  niebanjia: {wake: {art: 'niebanjia', fx: 'flags', move: 'zoom', e: '#ffc95c', w: '#fff6dc', k: '#5c3c5c'}}, // 挂满小旗的货船，船头的拨浪鼓
  suifeng: {once: {art: 'suifeng', fx: 'caulk', move: 'hit', e: '#8fd4ff', w: '#eef9ff', k: '#3a5470'}}, // 舱里漏水，圆舱盖堵上去，沥青封住一圈
  qinjie: {won: {art: 'qinjie-won', fx: 'ropes', move: 'zoom', e: '#8fd8ff', w: '#effaff', k: '#34506e'}, lost: {art: 'qinjie-lost', fx: 'frayed', move: 'sink', e: '#93a9bc', w: '#e4ecf2', k: '#5a6878'}} // 石桩上的结越挣越紧，船都拉住了；晒白的断绳，沉在水里的斧子
};
/* 还没画自己底图的角色先用这四张通用的 */
const PLAIN = {once: {art: 'once', fx: 'forge', move: 'zoom', e: '#ffb347', w: '#fff1c9', k: '#a8300c'}, wake: {art: 'wake', fx: 'salt', move: 'zoom', e: '#5fe0e6', w: '#e9fdff', k: '#3c5c66'}, won: {art: 'won', fx: 'steam', move: 'rise', e: '#ffc95c', w: '#fff1c9', k: '#5c4c34'}, lost: {art: 'lost', fx: 'washed', move: 'sink', e: '#8398a8', w: '#dde5ea', k: '#5c6a78'}};
const scene = (id, kind) => SCENES[id]?.[kind] || PLAIN[kind];

/* 飘的东西。每样先列出全部颗粒：x、y 起点，vx、vy 速度，g 下坠，r 大小，at 几时出现，life 多久（秒，按整段 2.4 秒算），s 形状。
   坐标按画面宽高的比例，大小按短边；F 是底图的中心在画面哪里 */
const pick = a => a[Math.random() * a.length | 0], many = (n, f) => Array.from({length: n}, (_, i) => f(i));
const puff = (x, y, c, o) => ({s: 'puff', x, y, vx: R(-.05, .05), vy: R(-.3, -.1), g: 0, r: R(.07, .16), a: .2, c, at: R(-.8, 1.4), life: R(1.2, 2.2), ...o});
const spray = (x, y, a, v, c, o) => ({s: 'line', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: .5, r: R(.002, .006), c, tail: .05, at: 0, life: R(.4, 1.1), ...o});
const sheet = (x, y, c, o) => ({s: 'sheet', x, y, vx: R(-.1, .1), vy: R(-.6, -.2), g: 0, r: R(.018, .045), q: R(1.2, 1.7), spin: R(-4, 4), flip: R(2, 6), c, at: R(0, 1), life: R(1.2, 2.2), ...o});
const rain = n => many(n, () => ({s: 'line', x: R(-.1, 1.2), y: R(-.3, .1), vx: -.16, vy: R(1.3, 2), g: 0, r: .0012, c: '#b4c8da', tail: .035, at: R(-.6, 2.2), life: 1.2}));
const FX = {
  steam: F => many(40, () => puff(F.x + R(-.28, .28), F.y + R(-.05, .4), pick(['#ffe6bd', '#ffcf8a', '#fff4e0']))),
  sail: F => [...many(46, () => ({s: 'line', x: R(-.6, .2), y: R(0, 1), vx: R(1.2, 2.4), vy: R(-.12, 0), g: 0, r: R(.001, .003), c: pick(['#ffffff', '#ffe4a8', '#9fe4e8']), tail: .09, at: R(0, 1.9), life: 1.1})), ...many(12, () => sheet(R(-.2, .3), R(.2, 1), pick(['#e8cd9a', '#d9b87c']), {vx: R(.5, 1), vy: R(-.4, -.1)}))],
  fireworks: F => [[0, 0, '#58a8ff'], [.18, -.2, '#ffd98a'], [-.16, -.12, '#ff5f6e'], [.1, .2, '#ffd98a'], [-.05, -.26, '#7cc0ff'], [.24, .08, '#ff5f6e']].flatMap(([dx, dy, c], i) => many(34, j => { const v = R(.24, .42); return spray(F.x + dx, F.y - .1 + dy, j / 34 * 6.283, v, Math.random() < .2 ? '#fff' : c, {at: .1 + i * .3, g: .22, life: R(.6, 1.1), r: R(.002, .004), tail: .12}); })),
  coins: F => many(44, () => ({s: 'coin', x: F.x + R(-.12, .12), y: F.y + .1, vx: R(-.35, .35), vy: R(-1.5, -.8), g: 1.7, r: R(.012, .028), flip: R(5, 12), spin: 0, at: R(.1, 1.1), life: 2, c: '#ffd257'})),
  tiles: F => [...many(12, () => sheet(F.x + R(-.35, .3), R(-.3, 0), '#f1ead8', {vx: R(-.06, .06), vy: R(.1, .3), g: 1, q: 1.4, r: R(.016, .03), spin: R(-6, 6), flip: 0, at: R(.2, 1.2), life: 1.8})), ...many(14, () => puff(F.x + R(-.3, .3), F.y + R(0, .3), '#8fa89a', {a: .13}))],
  forge: F => [.14, .88].flatMap(t => many(70, () => spray(F.x, F.y + .06, R(-3.3, .15), R(.3, 1.3), pick(['#ffd98a', '#ff8a34', '#fff2c8', '#ff6424']), {at: t + R(0, .1), g: 1.1, life: R(.5, 1.2)}))),
  mist: F => [...many(34, i => puff(F.x + R(-.1, .1), R(.1, 1), '#dfeee0', {vx: (i % 2 ? 1 : -1) * R(.15, .45), vy: R(-.05, .02), r: R(.16, .3), a: .3, at: R(-.7, .1), life: R(1.1, 1.8)})), ...many(16, () => sheet(R(.2, 1.1), R(-.2, .5), pick(['#6fae62', '#8cc474', '#4f8c50']), {vx: R(-.25, -.08), vy: R(.15, .35), q: 2.6, leaf: true, r: R(.01, .02), at: R(.3, 1.4)}))],
  chalk: F => [...many(44, () => puff(F.x + R(-.05, .05), R(F.y, 1), '#ffffff', {vx: R(-.2, .2), vy: R(-.16, .02), r: R(.03, .09), a: .2, at: R(.2, 1.3)})), ...many(26, () => spray(F.x, F.y, R(0, 6.283), R(.3, .9), '#eef4ff', {at: R(.7, .95)}))],
  washed: F => [...rain(100), ...many(18, () => puff(F.x + R(-.35, .35), F.y + R(-.1, .4), '#dbe6f0', {vy: R(.02, .16), a: .1, r: R(.04, .1)}))],
  tides: F => many(110, i => { const up = i % 2; return {s: 'line', x: up ? R(F.x, 1.1) : R(-.1, F.x), y: up ? R(.8, 1.2) : R(-.2, .3), vx: 0, vy: up ? R(-1, -.4) : R(.4, 1), g: 0, r: R(.001, .004), c: up ? pick(['#4fb0ff', '#bfe6ff']) : pick(['#c9ced4', '#f0f2f4']), tail: .06, at: R(-.3, 1.8), life: 1.3}; }),
  voice: F => [...many(8, i => ({s: 'ring', x: F.x, y: F.y, c: ['#ffd98a', '#ff7a6a', '#6fe0d0', '#c69aff'][i % 4], r: .006, v: .75, at: .1 + i * .24, life: 1.2})), ...many(20, () => sheet(F.x, F.y, pick(['#e8483c', '#f4c03c', '#3cb8a8', '#9a5ad0']), {vx: R(-.5, .5), vy: R(-.5, .4), q: 3, r: R(.008, .018), at: R(.1, 1.3)}))],
  salt: F => [...many(120, () => ({s: 'line', x: R(.9, 1.7), y: R(.2, 1.1), vx: R(-2, -1), vy: R(-.1, .06), g: 0, r: R(.001, .0035), c: pick(['#ffffff', '#dce8ff', '#8fa4c8']), tail: .04, at: R(-.3, 1.8), life: 1.3})), ...many(3, i => sheet(1.1, .2 + i * .22, '#d43a34', {vx: R(-1, -.7), vy: R(-.1, .1), q: 4.5, r: .022, at: .3 + i * .5}))],
  hook: F => [{s: 'beam', x: -.05, y: .25, tx: F.x - .02, ty: F.y - .02, c: '#c99a62', r: .012, at: .1, life: 1.4, d: .28}, ...[.38, .88].flatMap(t => many(26, () => sheet(F.x, F.y, pick(['#b87a44', '#8c5630', '#d9a066']), {vx: R(-.7, .7), vy: R(-.9, .2), g: 1.4, q: 4, r: R(.004, .012), spin: R(-12, 12), flip: 0, at: t, life: R(.6, 1.2)}))), ...many(40, () => ({s: 'line', x: R(-.5, .3), y: R(0, 1), vx: R(1.4, 2.6), vy: R(.1, .3), g: 0, r: R(.001, .003), c: pick(['#ff4a5c', '#b060ff', '#ffd0d8']), tail: .1, at: R(.1, 1.8), life: 1}))],
  patches: F => many(50, i => sheet(F.x, F.y, ['#d8413c', '#9350c8', '#3f78d8', '#e8a030', '#3f9c5c'][i % 5], {orb: R(.12, .62), ang: i / 50 * 6.283, w: 2.4, at: R(-.2, .5), life: 2.6, r: R(.014, .034)})),
  papers: F => many(40, () => sheet(F.x + R(-.1, .1), F.y + .25, pick(['#e8d8b4', '#d9c59a', '#f0e4c8']), {a: .6, vx: pick([-1, 1]) * R(.15, .5), vy: R(-1, -.4), at: R(0, 1.4)})),
  flood: F => [...many(70, () => spray(F.x + R(-.25, .25), F.y + R(-.02, .1), R(-2.6, -.5), R(.3, .9), pick(['#ffffff', '#bfe6ff', '#7cc4ff']), {at: R(0, 1.4), g: 1.3, life: R(.8, 1.4), r: R(.0015, .004), tail: .03})), ...many(26, () => puff(F.x + R(-.4, .4), F.y + R(.1, .4), '#dff2ff', {vy: R(.02, .2), a: .16, at: R(-.4, 1.5)}))],
  shot: F => [.12, .8].flatMap(t => [...many(60, () => spray(F.x, F.y + .04, R(0, 6.283), R(.5, 1.6), pick(['#ffd98a', '#ff8a34', '#fff2c8']), {at: t + R(0, .08), g: .3, life: R(.4, .9)})), ...many(8, () => puff(F.x + R(-.2, .2), F.y + R(-.1, .2), '#ffb478', {a: .16, at: t + R(0, .3), vy: R(-.2, -.05)}))]),
  caulk: F => [...many(70, () => ({s: 'line', x: R(-.1, 1.1), y: R(-.1, 1), vx: (F.x - .5) * .4 + R(-.5, .5), vy: R(.3, 1), g: 1, r: R(.0015, .004), c: pick(['#bfe6ff', '#ffffff', '#7cc4ff']), tail: .05, at: R(-.2, .5), life: R(.4, .8)})), ...many(80, () => spray(F.x, F.y, R(0, 6.283), R(.4, 1.1), pick(['#ffb050', '#ff8a34', '#fff2c8']), {at: .62 + R(0, .1), g: .5, life: R(.5, 1)})), ...[.62, .8, 1.05].map((at, i) => ({s: 'ring', x: F.x, y: F.y, c: i ? '#9fdcff' : '#ffb050', r: .008, v: .8, at, life: 1.2}))],
  ropes: F => [...many(12, i => { const a = i / 12 * 6.283 + .2; return {s: 'beam', x: F.x + Math.cos(a) * 1.1, y: F.y + Math.sin(a) * 1.1, tx: F.x + Math.cos(a) * .08, ty: F.y + Math.sin(a) * .1, c: i % 3 ? '#8fd8ff' : '#c9a06a', r: i % 3 ? .004 : .008, at: .05 + i * .05, life: 1.3, d: .3}; }), ...many(80, () => spray(F.x, F.y, R(0, 6.283), R(.4, 1.3), pick(['#dff6ff', '#8fd8ff', '#ffffff']), {at: .85 + R(0, .12), g: .2, life: R(.5, 1.1)})), {s: 'ring', x: F.x, y: F.y, c: '#bfeaff', r: .009, v: .9, at: .85, life: 1.1}],
  frayed: F => [...rain(80), ...many(26, () => sheet(F.x + R(-.25, .25), F.y + R(-.3, .1), pick(['#d8d2c0', '#bfe0f0', '#a89878']), {vx: R(-.12, .12), vy: R(.08, .3), q: 3, r: R(.003, .009), at: R(0, 1.3)}))],
  flags: F => many(46, i => sheet(F.x + R(-.2, .2), F.y + R(-.2, .2), ['#d8413c', '#e8b030', '#2fa398', '#8a50c0'][i % 4], {vx: pick([-1, 1]) * R(.2, .7), vy: R(-.5, .3), q: 2, r: R(.01, .026), at: R(-.1, 1.4)})),
  rain: F => [...rain(100), ...many(12, () => sheet(R(.2, 1), R(-.3, 0), '#d9d6cc', {vx: R(-.15, 0), vy: R(.3, .6), at: R(0, 1.2)}))]
};
const DRAW = {
  line(x, p, t, W, H, r) { const a = (p.x + p.vx * t) * W, b = (p.y + p.vy * t + p.g * t * t / 2) * H; x.strokeStyle = p.c; x.lineWidth = r * 1.6; x.beginPath(); x.moveTo(a, b); x.lineTo(a - p.vx * p.tail * W, b - (p.vy + p.g * t) * p.tail * H); x.stroke(); },
  puff(x, p, t, W, H, r) { const a = (p.x + p.vx * t) * W, b = (p.y + p.vy * t) * H, q = r * (1 + t * .7), g = x.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, p.c); g.addColorStop(1, p.c + '00'); x.fillStyle = g; x.fillRect(a - q, b - q, q * 2, q * 2); },
  sheet(x, p, t, W, H, r) { let a, b; if (p.orb) { const n = p.ang + t * p.w, S = Math.min(W, H) * p.orb * Math.min(1, .3 + t * .6); a = p.x * W + Math.cos(n) * S * 1.3; b = p.y * H + Math.sin(n) * S; } else { a = (p.x + p.vx * t) * W; b = (p.y + p.vy * t + p.g * t * t / 2) * H; }
    x.save(); x.translate(a, b); x.rotate(p.spin * t + p.x * 9); x.scale(1, p.flip ? .25 + .75 * Math.abs(Math.cos(p.flip * t)) : 1); x.fillStyle = p.c; if (p.leaf) { x.beginPath(); x.ellipse(0, 0, r * p.q / 2, r / 2, 0, 0, 7); x.fill(); } else x.fillRect(-r * p.q / 2, -r / 2, r * p.q, r); x.restore(); },
  coin(x, p, t, W, H, r) { const a = (p.x + p.vx * t) * W, b = (p.y + p.vy * t + p.g * t * t / 2) * H, k = Math.max(.12, Math.abs(Math.cos(p.flip * t))); x.fillStyle = '#a8701c'; x.beginPath(); x.ellipse(a, b + r * .12, r * k, r, 0, 0, 7); x.fill(); x.fillStyle = p.c; x.beginPath(); x.ellipse(a, b, r * k, r, 0, 0, 7); x.fill(); x.fillStyle = '#7a4c10'; x.fillRect(a - r * k * .26, b - r * .26, r * k * .52, r * .52); },
  ring(x, p, t, W, H, r) { const q = Math.max(W, H) * p.v * t; x.strokeStyle = p.c; x.lineWidth = r * (1.6 - t); x.beginPath(); x.ellipse(p.x * W, p.y * H, q, q * .62, 0, 0, 7); x.stroke(); },
  /* 从一头射到另一头的一道：飞钩的缆绳 */
  beam(x, p, t, W, H, r) { const k = 1 - (1 - Math.min(1, t / p.d)) ** 3, a = p.x * W, b = p.y * H; x.strokeStyle = p.c; x.lineWidth = r; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (p.tx - p.x) * W * k, b + (p.ty - p.y) * H * k); x.stroke(); }
};
const SOLID = /sheet|coin|beam/; // 实物不发光
function particles(cv, fx, ms) {
  const x = cv.getContext('2d'), k = Math.min(1.5, devicePixelRatio || 1), W = cv.width = innerWidth * k, H = cv.height = innerHeight * k, S = Math.min(W, H), l = FX[fx](W > H ? {x: .65, y: .5} : {x: .5, y: .62}), t0 = performance.now(), rate = 2400 / ms; let id = 0; x.lineCap = 'round';
  const step = now => { const T = (now - t0) / 1000 * rate; x.clearRect(0, 0, W, H);
    for (const p of l) { const t = T - p.at; if (t < 0 || t > p.life) continue; x.globalCompositeOperation = SOLID.test(p.s) || p.s === 'puff' ? 'source-over' : 'lighter'; x.globalAlpha = Math.min(1, t * 8) * Math.min(1, (p.life - t) * 3) * (p.a || .92); DRAW[p.s](x, p, t, W, H, p.r * S); }
    id = requestAnimationFrame(step); };
  id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
}
function stop() { if (cur) cur.end(); }
/* o：{kind, id 角色, who 名字, title 称号, name 技能名, say 这次说的台词，txt 这次发动的说明, color 职业色, ms 演多久}。演完或被点掉时返回 */
async function play(o) {
  stop(); const sc = scene(o.id, o.kind), el = document.createElement('div'); el.id = 'grand'; el.className = `g-${o.kind} m-${sc.move}${calm ? ' calm' : ''}`; el.setAttribute('role', 'status'); el.style.setProperty('--t', o.ms + 'ms'); el.style.setProperty('--f', o.color); for (const k of 'ewk') el.style.setProperty('--' + k, sc[k]);
  el.innerHTML = `<img class="gbg" src="${ART.src('e-' + sc.art)}" alt=""><i class="gshade"></i><div class="gman"><div><img src="${ART.src('f-' + o.id)}" alt=""></div></div><canvas aria-hidden="true"></canvas><div class="gtx"><span class="gseal"></span><b></b><em></em><q></q><p></p></div><i class="gflash"></i>`;
  const q = s => el.querySelector(s); q('.gseal').textContent = WORD[o.kind]; q('b').innerHTML = [...o.name].map((c, i) => `<u style="--i:${i}">${c}</u>`).join(''); q('b').setAttribute('aria-label', o.name); q('em').textContent = `${o.title} ${o.who}`; q('q').textContent = o.say || ''; q('q').hidden = !o.say; q('p').textContent = o.txt; q('p').hidden = !o.txt;
  let over = false, halt = null, done; const gone = new Promise(r => { done = r; }), me = cur = {end() { if (over) return; over = true; if (halt) halt(); clearTimeout(me.timer); el.remove(); removeEventListener('keydown', key, true); if (cur === me) cur = null; done(); }}, key = e => { if (/^(Escape| |Enter)$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); skip(); } };
  /* 图没载完最多等 0.3 秒，还没好就先演，图到了再补上 */
  await Promise.race([Promise.all([...el.querySelectorAll('img')].map(i => i.decode().catch(() => { i.onerror = null; }))), new Promise(r => setTimeout(r, 300))]); if (over) return;
  const t0 = performance.now(), skip = () => { if (performance.now() - t0 > 350) me.end(); }; // 刚点完“发动”的连点不算跳过
  document.body.append(el); el.onclick = skip; addEventListener('keydown', key, true); if (!calm) halt = particles(q('canvas'), sc.fx, o.ms); me.timer = setTimeout(me.end, o.ms); return gone;
}
/* 开局时把场上用得到的底图和立绘先取来 */
const load = heroes => { const l = new Set(); for (const h of heroes) for (const k in KINDS) if (h.skills.some(KINDS[k])) { l.add('e-' + scene(h.id, k).art); l.add('f-' + h.id); } ART.load([...l]); };
CD.GRAND = {play, stop, load, SCENES};
})(window);
