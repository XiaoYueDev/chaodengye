/* 全屏特效：限定技发动、觉醒技觉醒、使命技成功或失败时，盖住整个画面演一小段。
   kind：once 点灯，wake 潮起，won 放灯，lost 灯灭，底图是 art/e-kind.webp。哪次发动要演，由 G.skill 的最后一个参数定（见 docs/技能钩子.md） */
(function (root) {
'use strict';
const CD = root.CD, ART = CD.ART, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const WORD = {once: '限定技', wake: '觉醒技', won: '使命成功', lost: '使命失败'}, KINDS = {once: s => s.once, wake: s => s.tag === '觉醒技', won: s => s.quest, lost: s => s.quest};
let cur = null; // 正在演的那一段：{end}
const R = (a, b) => a + Math.random() * (b - a);
/* 飘的东西：火星往外迸，水珠往上溅，天灯往上升，雨往下落。坐标按画面宽高的比例算，大小按短边算 */
const FX = {
  once: {n: 90, make: () => { const a = R(0, 6.283), v = R(.25, 1.1); return {x: .5, y: .42, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: .25, r: R(.002, .006), life: R(.5, 1.5), at: R(0, .9), c: Math.random() < .3 ? '#ff6a2c' : '#ffd98a', tail: .05}; }},
  wake: {n: 80, make: () => ({x: R(-.05, 1.05), y: R(.75, 1.1), vx: R(-.06, .06), vy: R(-1.25, -.5), g: .7, r: R(.002, .007), life: R(.9, 1.8), at: R(0, 1.1), c: Math.random() < .25 ? '#ffe9b0' : '#d8fbff', tail: .02})},
  won: {n: 46, make: () => ({x: R(0, 1), y: R(.6, 1.15), vx: R(-.03, .03), vy: R(-.5, -.16), g: 0, r: R(.004, .015), life: 9, at: R(-.6, .7), c: '#ffc561', lamp: true})},
  lost: {n: 110, make: i => i < 88 ? {x: R(-.1, 1.1), y: R(-.3, .2), vx: -.16, vy: R(1.3, 2), g: 0, r: .0012, life: 1.2, at: R(-.6, 2), c: '#a9bccb', tail: .035} : {x: R(.4, .6), y: R(.3, .5), vx: R(-.12, .12), vy: R(.02, .16), g: .12, r: R(.002, .005), life: R(1, 2), at: R(0, .9), c: '#ff7a48', tail: .01}}
};
function particles(cv, kind, ms) {
  const x = cv.getContext('2d'), k = Math.min(1.5, devicePixelRatio || 1), W = cv.width = innerWidth * k, H = cv.height = innerHeight * k, S = Math.min(W, H), f = FX[kind], l = Array.from({length: f.n}, (_, i) => f.make(i)), t0 = performance.now(), rate = 2400 / ms; let id = 0;
  const step = now => { const T = (now - t0) / 1000 * rate; x.clearRect(0, 0, W, H); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    for (const p of l) { const t = T - p.at; if (t < 0 || t > p.life) continue; const px = (p.x + p.vx * t) * W, py = (p.y + p.vy * t + p.g * t * t / 2) * H, r = p.r * S; x.globalAlpha = Math.min(1, t * 8) * Math.min(1, (p.life - t) * 3) * .9;
      if (p.lamp) { const g = x.createRadialGradient(px, py, 0, px, py, r * 3.2); g.addColorStop(0, '#fff0c0'); g.addColorStop(.25, p.c); g.addColorStop(1, '#ff8a2000'); x.fillStyle = g; x.fillRect(px - r * 3.2, py - r * 3.2, r * 6.4, r * 6.4); continue; }
      x.strokeStyle = p.c; x.lineWidth = r * 1.6; x.beginPath(); x.moveTo(px, py); x.lineTo(px - p.vx * p.tail * W, py - (p.vy + p.g * t) * p.tail * H); x.stroke(); }
    id = requestAnimationFrame(step); };
  id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
}
function stop() { if (cur) cur.end(); }
/* o：{kind, id 角色, who 名字, title 称号, name 技能名, txt 这次发动的说明, color 职业色, ms 演多久}。演完或被点掉时返回 */
async function play(o) {
  stop(); const el = document.createElement('div'); el.id = 'grand'; el.className = `g-${o.kind}${calm ? ' calm' : ''}`; el.setAttribute('role', 'status'); el.style.setProperty('--t', o.ms + 'ms'); el.style.setProperty('--f', o.color);
  el.innerHTML = `<img class="gbg" src="${ART.src('e-' + o.kind)}" alt=""><canvas aria-hidden="true"></canvas><i class="gshade"></i><div class="gman"><div><img src="${ART.src('f-' + o.id)}" alt=""></div></div><div class="gtx"><span class="gseal"></span><b></b><em></em><p></p></div><i class="gflash"></i>`;
  const q = s => el.querySelector(s); q('.gseal').textContent = WORD[o.kind]; q('b').innerHTML = [...o.name].map((c, i) => `<u style="--i:${i}">${c}</u>`).join(''); q('b').setAttribute('aria-label', o.name); q('em').textContent = `${o.title} ${o.who}`; q('p').textContent = o.txt; q('p').hidden = !o.txt;
  let over = false, halt = null, done; const gone = new Promise(r => { done = r; }), me = cur = {end() { if (over) return; over = true; if (halt) halt(); clearTimeout(me.timer); el.remove(); removeEventListener('keydown', key, true); if (cur === me) cur = null; done(); }}, key = e => { if (/^(Escape| |Enter)$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); skip(); } };
  /* 图没载完最多等 0.3 秒，还没好就先演，图到了再补上 */
  await Promise.race([Promise.all([...el.querySelectorAll('img')].map(i => i.decode().catch(() => { i.onerror = null; }))), new Promise(r => setTimeout(r, 300))]); if (over) return;
  const t0 = performance.now(), skip = () => { if (performance.now() - t0 > 350) me.end(); }; // 刚点完“发动”的连点不算跳过
  document.body.append(el); el.onclick = skip; addEventListener('keydown', key, true); if (!calm) halt = particles(q('canvas'), o.kind, o.ms); me.timer = setTimeout(me.end, o.ms); return gone;
}
/* 开局时把场上用得到的底图和立绘先取来 */
const load = heroes => { const l = new Set(); for (const h of heroes) for (const k in KINDS) if (h.skills.some(KINDS[k])) { l.add('e-' + k); l.add('f-' + h.id); } ART.load([...l]); };
CD.GRAND = {play, stop, load};
})(window);
