/* 生涯：每局一条战绩，累计表、金币、成就、称号和存档都从它算出来。不碰界面，单人版在浏览器里跑，联机时在服务器上跑。
   一份数据 D = {games 最近的明细, totals 累计表, wallet {coins, log}, achv {成就: 达成时间}, title 佩戴的称号, me {nick, face}}。
   以后开商店，只在 wallet 上加一笔负的流水，这里的获取不用动 */
(function (root) {
'use strict';
const CD = root.CD, C = CD.CAREER = {}, V = 1, KEEP = 500, ROLES = ['keeper', 'guard', 'snuff', 'loner'], obj = x => !!x && typeof x === 'object' && !Array.isArray(x), nat = x => Number.isInteger(x) && x >= 0;
/* ---------- 评分。分值是用户定的，要改先问 ---------- */
const W = {hit: 10, foul: -10, ko: 15, slip: -15, save: 25, heal: 10, tank: 3, ctrl: 5}; // foul、slip：打伤、击倒同伴；tank：被别人打；ctrl：拿走或弃掉对手的牌
const team = r => r === 'guard' ? 'keeper' : r, ally = (a, b) => a.role !== 'loner' && team(a.role) === team(b.role);
/* S：每个人的各项数目、得分、评分；H：高光，一个人在一个回合里得的分算一段，分高的在前 */
function tally(G) {
  const P = G.ps, S = P.map(() => ({hit: 0, foul: 0, ko: 0, slip: 0, save: 0, heal: 0, tank: 0, ctrl: 0})), M = new Map(), low = new Set();
  const add = (x, e, i, k, n, to) => { S[i][k] += n; if (k === 'tank') return; const id = e.no + '/' + i; let m = M.get(id); if (!m) M.set(id, m = {i, no: e.no, rd: e.rd, pts: 0, l: [], sum: {}}); m.pts += n * W[k]; m.l.push({x, k, n, to}); m.sum[k] = (m.sum[k] || 0) + n; };
  (G.tape || []).forEach((e, x) => {
    const p = P[e.p];
    if (e.t === 'dying') low.add(e.p);
    else if (e.t === 'dmg' && e.src !== undefined && e.src !== e.p) { add(x, e, e.src, ally(P[e.src], p) ? 'foul' : 'hit', e.n, e.p); add(x, e, e.p, 'tank', e.n); }
    else if (e.t === 'heal') { const back = low.has(e.p) && e.hp > 0; if (back) low.delete(e.p); if (e.src !== undefined && e.src !== e.p && ally(P[e.src], p)) add(x, e, e.src, back ? 'save' : 'heal', back ? 1 : e.n, e.p); }
    else if (e.t === 'die') { low.delete(e.p); if (e.src !== undefined && e.src !== e.p) add(x, e, e.src, ally(P[e.src], p) ? 'slip' : 'ko', 1, e.p); }
    else { const c = grab(e); if (c && !ally(P[c.by], P[c.of])) add(x, e, c.by, 'ctrl', c.n, c.of); }
  });
  const pts = S.map(s => Object.keys(W).reduce((a, k) => a + s[k] * W[k], 0)), avg = Math.max(1, pts.reduce((a, v) => a + Math.max(0, v), 0) / P.length);
  S.forEach((s, i) => { s.i = i; s.pts = pts[i]; s.score = Math.round(Math.min(10, 6 * Math.sqrt(Math.max(0, pts[i]) / avg)) * 10) / 10; s.cat = {hit: s.hit * W.hit, ko: s.ko * W.ko, save: s.save * W.save + s.heal * W.heal, tank: s.tank * W.tank, ctrl: s.ctrl * W.ctrl}; });
  return {S, H: [...M.values()].filter(m => m.pts > 0).sort((a, b) => b.pts - a.pts || b.no - a.no)};
}
/* 谁拿走或弃掉了谁的牌。自愿给出去的（gift）不算 */
const grab = e => { const by = e.t === 'move' ? e.by ?? e.to : e.t === 'discard' ? e.by : undefined, of = e.t === 'move' ? e.from : e.p; return by === undefined || e.gift || by === of || e.to === of ? null : {by, of, n: e.n}; };
Object.assign(C, {W, ally, tally, grab});

/* 金币。数值是用户定的，要改先问。每项 [真人局, 电脑局]；单人版一律按电脑局 */
const PAY = C.PAY = {play: [10, 5], win: [15, 8], loner: [40, 20], fine: [5, 3], first: [50, 25]}, FINE = 8, SHORT = 3; // fine：评分到 FINE 的加成；first：每日首胜；联机不满 SHORT 轮就结束的，没有胜利加成
const TIERS = [[1, 10], [10, 30], [30, 80]]; // 每名角色三档：赢几场、给几金币
/* 北京时间的第几天，0 点换日 */
const day = C.day = at => Math.floor((at + 288e5) / 864e5);
C.fresh = () => ({games: [], totals: {n: 0, w: 0, streak: 0, ai: 0, best: {}, roles: {8: {}, 5: {}}, heroes: {}, top: {}, days: {last: 0, run: 0}, paid: 0}, wallet: {coins: 0, log: []}, achv: {}, title: '', me: {nick: '', face: ''}});

/* ---------- 一局的战绩：只记座位 i。x：{mode, humans 真人数, at, id, llm 有大模型同桌, away 掉线后电脑代打} ---------- */
C.record = function (G, i, x = {}) {
  const p = G.ps[i], s = tally(G).S[i], at = x.at || Date.now(), sk = {}; for (const e of G.tape) if (e.t === 'skill' && e.p === i && e.n) { const n = String(e.n).split('·')[0]; sk[n] = (sk[n] || 0) + 1; }
  return {v: V, id: x.id || `g_${new Date(at + 288e5).toISOString().slice(0, 10).replace(/-/g, '')}_${Math.random().toString(36).slice(2, 8)}`, at, mode: x.mode || 'solo', n: G.ps.length, hard: !!G.hard, humans: x.humans || 1, hero: (p.veil || p.h).id, role: p.role, win: !!G.won(p), side: G.over.side, alive: p.alive, hp: Math.max(0, p.hp), rounds: G.round,
    st: Object.fromEntries(['hit', 'ko', 'save', 'heal', 'ctrl', 'foul', 'slip', 'tank', 'score'].map(k => [k, s[k]])), sk, flags: {...G.feats?.[i]}, ...(x.llm ? {llm: 1} : {}), ...(x.away ? {away: 1} : {})};
};

/* ---------- 成就 ----------
   {id, cat: hero 角色 | in 局内 | out 局外, n 名字, hero, short, cond, coin, title, need, unit, one 一局里的数（取历来最高，写法 r => 数）, have 从累计表取（t, 第几天）, solo 只在单人版}。名字、奖励是用户审定的 */
const wins = (t, r) => [8, 5].reduce((a, n) => a + (t.roles[n]?.[r]?.[1] || 0), 0), used = t => CD.HERO_IDS.filter(id => t.heroes[id]?.g).length, yes = f => r => f(r) ? 1 : 0, killed = r => r.st.ko + r.st.slip;
const SPECIAL = () => [
  {id: 'porridge', hero: 'wenbo', n: '一锅粥', short: '一次〖忘忧〗救 3 人', cond: '用温伯发动一次〖忘忧〗，令 3 名及以上角色回复体力。', coin: 50, need: 3, unit: '名（一次最多）', one: r => r.flags.pot || 0},
  {id: 'wuhui', hero: 'tiange', n: '十子无悔', short: '〖无悔〗使命成功', cond: '用田格让〖无悔〗使命成功：“落子”攒到 10 枚。', coin: 100, title: '落子无悔', need: 10, unit: '枚“落子”（本局最高）', one: r => r.flags.stones || 0},
  {id: 'just', hero: 'niudun', n: '正义不倒', short: '〖正义〗自救后获胜', cond: '用牛敦在濒死时发动〖正义〗救回自己，并赢下这局。', coin: 50, one: yes(r => r.flags.just && r.win)},
  {id: 'duel', hero: 'yuexian', n: '一决胜负', short: '〖一决〗觉醒后获胜', cond: '用越舷让〖一决〗觉醒，并在同一局获胜。', coin: 50, one: yes(r => r.flags.awake && r.win)},
  {id: 'veil', hero: 'yindi', n: '影中一击', short: '隐匿时击倒一人', cond: '用殷滴在〖幻舞〗隐匿、还没亮出时击倒一名角色。', coin: 50, one: r => r.flags.veil || 0},
  {id: 'lamp', hero: 'yuezongyan', n: '司灯监', short: '当掌灯人赢 3 次', cond: '以掌灯人身份用岳宗砚获胜 3 次（会带上掌灯技〖帝令〗）。', coin: 100, title: '司灯监', need: 3, unit: '次', have: t => t.heroes.yuezongyan?.k || 0},
  {id: 'bomb', hero: 'guting', n: '停摆', short: '“弹”造成 3 点伤害', cond: '用顾停在一局中让〖爆弹〗放的“弹”共造成 3 点伤害。', coin: 50, need: 3, unit: '点（本局最高）', one: r => r.flags.bomb || 0}
];
const PLAIN = [
  {id: 'scout', cat: 'in', n: '明察秋毫', short: '掌灯人〖明察〗查出熄灯客', cond: '当掌灯人时用〖明察〗查出一名熄灯客（八人局才有〖明察〗）。', coin: 20, one: r => r.flags.scout || 0},
  {id: 'alone', cat: 'in', n: '一人守灯', short: '掌灯人只剩 1 点体力时获胜', cond: '当掌灯人，结束时只剩 1 点体力，并且赢下这局。', coin: 50, one: yes(r => r.role === 'keeper' && r.win && r.hp === 1)},
  {id: 'many', cat: 'in', n: '以一敌众', short: '单局击倒 4 名角色', cond: '在一局中亲手击倒 4 名角色。', coin: 50, need: 4, unit: '名（单局最多）', one: killed},
  {id: 'heal', cat: 'in', n: '妙手回春', short: '单局把濒死同伴救回 2 次', cond: '在一局中把濒死的同伴救回 2 次。', coin: 50, need: 2, unit: '次（单局最多）', one: r => r.st.save},
  {id: 'fall', cat: 'in', n: '身死灯明', short: '护灯使出局，阵营仍获胜', cond: '当护灯使时自己出局，但掌灯人这一方最后获胜。', coin: 20, one: yes(r => r.role === 'guard' && !r.alive && r.win)},
  {id: 'ten', cat: 'in', n: '满分', short: '结算评分 10.0', cond: '一局结算评分达到 10.0。', coin: 100, title: '满分', need: 10, unit: '分（本人最高）', one: r => r.st.score},
  {id: 'loner', cat: 'in', n: '孤灯', short: '以独行者身份获胜', cond: '当独行者：先除掉其他所有人，最后击倒掌灯人。', coin: 100, title: '独行者', one: yes(r => r.role === 'loner' && r.win)},
  {id: 'dark', cat: 'in', n: '灯下黑', short: '掌灯人误伤护灯使仍获胜', cond: '当掌灯人时击倒了自己的护灯使（会弃掉所有牌），但最后仍然获胜。', coin: 20, one: yes(r => r.role === 'keeper' && r.st.slip && r.win)},
  {id: 'first', cat: 'out', n: '初来乍到', short: '打完第 1 局', cond: '打完第一局。', coin: 20, unit: '局', have: t => t.n},
  {id: 'hundred', cat: 'out', n: '百局', short: '累计 100 局', cond: '累计打完 100 局。', coin: 100, title: '老灯客', need: 100, unit: '局', have: t => t.n},
  {id: 'four', cat: 'out', n: '四面皆通', short: '四种身份各赢 1 次', cond: '掌灯人、护灯使、熄灯客、独行者各赢过至少 1 次。', coin: 50, need: 4, unit: '种', have: t => ROLES.filter(r => wins(t, r)).length},
  {id: 'streak', cat: 'out', n: '五连胜', short: '连续获胜 5 局', cond: '连续赢下 5 局。', coin: 100, title: '长明', need: 5, unit: '局', have: t => t.streak},
  {id: 'know', cat: 'out', n: '识人', short: '用过 30 名不同角色', cond: '累计用过 30 名不同角色。', coin: 50, need: 30, unit: '名', have: used},
  {id: 'nine', cat: 'out', n: '九地行遍', get short() { return `${CD.HERO_IDS.length} 名角色全部用过`; }, get cond() { return `${CD.HERO_IDS.length} 名角色全部用过至少一次。`; }, coin: 100, title: '走遍九地', get need() { return CD.HERO_IDS.length; }, unit: '名', have: used},
  {id: 'seven', cat: 'out', n: '七日灯火', short: '连续 7 天每天至少一局', cond: '连续 7 天，每天（按北京时间）至少打完一局。', coin: 50, need: 7, unit: '天', have: (t, d) => t.days.last >= d - 1 ? t.days.run : 0},
  {id: 'llm', cat: 'out', n: '同桌异客', short: '和大模型座位同桌并获胜', cond: '单机版里，有座位交给大模型的一局中获胜。', coin: 20, solo: true, one: yes(r => r.llm && r.win)}
];
let LIST = null, BY = null;
const list = () => LIST ||= [...SPECIAL().filter(a => CD.HEROES[a.hero]).map(a => ({cat: 'hero', ...a})), ...CD.HERO_IDS.flatMap(id => TIERS.map(([need, coin], k) => { const n = CD.HEROES[id].n; return {id: `w${need}/${id}`, cat: 'hero', tier: k + 1, hero: id, n: k === 2 ? `${n}之友` : `${n}赢 ${need} 场`, short: `用${n}赢 ${need} 场`, cond: `用${n}累计获胜 ${need} 场（每名角色都有 1 / 10 / 30 场三档）。`, coin, ...(k === 2 ? {title: `${n}之友`} : {}), need, unit: '场', have: t => t.heroes[id]?.w || 0}; })), ...PLAIN];
C.list = mode => list().filter(a => mode !== 'online' || !a.solo); C.by = id => (BY ||= new Map(list().map(a => [a.id, a]))).get(id);
const need = a => a.need || 1; C.need = need;
/* 现在的进度。得过的一律算满 */
const have = C.have = (D, a, now = Date.now()) => D.achv[a.id] ? need(a) : Math.min(need(a), a.one ? D.totals.top[a.id] || 0 : a.have(D.totals, day(now)));
C.titles = D => list().filter(a => a.title && D.achv[a.id]).map(a => a.title);
C.wear = (D, t) => { if (t && !C.titles(D).includes(t)) return false; D.title = t || ''; return true; };

/* ---------- 记一局。返回 {coins 这局得的, lines: [[原因, 数额]], got: [新成就], news: [[破的纪录, 新数]]}，并写进这条战绩，主页的备注用它 ---------- */
const pay = (D, at, n, why, id) => { D.wallet.coins += n; D.wallet.log.push({at, n, why, ...(id ? {id} : {})}); };
const award = (D, at, mode, id) => { const got = []; for (const a of C.list(mode)) if (!D.achv[a.id] && (a.one ? D.totals.top[a.id] || 0 : a.have(D.totals, day(at))) >= need(a)) { D.achv[a.id] = at; pay(D, at, a.coin, 'achv:' + a.id, id); got.push(a.id); } return got; };
C.add = function (D, r, keep = KEEP) {
  const t = D.totals, b = t.best, pc = r.mode === 'solo' || r.humans < 2 ? 1 : 0, lines = [], news = [], d = day(r.at);
  t.n++; if (pc) t.ai++; if (r.win) t.w++; t.streak = r.win ? t.streak + 1 : 0;
  const R = (t.roles[r.n] ||= {})[r.role] ||= [0, 0]; R[0]++; if (r.win) R[1]++;
  const h = t.heroes[r.hero] ||= {g: 0, w: 0, s: 0, k: 0}; h.g++; h.s = Math.round((h.s + r.st.score) * 10) / 10; if (r.win) { h.w++; if (r.role === 'keeper') h.k++; }
  if (d > t.days.last) { t.days.run = d === t.days.last + 1 ? t.days.run + 1 : 1; t.days.last = d; }
  const best = (k, v, less) => { if (!v || b[k] !== undefined && (less ? v >= b[k] : v <= b[k])) return; if (b[k] !== undefined) news.push([k, v]); b[k] = v; }; // 头一次有数不算破纪录
  best('streak', t.streak); best('ko', killed(r)); best('score', r.st.score); best('save', r.st.save); if (r.win) best('fast', r.rounds, true);
  for (const a of C.list(r.mode)) if (a.one && (!a.hero || a.hero === r.hero)) { const v = a.one(r); if (v > (t.top[a.id] || 0)) t.top[a.id] = v; }
  const give = (k, why = k) => { const n = PAY[k][pc]; pay(D, r.at, n, why, r.id); lines.push([why, n]); };
  give('play'); if (!r.away) { if (r.win && !(r.mode === 'online' && r.rounds < SHORT)) give(r.role === 'loner' ? 'loner' : 'win', 'win'); if (r.st.score >= FINE) give('fine'); if (r.win && d > t.paid) { t.paid = d; give('first'); } }
  const got = award(D, r.at, r.mode, r.id), coins = lines.reduce((a, l) => a + l[1], 0); Object.assign(r, {coins}, got.length ? {got} : {}, news.length ? {news} : {}, lines.some(l => l[0] === 'first') ? {first: 1} : {});
  D.games.push(r); if (D.games.length > keep) D.games.splice(0, D.games.length - keep); if (D.wallet.log.length > keep) D.wallet.log.splice(0, D.wallet.log.length - keep); return {coins, lines, got, news};
};
/* 旧版只记了总场次和胜场，并进来，能算出来的成就补发 */
C.adopt = function (D, old, at = Date.now()) { const n = Math.floor(+old?.n || 0), w = Math.min(n, Math.floor(+old?.w || 0)); if (n <= 0) return []; D.totals.n += n; D.totals.w += Math.max(0, w); D.totals.ai += n; return award(D, at, 'solo'); };
C.coinsOf = D => Object.keys(D.achv).reduce((a, id) => a + (C.by(id)?.coin || 0), 0);

/* ---------- 存档：导出成文件或一串码，导入前逐项核对 ---------- */
const K = [], H0 = []; for (let n = 2; K.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { const f = r => (r % 1) * 2 ** 32 | 0; if (H0.length < 8) H0.push(f(Math.sqrt(n))); K.push(f(Math.cbrt(n))); } }
function sha(s) { // 自带一份 SHA-256：浏览器自己的那个要 https 才给用
  const b = new TextEncoder().encode(s), N = (b.length + 72) >> 6 << 6, m = new Uint8Array(N), v = new DataView(m.buffer), h = H0.slice(), w = new Int32Array(64), r = (x, n) => x >>> n | x << 32 - n; m.set(b); m[b.length] = 128; v.setUint32(N - 8, b.length / 2 ** 29); v.setUint32(N - 4, b.length << 3);
  for (let o = 0; o < N; o += 64) { for (let i = 0; i < 64; i++) w[i] = i < 16 ? v.getInt32(o + i * 4) : w[i - 16] + w[i - 7] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ w[i - 15] >>> 3) + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ w[i - 2] >>> 10);
    let [A, B, c, D, E, F, g, q] = h; for (let i = 0; i < 64; i++) { const t = q + (r(E, 6) ^ r(E, 11) ^ r(E, 25)) + (E & F ^ ~E & g) + K[i] + w[i] | 0, u = (r(A, 2) ^ r(A, 13) ^ r(A, 22)) + (A & B ^ A & c ^ B & c) | 0; q = g; g = F; F = E; E = D + t | 0; D = c; c = B; B = A; A = t + u | 0; } [A, B, c, D, E, F, g, q].forEach((x, i) => { h[i] = h[i] + x | 0; }); }
  return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
C.sha = sha;
C.pack = (D, at = Date.now()) => ({kind: 'chaodengye-save', v: V, at, data: D, sum: 'sha256:' + sha(JSON.stringify(D))});
/* 读存档：不对就抛出给玩家看的话。返回 {at, data}，data 是重新拼过的，不认识的东西不带进来 */
C.unpack = function (x) {
  const no = s => { throw new Error(s); }, odd = '存档里的数字对不上，没有导入'; if (!obj(x) || x.kind !== 'chaodengye-save' || !obj(x.data)) no('这不是潮灯夜的存档'); if (!nat(x.v) || x.v < 1) no('这不是潮灯夜的存档'); if (x.v > V) no('这份存档来自更新的版本，先更新游戏再导入'); if (x.sum !== 'sha256:' + sha(JSON.stringify(x.data))) no('存档损坏或被改过，没有导入');
  return {at: nat(x.at) ? x.at : 0, data: C.clean(x.data) || no(odd)};
};
/* 核对一份数据，并补上缺的项。数字不合理就返回 null */
C.clean = function (s) {
  const D = C.fresh(), t = s?.totals, T = D.totals, pair = p => Array.isArray(p) && nat(p[0]) && nat(p[1]) && p[1] <= p[0]; if (!obj(t) || !obj(s.wallet) || !obj(s.achv) || !Array.isArray(s.games) || !nat(s.wallet.coins) || !Array.isArray(s.wallet.log) || !pair([t.n, t.w])) return null;
  for (const k of ['n', 'w', 'streak', 'ai', 'paid']) { if (t[k] !== undefined && !nat(t[k])) return null; T[k] = t[k] || 0; } if (T.streak > T.w || T.ai > T.n) return null;
  for (const n of [8, 5]) for (const r of ROLES) { const p = t.roles?.[n]?.[r]; if (p === undefined) continue; if (!pair(p)) return null; T.roles[n][r] = [p[0], p[1]]; }
  const ok = id => /^[a-z]{1,24}$/.test(id) && id !== 'constructor'; for (const [id, h] of Object.entries(obj(t.heroes) ? t.heroes : {})) { if (!ok(id) || !obj(h) || !pair([h.g, h.w]) || !(h.s >= 0) || !nat(h.k || 0)) return null; T.heroes[id] = {g: h.g, w: h.w, s: +h.s, k: h.k || 0}; } // 已删掉的角色留着记录，界面不显示
  const sum = l => l.reduce((a, [g, w]) => [a[0] + g, a[1] + w], [0, 0]), A = sum([8, 5].flatMap(n => Object.values(T.roles[n]))), B = sum(Object.values(T.heroes).map(h => [h.g, h.w])); if (A[0] > T.n || A[1] > T.w || B[0] > T.n || B[1] > T.w) return null;
  for (const k of ['streak', 'ko', 'score', 'save', 'fast']) { const v = t.best?.[k]; if (v === undefined) continue; if (typeof v !== 'number' || !(v >= 0)) return null; T.best[k] = v; } for (const [k, v] of Object.entries(obj(t.top) ? t.top : {})) if (C.by(k) && typeof v === 'number' && v >= 0) T.top[k] = v;
  if (obj(t.days) && nat(t.days.last) && nat(t.days.run)) T.days = {last: t.days.last, run: t.days.run};
  const line = e => obj(e) && nat(e.at) && Number.isInteger(e.n) && typeof e.why === 'string'; if (!s.wallet.log.every(line)) return null; D.wallet = {coins: s.wallet.coins, log: s.wallet.log.slice(-KEEP).map(e => ({at: e.at, n: e.n, why: e.why.slice(0, 60), ...(e.id ? {id: String(e.id).slice(0, 40)} : {})}))};
  for (const [k, v] of Object.entries(s.achv)) if (C.by(k) && nat(v)) D.achv[k] = v;
  const g = s.games.slice(-KEEP).map(one), ids = new Set(g.map(x => x?.id)); if (g.some(x => !x) || ids.size !== g.length) return null; D.games = g;
  C.wear(D, typeof s.title === 'string' ? s.title : ''); D.me = {nick: C.nick(s.me?.nick), face: CD.HEROES[s.me?.face] ? s.me.face : ''}; return D;
};
function one(r) {
  if (!obj(r) || typeof r.id !== 'string' || !nat(r.at) || !/^[a-z]{1,24}$/.test(r.hero) || !ROLES.includes(r.role) || ![8, 5].includes(r.n) || !obj(r.st) || !nat(r.rounds)) return null; const num = (o, f) => Object.fromEntries(Object.entries(obj(o) ? o : {}).filter(([k, v]) => f(k) && typeof v === 'number' && v >= 0)), st = num(r.st, k => /^(hit|ko|save|heal|ctrl|foul|slip|tank|score)$/.test(k)); for (const k of ['hit', 'ko', 'save', 'heal', 'ctrl', 'foul', 'slip', 'tank', 'score']) if (st[k] === undefined) return null;
  return {v: V, id: r.id.replace(/[^\w-]/g, '').slice(0, 40), at: r.at, mode: 'solo', n: r.n, hard: !!r.hard, humans: 1, hero: r.hero, role: r.role, win: !!r.win, side: ['keeper', 'snuff', 'loner'].includes(r.side) ? r.side : 'draw', alive: !!r.alive, hp: nat(r.hp) ? r.hp : 0, rounds: r.rounds, st, sk: num(r.sk, k => /^\p{Script=Han}{1,8}$/u.test(k)), flags: num(r.flags, k => /^[a-z]{1,12}$/.test(k)), ...(r.llm ? {llm: 1} : {}), coins: nat(r.coins) ? r.coins : 0,
    ...(Array.isArray(r.got) ? {got: r.got.filter(k => C.by(k))} : {}), ...(Array.isArray(r.news) ? {news: r.news.filter(x => Array.isArray(x) && /^(streak|ko|score|save|fast)$/.test(x[0]) && typeof x[1] === 'number').map(x => [x[0], x[1]])} : {}), ...(r.first ? {first: 1} : {})};
}
/* 昵称最多 12 个字，去掉控制字符和会打乱排版的符号 */
C.nick = s => [...String(s ?? '').slice(0, 200).replace(/[<>&"'`\p{C}]/gu, '').trim()].slice(0, 12).join('');
/* 导出码：CDY1. 开头是压过的，CDY0. 是没压的（老浏览器没有压缩功能） */
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u, s) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(s)).arrayBuffer());
C.code = async pkg => { const u = new TextEncoder().encode(JSON.stringify(pkg)); return typeof CompressionStream === 'undefined' ? 'CDY0.' + b64(u) : 'CDY1.' + b64(await pipe(u, new CompressionStream('gzip'))); };
/* 认文件内容，也认导出码 */
C.read = async function (s) {
  s = String(s).trim().replace(/^\uFEFF/, ''); if (!s) throw new Error('先选一个存档文件，或把导出码贴进来'); let x; const m = s.replace(/\s+/g, '').match(/^CDY([01])\.([\w-]+)$/);
  if (m && m[1] === '1' && typeof DecompressionStream === 'undefined') throw new Error('这个浏览器太旧，读不了导出码，改用存档文件');
  try { if (m) { const u = un64(m[2]); x = JSON.parse(new TextDecoder().decode(m[1] === '1' ? await pipe(u, new DecompressionStream('gzip')) : u)); } else x = JSON.parse(s); } catch { throw new Error(m || /^CDY/.test(s) ? '导出码不完整，重新复制一次' : '这不是潮灯夜的存档'); } return C.unpack(x);
};
if (typeof module !== 'undefined') module.exports = C;
})(typeof window !== 'undefined' ? window : globalThis);
