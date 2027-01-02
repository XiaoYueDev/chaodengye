/* 声音：对局配乐断网时实时合成；首页、世界故事、角色介绍放 music/ 里的两首歌。音效的配方在 sounds.js，首页载完才取，第一次点击后趁空闲逐个合成好。
   线路：音效 → 左右声道 → 音效音量 →（一份进混响）→ 压缩器 → 总开关；音乐 → 音乐音量 → 遇到大动静时自动让一让 → 总开关。 */
(function (root) {
'use strict';
const CD = root.CD = root.CD || {}, node = typeof document === 'undefined';
let ac, W, noiseBuf, on = true, step = 0, vol = {music: .7, fx: .7, voice: .8}; const curve = v => v * v / .49; // 滑条 0.7 是原来的音量
const now = () => ac.currentTime;
/* 搭线路。测试时可以换成离线的声卡 */
function wire(ac) {
  const G = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, w = {};
  w.master = G(1, ac.destination); const c = ac.createDynamicsCompressor(); c.threshold.value = -14; c.knee.value = 8; c.ratio.value = 4; c.attack.value = .004; c.release.value = .18; c.connect(w.master);
  w.fx = G(curve(vol.fx) * 1.1, c); w.say = G(curve(vol.voice), c); /* 角色语音，js/speech.js 用 */ w.duck = G(1, w.master); w.music = G(.21 * curve(vol.music), w.duck); w.tide = G(.7 * curve(vol.music), w.duck); w.song = G(.5 * curve(vol.music), w.duck);
  const L = ac.sampleRate * 1.3 | 0, ir = ac.createBuffer(2, L, ac.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < L; i++) { const x = i / L; y += (Math.random() * 2 - 1 - y) * (.5 - .38 * x); d[i] = i < 400 ? 0 : y * Math.pow(1 - x, 3.2); } }
  const cv = ac.createConvolver(); cv.buffer = ir; w.room = G(.34, cv); cv.connect(w.fx); return w;
}
function init() {
  const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
  if (!ac) {
    ac = new AC(); W = wire(ac); W.master.gain.value = on ? 1 : 0; noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const dl = ac.createDelay(1), fb = ac.createGain(); dl.delayTime.value = .42; fb.gain.value = .34; W.music.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(W.duck);
    // 潮声：缓慢起伏的滤波噪声
    const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); n.buffer = noiseBuf; n.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .035; l.frequency.value = .09; lg.gain.value = .022; l.connect(lg); lg.connect(g.gain); n.connect(f); f.connect(g); g.connect(W.tide); n.start(); l.start();
    setInterval(tick, 480); load().then(brew); sing(); if (due) begin(...due);
  }
  wake();
}
/* 手机上切走再回来、来电话之后，声音会被系统停掉：回到页面或再点一下就接上 */
const wake = () => { if (ac && ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {}); };
if (!node) { document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend().catch(() => {}); else wake(); }); for (const t of ['pointerup', 'keydown']) document.addEventListener(t, wake, {passive: true}); }

/* ---------- 音乐：五声音阶随机游走，每八拍落回主音 ---------- */
function tone(f, t, dur, v, type) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(W.music); o.start(t); o.stop(t + dur + .05); }
const SC = [146.8, 174.6, 196, 220, 261.6, 293.7, 349.2, 392, 440, 523.3]; let pos = 4;
let match = null, finished = false, due = null;
/* left：现在还剩几个人，联机断线回来时会少于 total。声卡要等第一次点按才有，没有就先记着，init 里补上 */
function begin(total, left = total) {
  end(); finished = false;
  if (!ac) { due = [total, left]; return; }
  if (!CD.battle) return;
  match = CD.battle(ac, W.song, fetchSong, total, left);
  if (on && vol.music) match.step();
  if (on && vol.fx) loadTable();
}
function end() { if (match) match.stop(); match = null; due = null; finished = true; }
function tick() {
  if (match && on && vol.fx) loadTable();
  if (match && on && vol.music && !document.hidden) match.step();
  if (match?.playing || (finished && !tune)) return;
  if (held || tune && !sad.has(tune) || !on || !vol.music || document.hidden || ac.state !== 'running') return; const b = step++ % 16, t = now() + .02; if (b === 0) { tone(73.4, t, 3.4, .5, 'sine'); pos = [2, 4, 5][step % 3]; } if (b === 8) tone([98, 110, 87.3][(step >> 4) % 3], t, 3, .42, 'sine');
  if (b % 2 === 0 ? Math.random() < .68 : Math.random() < .2) { pos = Math.max(0, Math.min(9, pos + [-2, -1, -1, 1, 1, 2][Math.random() * 6 | 0])); tone(SC[pos], t, 1.7, .3, 'triangle'); tone(SC[pos] * 2, t, .7, .07, 'sine'); } }
/* ---------- 歌：哪一页放哪首由 ui.js 定，换页时淡入淡出，回来接着上次的地方唱。取不到就退回合成的音乐 ---------- */
let tune = '', cur = null, held = false; const spot = {}, sad = new Set(), getting = new Map(), raw = new Map(), tideV = () => tune && !sad.has(tune) ? 0 : .7 * curve(vol.music);
function decode(b) { const OC = root.OfflineAudioContext || root.webkitOfflineAudioContext; let c; try { c = new OC(2, 1, 32000); } catch (e) { c = ac; } /* 降到 32000 赫兹，手机上省内存 */ return new Promise((ok, no) => { const r = c.decodeAudioData(b, ok, no); if (r) r.then(ok, no); }); }
/* 整首取下来再放：联机服务器和本地缓存都不支持分段取，Safari 直接放文件会没声音 */
function bytes(k) { let p = raw.get(k); if (!p) { p = fetch(document.getElementById('song-' + k).href).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }); raw.set(k, p); p.catch(() => raw.delete(k)); } return p; }
function fetchSong(k) { let p = getting.get(k); if (!p) { p = bytes(k).then(b => { raw.delete(k); return decode(b); }); getting.set(k, p); const done = () => getting.delete(k); p.then(done, done); } return p; }
function hush() { if (!cur) return; const {k, s, g, at, d} = cur, t = now(); spot[k] = (t - at) % d; cur = null; g.gain.setTargetAtTime(0, t, .35); s.onended = () => g.disconnect(); s.stop(t + 2); }
function sing() {
  if (!ac || held) return; W.tide.gain.setTargetAtTime(tideV(), now(), .4); if (!tune) { hush(); return; } if (cur && cur.k === tune || !on || !vol.music) return; const k = tune;
  fetchSong(k).then(b => { if (held || tune !== k || cur && cur.k === k) return; hush(); const s = ac.createBufferSource(), g = ac.createGain(), t = now(), from = spot[k] || 0; s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(1, t, from ? .5 : .05); s.connect(g); g.connect(W.song); s.start(t, from); cur = {k, s, g, at: t - from, d: b.duration}; sad.delete(k); W.tide.gain.setTargetAtTime(0, t, .4); if (k === 'main') bytes('heroes').catch(() => {}); /* 下一首先取好，点开始不用等 */ })
    .catch(() => { if (tune === k) hush(); sad.add(k); W.tide.gain.setTargetAtTime(tideV(), now(), .4); });
}
/* from：不接着上次，改从第几秒唱起 */
function song(k, from) { if (k && (match || due)) end(); if (from != null) { if (cur && cur.k === k) hush(); spot[k] = from; if (k === tune) sing(); } if (k === tune) return; tune = k; sad.delete(k); sing(); }
/* 人物展览用：again 从头放；at 放到第几秒（没在放是 null）；hold 停住，松开后接着放；quiet 这首歌现在出不了声 */
function again(k) { if (cur && cur.k === k) hush(); spot[k] = 0; if (k === tune) sing(); else song(k); }
const at = k => cur && cur.k === k ? Math.max(0, now() - cur.at) % cur.d : null, quiet = k => !ac || !on || !vol.music || sad.has(k);
function hold(v) { held = v; if (v) hush(); else sing(); }
/* 浏览器一般要等第一次点击才准出声；常来的人可能已被放行，那就一打开就放 */
function greet() { const AC = root.AudioContext || root.webkitAudioContext; if (ac || !on || !vol.music || !AC) return; bytes('main').catch(() => {}); /* 先取好，一点就能唱 */ const c = new AC(); setTimeout(() => { const ok = c.state === 'running'; c.close().catch(() => {}); if (ok) init(); }, 400); }
function duck(to, sec) { const g = W.duck.gain, t = now(); g.cancelScheduledValues(t); g.setTargetAtTime(to, t, .04); g.setTargetAtTime(1, t + sec, .35); }

/* ---------- 音效：合成、存好、播放 ---------- */
let loading = null; const bufs = new Map(), queue = [];
function load() { return loading ||= new Promise(ok => { if (CD.VOICE) { ok(); return; } const s = document.createElement('script'); s.src = document.getElementById('voices').href; s.onload = ok; s.onerror = () => { loading = null; }; document.head.append(s); }); }
function make(key, i) { let l = bufs.get(key); if (!l) bufs.set(key, l = []); if (l[i]) return l[i]; const d = CD.VOICE.render(key, i + 1), b = ac.createBuffer(1, d.length, CD.VOICE.SR); b.getChannelData(0).set(d); return l[i] = b; }
let brewing = false;
function brew() { // 每次只合成一条，不卡画面
  if (brewing || !ac || !CD.VOICE) return; if (!brew.all) { brew.all = true; for (const [k, v] of Object.entries(CD.VOICE.V)) for (let i = 0; i < v.k; i++) queue.push([k, i]); }
  brewing = true; const go = () => { const x = queue.shift(); if (!x) { brewing = false; return; } make(...x); setTimeout(go, 12); }; setTimeout(go, 200);
}
// 单声道音效合集，索引单位为 32 kHz 采样点。每条之间留 100 ms 防串音。
// 尚未解码或离线时沿用原合成音，角色技能和登场始终使用原配方。
const table = {
  'hit-none': [0, 9600, 3],
  'hit-blade': [38400, 24000, 3],
  'hit-heavy': [120000, 14400, 3],
  'hit-pole': [172800, 16000, 3],
  'hit-bow': [230400, 16000, 3],
  'hit-box': [288000, 12800, 3],
  'hit-fan': [336000, 16000, 3],
  'flame': [393600, 22400, 2],
  'spark': [444800, 17600, 2],
  'dodge': [486400, 11200, 3],
  'soup': [529600, 30400, 2],
  'edge': [596800, 27200, 2],
  'salve': [657600, 30400, 2],
  'dig': [724800, 19200, 2],
  'snatch': [769600, 22400, 2],
  'toss': [820800, 25600, 2],
  'duel': [878400, 28800, 2],
  'clash': [942400, 19200, 3],
  'blaze': [1009600, 30400, 2],
  'borrow': [1076800, 25600, 2],
  'market': [1134400, 28800, 2],
  'lantern': [1198400, 51200, 2],
  'din': [1307200, 36800, 2],
  'tide': [1387200, 44800, 2],
  'cable': [1483200, 24000, 2],
  'clear': [1537600, 41600, 2],
  'fog': [1627200, 35200, 2],
  'famine': [1704000, 24000, 2],
  'storm': [1758400, 44800, 2],
  'eq-blade': [1854400, 30400, 2],
  'eq-frost': [1921600, 32000, 2],
  'eq-heavy': [1992000, 25600, 2],
  'eq-pole': [2049600, 22400, 2],
  'eq-bow': [2100800, 24000, 2],
  'eq-box': [2155200, 16000, 2],
  'eq-fan': [2193600, 19200, 2],
  'eq-mirror': [2238400, 32000, 2],
  'eq-wood': [2308800, 16000, 2],
  'eq-cape': [2347200, 19200, 2],
  'eq-robe': [2392000, 24000, 2],
  'eq-bell': [2446400, 38400, 2],
  'eq-boots': [2529600, 16000, 2],
  'hurt': [2568000, 9600, 3],
  'hurt-cut': [2606400, 12800, 3],
  'hurt-blunt': [2654400, 14400, 3],
  'hurt-arrow': [2707200, 12800, 3],
  'hurt-wave': [2755200, 20800, 2],
  'hurt-din': [2803200, 12800, 2],
  'hurt-fire': [2835200, 24000, 2],
  'hurt-bolt': [2889600, 28800, 2],
  'big': [2953600, 30400, 2],
  'lose': [3020800, 20800, 2],
  'heal': [3068800, 38400, 2],
  'shield': [3152000, 32000, 2],
  'shieldhit': [3222400, 22400, 2],
  'block': [3273600, 19200, 2],
  'miss': [3318400, 9600, 3],
  'dying': [3356800, 36800, 2],
  'die': [3436800, 76800, 2],
  'my': [3596800, 35200, 2],
  'round': [3673600, 64000, 2],
  'draw': [3808000, 3520, 3],
  'discard': [3828160, 4160, 3],
  'move': [3850240, 8960, 2],
  'flip': [3874560, 30400, 2],
  'contest': [3941760, 22400, 2],
  'cwin': [3992960, 22400, 2],
  'close': [4044160, 19200, 2],
  'pool': [4088960, 17600, 2],
  'take': [4130560, 9600, 3],
  'gift': [4168960, 22400, 2],
  'bane': [4220160, 24000, 2],
  'show': [4274560, 19200, 2],
  'yes': [4319360, 44800, 2],
  'no': [4415360, 32000, 2],
  'mark': [4485760, 9600, 3],
  'ask': [4524160, 19200, 1],
  'askhit': [4546560, 19200, 1],
  'win': [4568960, 96000, 1],
  'fail': [4668160, 89600, 1],
  'even': [4760960, 64000, 1],
  'pick': [4828160, 2880, 3],
  'drop': [4846400, 2880, 2],
  'aim': [4858560, 9600, 2],
  'ok': [4884160, 8000, 2],
  'cancel': [4906560, 6400, 2],
  'end': [4925760, 16000, 2],
  'nope': [4964160, 6400, 2],
  'judge': [4983360, 11520, 1],
  'judged': [4998080, 11520, 1],
  'fac': [5012800, 23040, 1],
  'cast': [5039040, 11520, 1],
  'pickcard': [5053760, 11520, 1],
};
/* 台面特效（js/sword.js 等）里道具自己的声音，合集是 music/fx.mp3，写法同上。没取到就不出声 */
const fxTable = {
  'supreme-line': [0, 25600, 1],
  'debt-drink': [28800, 28800, 1],
  'debt-pay': [60800, 12800, 1],
  'gate-fly': [76800, 16000, 1],
  'gate-hit': [96000, 25600, 2],
  'fuse-light': [153600, 22400, 1],
  'fuse-boom': [179200, 28800, 3],
  'chase-hit': [275200, 19200, 1],
  'ferry-back': [297600, 28800, 1],
  'vanguard-strike': [329600, 19200, 1],
  'fuse-rise': [352000, 8000, 2],
  'dusk-fly': [374400, 19200, 2],
  'dusk-block': [419200, 28800, 1],
  'maple-follow': [451200, 25600, 1],
  'thousandedge-start': [480000, 12800, 1],
  'thousandedge-beat': [496000, 11200, 3],
  'thousandedge-count': [539200, 9600, 2],
  'vanguard-give': [564800, 25600, 1],
  'vanguard-spent': [593600, 16000, 1],
  'supreme-draw': [612800, 19200, 1],
  'supreme-fly': [635200, 16000, 2],
  'supreme-hit': [673600, 19200, 2],
  'supreme-miss': [718400, 19200, 1],
  'debt-push': [740800, 22400, 1],
  'gate-land': [766400, 16000, 2],
  'gate-miss': [804800, 16000, 1],
  'spark-fly': [824000, 22400, 2],
  'chase-circle': [875200, 38400, 1],
  'chase-miss': [916800, 27200, 1],
  'ferry-dip': [947200, 25600, 3],
};
let bank, fxBank, pending = false, retryAt = 0;
function loadTable() {
  if (bank && fxBank || pending || now() < retryAt) return;
  pending = true;
  const get = (have, k, set) => have ? null : fetchSong(k).then(set);
  Promise.resolve(get(bank, 'table', b => { bank = b; })).then(() => get(fxBank, 'fx', b => { fxBank = b; })).catch(() => { retryAt = now() + 30; })
    .finally(() => { pending = false; });
}
const live = [], last = new Map(); let turnOf = {};
/* 放一声。同一声 70 毫秒内不重复；同时最多 7 声，再多就让最早的淡出 */
function play(key, {v = 1, pan = 0, at = 0, room = 1, rate = 1} = {}) {
  if (!ac || !on || !vol.fx || !CD.VOICE || document.hidden) return; const T = fxTable[key], from = T ? fxBank : bank, clip = from && (T || table[key]);
  const R = CD.VOICE.recipe(key) || (clip && {d: clip[1] / 32000, lv: -22}); if (!R) return; const t = now() + .004 + at;
  if (t - (last.get(key) ?? -9) < .07) return; last.set(key, t);
  const n = clip ? clip[2] : R.k, i = n > 1 ? turnOf[key] = ((turnOf[key] ?? Math.random() * n | 0) + 1 + (n > 2 && Math.random() < .5)) % n : 0, s = ac.createBufferSource(), g = ac.createGain(); let out = g; // 变体轮着来，不连着放同一个
  s.buffer = clip ? from : make(key, i); s.playbackRate.value = rate * (R.g === '角色技能' || n === 1 ? 1 : .97 + Math.random() * .06); g.gain.value = v * (.92 + Math.random() * .16); s.connect(g);
  if (pan && ac.createStereoPanner) { out = ac.createStereoPanner(); out.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(out); } out.connect(W.fx); if (room && R.g !== '点按') out.connect(W.room);
  if (clip) s.start(t, (clip[0] + i * (clip[1] + 3200)) / 32000, clip[1] / 32000);
  else s.start(t);
  const me = {g, end: t + R.d}; live.push(me); s.onended = () => { const j = live.indexOf(me); if (j >= 0) live.splice(j, 1); out.disconnect(); };
  if (live.length > 7) { const x = live.shift(); x.g.gain.setTargetAtTime(0, now(), .04); }
  if (['my', 'dying', 'die', 'win', 'fail', 'even'].includes(key)) duck(.44, 1.1);
  else if (!match && R.lv >= -19 && v > .6) duck(.45, Math.min(1.6, R.d * .7));
  return me;
}
/* 台面特效的一声：x 是画面上的横坐标，rate 是速度档。返回的函数让它提前淡出。关掉动画的人动作全在一瞬间，只放第一声 */
let lastFx = -9;
function fx(key, x, rate = 1) {
  if (!ac || root.matchMedia('(prefers-reduced-motion: reduce)').matches && now() - lastFx < .25) return () => {}; lastFx = now();
  const me = play(key, {pan: (x / root.innerWidth * 2 - 1) * .6, room: rate > .5 ? 1 : 0}); return () => { if (me) me.g.gain.setTargetAtTime(0, now(), .06); };
}

/* ---------- 对局里发生的事 → 该放哪几声（[代号, 音量, 延后秒数]） ---------- */
const ARM = {twin: 'blade', blade: 'blade', frost: 'blade', maul: 'heavy', axe: 'heavy', sabre: 'pole', spear: 'pole', trident: 'pole', fan: 'fan', bow: 'bow', box: 'box'};
const HURT = {blade: 'hurt-cut', pole: 'hurt-cut', heavy: 'hurt-blunt', bow: 'hurt-arrow', box: 'hurt-arrow'}, BY = {tide: 'hurt-wave', din: 'hurt-din', duel: 'hurt-cut', blaze: 'hurt-fire', storm: 'hurt-bolt'};
const eq = k => k === 'frost' ? 'eq-frost' : 'eq-' + (ARM[k] || k); let owner = null, act = null;
const skillKey = (p, n) => { if (!owner) { owner = {}; for (const h of Object.values(CD.HEROES)) for (const s of h.skills) owner[s.n] ||= h.id; } return `sk:${owner[n] || owner[n.split('·')[0]] || p.h.id}:${n}`; };
function score(e, me) {
  const p = e.p, w = p && p.eq && p.eq.w ? ARM[p.eq.w.k] : 'none', near = p === me || e.src === me || e.to === me || e.q === me || (e.ts && e.ts.includes(me)) ? 1 : .72, out = [], add = (k, v = 1, at = 0) => out.push([k, v * near, at]); // 和自己无关的事轻一些
  switch (e.t) {
    case 'use': { const k = e.kind; if (!e.resp) act = {p, k, w, nat: e.c && e.c.nat, ts: e.ts}; if (CD.KINDS[k].type === 'e') { add('use'); break; }
      if (k === 'hit') { if (e.resp && act && act.k === 'duel') { add('clash'); break; } add('hit-' + w, e.resp ? .8 : 1); const nat = e.c && e.c.nat; if (nat) add(nat === 'F' ? 'flame' : 'spark', .7, .06); } else add(k, e.resp ? .85 : 1); break; }
    case 'equip': add(eq(e.c.k)); break; case 'gear': add(eq(e.k), .7); break;
    case 'skill': add(skillKey(p, e.n)); break; case 'note': add(skillKey(p, e.n), .6); break;
    case 'virtual': act = {p, k: e.k, w: 'none', ts: e.ts}; add(e.k === 'hit' ? 'hit-none' : e.k, .8); break;
    case 'dmg': { if (e.lose) { add('lose'); break; } if (e.ab) add('shieldhit'); if (e.ab >= e.n) break;
      const mine = act && (act.k === 'storm' || act.k === 'duel' ? act.p === p || act.ts.includes(p) : act.p === e.src && act.ts.includes(p)), nat = e.nat; add(nat === 'F' ? 'hurt-fire' : nat === 'T' ? 'hurt-bolt' : mine ? (act.k === 'hit' ? HURT[act.w] : BY[act.k]) || 'hurt' : 'hurt', e.ab ? .7 : 1); if (e.n > 1) add('big', Math.min(1.15, .65 + e.n * .15), .02); break; }
    case 'draw': case 'move': for (let i = 0; i < Math.min(3, e.n); i++) add(e.t, 1 - i * .15, i * .09); break;
    case 'discard': for (let i = 0; i < Math.min(3, e.cs.length); i++) add('discard', 1 - i * .15, i * .08); break;
    case 'verdict': add(e.ok ? 'verdictok' : 'verdictno'); break;
    case 'as': add('as'); add(e.k === 'hit' ? 'hit-none' : e.k, .7, .16); break;
    case 'contest': add('contest'); if (p === me || e.q === me) add((p === me ? e.r : -e.r) > 0 ? 'cwin' : 'close', 1, .62); break;
    case 'turn': act = null; add(p === me ? 'my' : 'turn'); break;
    case 'debut': add(`sk:${p.h.id}:登场`); break;
    case 'scout': add(e.yes ? 'yes' : 'no'); break;
    case 'round': out.push(['round', 1, 0]); break; case 'die': out.push(['die', 1, 0]); break;
    case 'heal': case 'shield': case 'flip': case 'miss': case 'block': case 'dying': case 'pool': case 'take': case 'gift': case 'bane': case 'show': case 'mark': add(e.t); break; case 'lost': add('mark');
  }
  return out;
}
// 保留 score 的完整事件映射供音效检查，实战再合并高频提示。
function cues(e, me) {
  const out = score(e, me);
  if (['judge','judged','fac','cast','pick'].includes(e.t)) out.push([e.t === 'pick' ? 'pickcard' : e.t, .75, 0]);
  return out.filter(([k,,dt]) => {
    if (k === 'turn' || k === 'use') return false;
    if (k === 'move') return !dt && (me === e.from || me === e.to);
    if (k === 'draw' || k === 'discard') return !dt && me === e.p;
    return true;
  }).map(([k,v,dt]) => [k, v * (['round','move','draw','discard','mark','flip','miss','show'].includes(k) ? .49 :
    k.startsWith('sk:') || ['my','dying','die'].includes(k) ? 1 : .8), dt]);
}
CD.AUDIO = {init, begin, end, cues, load, score, wire, duck, song, again, fetch: k => { if (on && vol.music) bytes(k).catch(() => {}); }, spot: at, hold, quiet, greet, get singing() { return cur ? cur.k : ''; }, port: () => ac && W ? {ac, W} : null, get vol() { return vol; }, get on() { return on; },
  play(k, o) { try { play(k, o); } catch (e) { /* 声音失败不影响对局 */ } },
  fx(k, x, rate) { try { return fx(k, x, rate); } catch (e) { return () => {}; /* 同上 */ } }, get fxKeys() { return Object.keys(fxTable); },
  /* pan：-1 最左，1 最右；fast：快速模式，延后和余音都收短 */
  ev(e, me, pan = 0, fast = false) { try { match?.event(e); for (const [k, v, at] of cues(e, me)) play(k, {v, pan, at: at * (fast ? .5 : 1), room: !fast}); } catch (x) { /* 同上 */ } },
  audition(k) { init(); if (!ac) return; load().then(() => { duck(.12, 1.4); this.play(k, {}); }); },
  set(v) { on = v; if (W) { W.master.gain.setTargetAtTime(v ? 1 : 0, now(), .02); sing(); } },
  level(k, v) { vol = {...vol, [k]: v}; if (W) { const t = now(); if (k === 'voice') W.say.gain.setTargetAtTime(curve(v), t, .02); else if (k === 'fx') W.fx.gain.setTargetAtTime(curve(v) * 1.1, t, .02); else { W.music.gain.setTargetAtTime(.21 * curve(v), t, .02); W.song.gain.setTargetAtTime(.5 * curve(v), t, .02); W.tide.gain.setTargetAtTime(tideV(), t, .02); sing(); } } }};
if (node) module.exports = CD.AUDIO;
})(typeof window !== 'undefined' ? window : globalThis);
