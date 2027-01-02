// 生涯：战绩、累计表、金币、成就、存档。先逐条核对规则，再让电脑打几百局，拿累计表和逐局重算的结果对。node test/career.js [八人局数] [五人局数]
require('../js/engine.js'); require('../js/heroes.js'); require('../js/think.js'); const CD = globalThis.CD, C = require('../js/career.js'), N8 = +process.argv[2] || 300, N5 = +process.argv[3] || 100;
let bad = 0, n = 0; const ok = (name, v, x) => { n++; if (!v) { bad++; console.log('失败', name, x === undefined ? '' : JSON.stringify(x)); } }, is = (name, a, b) => ok(name, require('util').isDeepStrictEqual(a, b), {得到: a, 应为: b});
const T0 = Date.UTC(2027, 0, 2, 16), H = 36e5, DAY = 24 * H; // 北京时间 1 月 3 日 0 点
let id = 0; const R = (o = {}) => ({v: 1, id: 't' + ++id, at: T0, mode: 'solo', n: 8, hard: false, humans: 1, hero: 'axu', role: 'snuff', win: false, side: 'keeper', alive: true, hp: 2, rounds: 6, sk: {}, flags: {}, ...o, st: {hit: 0, ko: 0, save: 0, heal: 0, ctrl: 0, foul: 0, slip: 0, tank: 0, score: 5, ...o.st}});
const run = (...l) => { const D = C.fresh(); return [D, l.map(o => C.add(D, R(o)))]; }, sum = r => r.lines.reduce((a, l) => a + l[1], 0), got = (k, ...l) => run(...l)[1].at(-1).got.includes(k);

/* ---------- 金币 ---------- */
{ const M = {mode: 'online', humans: 2}, pay = o => run(o)[1][0].lines;
  is('单机输', pay({}), [['play', 5]]); is('真人局输', pay(M), [['play', 10]]); is('联机全是电脑按电脑局', pay({mode: 'online'}), [['play', 5]]);
  is('单机赢', pay({win: true}), [['play', 5], ['win', 8], ['first', 25]]); is('真人局赢', pay({...M, win: true}), [['play', 10], ['win', 15], ['first', 50]]);
  is('独行者赢', [pay({win: true, role: 'loner'})[1], pay({...M, win: true, role: 'loner'})[1]], [['win', 20], ['win', 40]]);
  is('评分 8 有加成，7.9 没有', [pay({st: {score: 8}})[1], pay({...M, st: {score: 8}})[1], pay({st: {score: 7.9}}).length], [['fine', 3], ['fine', 5], 1]);
  is('联机不满 3 轮没有胜利加成', pay({...M, win: true, rounds: 2}).map(x => x[0]), ['play', 'first']); is('单机不满 3 轮照给', pay({win: true, rounds: 2}).map(x => x[0]), ['play', 'win', 'first']);
  const [D, l] = run({...M, win: true, away: 1, st: {score: 9}}, {...M, win: true, at: T0 + 1}); is('掉线代打赢了只给参与', l[0].lines, [['play', 10]]); is('掉线代打照记胜场', [D.totals.n, D.totals.w], [2, 2]); ok('掉线代打不占用首胜', l[1].lines.some(x => x[0] === 'first'));
  const f = at => at.map((a, i) => R({win: true, at: a})), E = C.fresh(), first = f([T0 - 1, T0, T0 + DAY - 1, T0 + DAY]).map(r => C.add(E, r).lines.some(x => x[0] === 'first')); is('首胜按北京时间 0 点换日', first, [true, true, false, true]);
  is('余额等于流水之和', E.wallet.coins, E.wallet.log.reduce((a, x) => a + x.n, 0)); }

/* ---------- 成就 ---------- */
ok('初来乍到', got('first', {})); ok('一人守灯', got('alone', {role: 'keeper', win: true, hp: 1})); ok('一人守灯要赢', !got('alone', {role: 'keeper', hp: 1})); ok('一人守灯要 1 点', !got('alone', {role: 'keeper', win: true}));
ok('以一敌众', got('many', {st: {ko: 3, slip: 1}})); ok('以一敌众差一个', !got('many', {st: {ko: 3}})); ok('以一敌众不跨局累加', !got('many', {st: {ko: 2}}, {st: {ko: 2}})); ok('妙手回春', got('heal', {st: {save: 2}})); ok('身死灯明', got('fall', {role: 'guard', alive: false, win: true})); ok('身死灯明要出局', !got('fall', {role: 'guard', win: true}));
ok('满分', got('ten', {st: {score: 10}})); ok('9.9 不算满分', !got('ten', {st: {score: 9.9}})); ok('孤灯', got('loner', {role: 'loner', win: true})); ok('灯下黑', got('dark', {role: 'keeper', win: true, st: {slip: 1}})); ok('灯下黑只算掌灯人', !got('dark', {role: 'guard', win: true, st: {slip: 1}}));
ok('明察秋毫', got('scout', {role: 'keeper', flags: {scout: 1}})); ok('一锅粥', got('porridge', {hero: 'wenbo', flags: {pot: 3}})); ok('一锅粥要 3 人', !got('porridge', {hero: 'wenbo', flags: {pot: 2}})); ok('十子无悔', got('wuhui', {hero: 'tiange', flags: {stones: 10}})); ok('正义不倒要赢', !got('just', {hero: 'niudun', flags: {just: 1}}) && got('just', {hero: 'niudun', win: true, flags: {just: 1}}));
ok('一决胜负', got('duel', {hero: 'yuexian', win: true, flags: {awake: 1}})); ok('影中一击', got('veil', {hero: 'yindi', flags: {veil: 1}})); ok('停摆', got('bomb', {hero: 'guting', flags: {bomb: 3}}));
{ const K = {hero: 'yuezongyan', role: 'keeper', win: true}; ok('司灯监', got('lamp', K, K, K)); ok('司灯监只算当掌灯人', !got('lamp', K, K, {...K, role: 'guard'})); }
ok('四面皆通', got('four', ...['keeper', 'guard', 'snuff', 'loner'].map((role, i) => ({role, win: true, n: i % 2 ? 5 : 8})))); { const w = {win: true}, l = Array(5).fill(w); ok('五连胜', got('streak', ...l)); ok('中间输了重数', !got('streak', w, w, {}, w, w, w)); ok('平局打断连胜', !got('streak', w, w, w, w, {side: 'draw'})); }
{ const D = C.fresh(), r = CD.HERO_IDS.map(hero => C.add(D, R({hero})).got); ok('识人在第 30 名', r[29].includes('know') && !r[28].includes('know')); ok('九地行遍要用全', r.at(-1).includes('nine') && !r.at(-2).includes('nine')); }
{ const d = (...l) => got('seven', ...l.map(k => ({at: T0 + k * DAY}))); ok('七日灯火', d(0, 1, 2, 3, 4, 5, 6)); ok('断一天重数', !d(0, 1, 2, 4, 5, 6, 7)); ok('同一天打几局算一天', !d(0, 0, 1, 2, 3, 4, 5)); const [D] = run({at: T0}, {at: T0 + DAY}), a = C.by('seven'); is('隔天没打，进度归零', [C.have(D, a, T0 + DAY), C.have(D, a, T0 + 2 * DAY), C.have(D, a, T0 + 3 * DAY)], [2, 2, 0]); }
ok('同桌异客', got('llm', {llm: 1, win: true})); ok('同桌异客仅单机', !got('llm', {llm: 1, win: true, mode: 'online', humans: 2}) && !C.list('online').some(a => a.id === 'llm'));
{ const D = C.fresh(), g = []; for (let i = 0; i < 30; i++) g.push(C.add(D, R({hero: 'wenbo', win: true})).got.filter(x => /^w/.test(x))); is('三档', [g[0], g[9], g[29], g.flat().length], [['w1/wenbo'], ['w10/wenbo'], ['w30/wenbo'], 3]); ok('称号', C.titles(D).includes('温伯之友')); ok('没得的称号戴不上', !C.wear(D, '走遍九地') && C.wear(D, '温伯之友') && D.title === '温伯之友' && C.wear(D, '') && D.title === ''); const before = D.wallet.coins; C.add(D, R({hero: 'wenbo'})); is('成就只发一次', D.wallet.coins - before, 5); }
{ const l = C.list('solo'), ids = new Set(l.map(a => a.id)); is('成就编号不重复', ids.size, l.length); is('成就总数', l.length, 7 + CD.HERO_IDS.length * 3 + 16); ok('字都写全', l.every(a => a.n && a.short && a.cond && a.coin && (C.need(a) === 1 || a.unit))); const t = l.filter(a => a.title).map(a => a.title); is('称号不重名', new Set(t).size, t.length); ok('很难的都有称号', l.every(a => a.coin !== 100 || a.title)); }
{ const D = C.fresh(), g = C.adopt(D, {n: 120, w: 50}, T0); is('旧记录补发', [D.totals.n, D.totals.w, g, D.wallet.coins], [120, 50, ['first', 'hundred'], 120]); ok('旧记录为空不动', !C.adopt(C.fresh(), {}).length && !C.adopt(C.fresh(), null).length); ok('并过旧记录的能导入', C.clean(JSON.parse(JSON.stringify(D)))); }
{ const [, l] = run({st: {ko: 2, score: 6}}, {st: {ko: 3, score: 5}}, {win: true, rounds: 7}, {win: true, rounds: 5, at: T0 + 1}); is('头一局不算破纪录', l[0].news, []); is('破纪录', l[1].news, [['ko', 3]]); is('最快获胜越少越好', l[3].news, [['streak', 2], ['fast', 5]]); }

/* ---------- 存档 ---------- */
const save = async () => {
  for (const s of ['', 'abc', '潮灯夜'.repeat(40), 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64)]) is('SHA-256', C.sha(s), require('crypto').createHash('sha256').update(s).digest('hex'));
  const [D] = run({hero: 'wenbo', win: true, role: 'keeper', flags: {pot: 3}}, {hero: 'tiange', st: {score: 9}}); C.wear(D, ''); D.me = {nick: '小满', face: 'wenbo'}; const pkg = C.pack(D, T0), code = await C.code(pkg);
  is('文件原样读回', (await C.read(JSON.stringify(pkg, null, 1))).data, D); is('导出码原样读回', (await C.read(code)).data, D); is('导出码里夹了换行也认', (await C.read(code.replace(/(.{40})/g, '$1\n'))).data, D); ok('导出码开头', /^CDY1\./.test(code));
  const fail = async (name, s, re) => { let e = null; try { await C.read(typeof s === 'string' ? s : JSON.stringify(s)); } catch (x) { e = x.message; } ok(name, e && re.test(e), e); }, sealed = f => { const d = JSON.parse(JSON.stringify(D)); f(d); return C.pack(d, T0); };
  await fail('空的', ' ', /先选/); await fail('不是存档', '{"a":1}', /不是潮灯夜/); await fail('乱码', 'hello', /不是潮灯夜/); await fail('截断的码', code.slice(0, -20), /不完整/); await fail('更新的版本', {...pkg, v: 2}, /更新的版本/); await fail('改过金币', {...pkg, data: {...D, wallet: {...D.wallet, coins: 99999}}}, /损坏或被改过/);
  for (const [name, f] of [['金币为负', d => { d.wallet.coins = -1; }], ['胜场多于场次', d => { d.totals.w = 9; }], ['角色胜场多于场次', d => { d.totals.heroes.wenbo.w = 5; }], ['身份场次多于总场次', d => { d.totals.roles[8].keeper = [50, 1]; }], ['场次不是整数', d => { d.totals.n = 1.5; }], ['明细重复', d => { d.games.push(d.games[0]); }], ['缺累计表', d => { delete d.totals; }]]) await fail(name, sealed(f), /对不上/);
  const E = (await C.read(JSON.stringify(sealed(d => { d.totals.heroes.oldman = {g: 0, w: 0, s: 0, k: 0}; d.title = '走遍九地'; d.me.nick = '<img src=x onerror=1>一二三四五六七八九十'; d.games[0].hack = '<b>'; d.games[0].sk = {'<b>x</b>': 1, 胡笳: 2}; d.achv.nothing = 1; })))).data; ok('删掉的角色留着记录', E.totals.heroes.oldman); ok('没得的称号和不认识的成就去掉', E.title === '' && !E.achv.nothing); ok('昵称去掉标签、限 12 字', !/[<>]/.test(E.me.nick) && [...E.me.nick].length <= 12); ok('不认识的项不带进来', !('hack' in E.games[0]) && JSON.stringify(E.games[0].sk) === '{"胡笳":2}');
};

/* ---------- 电脑自对局：累计表和逐局重算对得上 ---------- */
const sim = async () => {
  const D = C.fresh(), all = [], hits = {}; let coins = 0;
  for (let g = 0; g < N8 + N5; g++) {
    const S = g < N8 ? 8 : 5; let x = g * 7919 + 13; const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648, roles = CD.SETUPS[S].slice(); for (let i = roles.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [roles[i], roles[j]] = [roles[j], roles[i]]; }
    const d = CD.draft(roles, rnd); d.auto(); const G = new CD.Game({roles, heroes: d.heroes, seed: g, human: -1}); await G.run(); const tl = C.tally(G).S;
    for (const p of G.ps) { const r = C.record(G, p.i, {at: T0 + g * H}); if (JSON.stringify(Object.keys(r.st).map(k => tl[p.i][k])) !== JSON.stringify(Object.values(r.st))) ok('战绩和结算页同数', false, r); for (const k in r.flags) hits[k] = (hits[k] || 0) + 1; if (r.hero === 'tiange' && (r.flags.stones >= 10) !== (p.v.fate === 'won')) ok('“落子”数和使命结果一致', false, r.flags); if ((p.kills || 0) !== r.st.ko + r.st.slip) ok('击倒数和引擎一致', false, [p.kills, r.st]);
      if (p.i === g % S) { all.push(r); const a = C.add(D, r, 50); coins += sum(a) + a.got.reduce((s, k) => s + C.by(k).coin, 0); } }
  }
  const t = D.totals, w = all.filter(r => r.win), by = f => all.reduce((m, r) => { const k = f(r); (m[k] ||= [0, 0])[0]++; if (r.win) m[k][1]++; return m; }, {}), flat = o => Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1);
  is('总场次、胜场', [t.n, t.w], [all.length, w.length]); is('身份战绩', flat({...Object.fromEntries([8, 5].flatMap(n => Object.entries(t.roles[n]).map(([r, v]) => [n + r, v])))}), flat(by(r => r.n + r.role))); is('角色战绩', flat(Object.fromEntries(Object.entries(t.heroes).map(([k, h]) => [k, [h.g, h.w]]))), flat(by(r => r.hero)));
  let s = 0, m = 0; for (const r of all) m = Math.max(m, s = r.win ? s + 1 : 0); is('连胜', [t.streak, t.best.streak], [s, m]); is('最高评分、最快获胜', [t.best.score, t.best.fast], [Math.max(...all.map(r => r.st.score)), Math.min(...w.map(r => r.rounds))]); is('金币', D.wallet.coins, coins); is('明细只留最近的', [D.games.length, D.games.at(-1).id], [50, all.at(-1).id]); is('存档能读回', C.unpack(JSON.parse(JSON.stringify(C.pack(D)))).data.totals, t);
  console.log(`${all.length} 局（看一个座位）：胜 ${w.length}，${D.wallet.coins} 金币，${Object.keys(D.achv).length} 个成就；全桌 ${N8 * 8 + N5 * 5} 人次里的局内细节`, hits);
};
save().then(sim).then(() => { console.log(bad ? `有 ${bad} 项没过` : `全部通过，${n} 项`); process.exit(bad ? 1 : 0); });
