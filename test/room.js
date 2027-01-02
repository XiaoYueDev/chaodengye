// 联机房间测试：几名假玩家随机点选打完整局，查卡死、泄露（别人的手牌、身份、牌堆有没有发出去；开市、赠毒菇、从弃牌堆捡回这类当众亮过的不算）、断线回来、超时和乱发消息。用法 node test/room.js 局数
const {Room, CD, cleanTalk, TALK} = require('../server/room.js'); CD.THINK.ms = 15; const N = +process.argv[2] || 20, bad = [], sum = {}; const rnd = a => a[Math.random() * a.length | 0], some = (l, n) => l.slice().sort(() => Math.random() - .5).slice(0, n);
const ids = (o, l = []) => { if (o && typeof o === 'object') { if (o.$c !== undefined) l.push(o.$c); for (const k in o) ids(o[k], l); } return l; };
/* 一名假玩家：和浏览器一样还原对局，再从能选的里面随机选；偶尔乱答、装死、断线 */
class Fake {
  constructor(R, name, o) { Object.assign(this, {R, name, o, G: null, conn: null, asks: 0}); }
  plug() { const c = this.conn = {send: s => { if (this.conn === c) this.get(JSON.parse(JSON.stringify(s))); }}; return c; }
  get(d) {
    const {R} = this; if (d.k === 'in') this.token = d.token; if (d.k === 'kick') this.kicked = d.why; if (d.k === 'draft' && !d.isLord && d.lord && CD.HEROES[d.lord]?.skills.some(s => s.tag === '隐匿技')) bad.push('选角色时泄露了隐匿的掌灯人'); if (d.k === 'draft' && !d.mine && d.opts) setImmediate(() => R.pick(this.man, this.o.lazy ? 'x' : rnd(d.opts)));
    if (d.k === 'draft') this.no = d.no; if (d.k === 'play') { const P = R.G.ps, k = P.findIndex(p => p.role === 'keeper'); if ((k + this.no - 1) % P.length !== d.seat) bad.push('选将时说的几号位和开局后不一致'); this.seat = d.seat; this.G = CD.board(d.heroes); CD.patch(this.G, d.v); this.check(d); } if (d.k === 'ev') { CD.patch(this.G, d.v); if (d.e) CD.unpack(d.e, this.G); this.check(d); if (d.e?.t === 'over') this.over = this.G.over; }
    if (d.k === 'book') { if (!this.R.G?.over) bad.push('没打完就发了决策依据'); if (!d.tape?.length || JSON.stringify(d.tape) !== JSON.stringify(this.R.G.tape)) bad.push('对局回顾的流水账没发全'); this.book = d.l.some(l => l.cls === 'why') || !this.R.G?.logs.some(l => l.cls === 'why'); /* 全是真人的局没有电脑的决定 */ } else if ([...(d.l || []), ...(d.logs || [])].some(l => l.cls === 'why')) bad.push('消息里夹带了决策依据');
    if (d.tape && d.k !== 'book') bad.push('没打完就发了流水账'); if (d.e?.t === 'over' && !this.book) bad.push('打完没收到决策依据');
    if (d.k === 'ask') { this.asks++; this.ask = d; setImmediate(() => this.reply(d)); }
  }
  /* 对照服务器上的真对局：收到的牌里，不能有别人手里或牌堆里的 */
  check(d) {
    const T = this.R.G; if (!T) return; const mine = T.ps[this.seat], hid = new Set([...T.deck, ...T.ps.filter(p => p !== mine).flatMap(p => p.hand)].map(c => c.id)), v = d.v.ps || {}, seen = [];
    for (const i in v) { const p = T.ps[i], x = v[i]; if (p !== mine && Array.isArray(x.hand)) bad.push('发出了别人的手牌'); if (p !== mine && !p.shown && !T.over && x.role) bad.push('发出了没公开的身份'); seen.push(...ids(x)); }
    /* 弃牌堆要和服务器一张不差；背面朝上移出游戏的，只有扣下它的人收到编号 */
    if (this.G.disc.map(c => c.id).join() !== T.disc.map(c => c.id).join() || this.G.out.length !== T.out.length) bad.push('弃牌堆或移出的牌对不上'); for (const [k, c] of T.out.entries()) { const q = T.dark.get(c), x = this.G.out[k], see = !q || q === mine || T.over; if (see ? x.id !== c.id : !x.hidden) bad.push('移出游戏的牌，该看到的没看到，或不该看的露了'); if (q) sum.背面移出 = (sum.背面移出 || 0) + 1; }
    if (d.e && !['take', 'gift', 'bane', 'show', 'contest', 'discard'].includes(d.e.t)) seen.push(...ids(d.e)); const leak = seen.filter(c => hid.has(c)); if (leak.length) bad.push(`泄露了牌 ${JSON.stringify(leak)}：${JSON.stringify(d).slice(0, 300)}`);
    const L = this.G.ps[this.seat]; if (L.hand.map(c => c.id).join() !== mine.hand.map(c => c.id).join()) bad.push('自己的手牌对不上'); for (const p of T.ps) { const q = this.G.ps[p.i]; const dark = p.veil && p !== mine && !T.over; if (!dark && (q.hp !== p.hp || q.h.id !== p.h.id) || q.hand.length !== p.hand.length) bad.push('场面对不上'); if (dark) { const s = JSON.stringify(d); if (s.includes(p.veil.id) || s.includes(p.veil.n) || q.veil !== CD.VEIL || q.hp !== 1) bad.push('泄露了隐匿角色的真身'); } else if (p === mine && p.veil && q.veil !== p.veil) bad.push('自己看不到自己的真身'); }
    if (!T.over && mine.alive) for (const p of T.ps) if (p.alive && this.G.dist(L, this.G.ps[p.i]) !== T.dist(mine, p)) bad.push(`距离对不上 ${mine.n}→${p.n}`);
  }
  choose(r) {
    const G = this.G, me = G.ps[this.seat];
    if (r.t === 'yes') return Math.random() < .5; if (r.t === 'option') return r.opt && Math.random() < .2 ? null : rnd(r.opts)[0]; if (r.t === 'pick' && r.n) { const l = [...Array(r.hand).fill('hand'), ...r.eq], o = []; while (o.length < r.n) o.push(l.splice(Math.random() * l.length | 0, 1)[0]); return o; } if (r.t === 'pick') return rnd([...(r.hand ? ['hand'] : []), ...r.eq]);
    if (r.t === 'give') { sum.牌和人 = (sum.牌和人 || 0) + 1; return r.opt && Math.random() < .2 ? null : {cards: some(r.list, r.n), targets: [rnd(r.to)]}; }
    if (r.t !== 'play') return r.opt && Math.random() < .3 ? [] : some(r.kin ? r.list.filter((c, i) => r.kin.indexOf(r.kin[i]) === i) : r.list, r.min + (Math.random() * (r.max - r.min + 1) | 0));
    const l = []; for (const c of me.hand) if (G.usable(me, c)) { const s = G.spec(me, c), ts = s.auto ? [] : some(s.list, Math.max(s.min, 1)); if (!G.sole(ts)) l.push({card: c, targets: ts}); } // 翻面的候远不能单独被选，界面上也按不了确定
    for (const s of G.actives(me)) if (G.skillOk(me, s)) { const {cards: c, targets: t} = s.act, n = c ? CD.num(c.min, G, me) : 0, cs = c ? some(me.hand.filter(x => c.f(G, me, x)), Math.min(Math.max(n, 1), CD.num(c.max ?? 1, G, me))) : [], k = t ? CD.num(t.max, G, me, cs) && Math.max(1, CD.num(t.min, G, me, cs)) : 0, ts = t ? some(G.alive().filter(q => t.f(G, me, q, cs)), k) : []; if (cs.length >= n && ts.length >= k && (!s.act.valid || s.act.valid(G, me, cs, ts))) l.push({skill: s.id, cards: cs, targets: ts}); }
    return l.length && Math.random() < .85 ? rnd(l) : {end: true};
  }
  reply(d) {
    if (this.ask !== d || !this.conn) return; const {R, o} = this; if (o.lazy) return; if (Math.random() < .02) { const c = this.conn; this.conn = null; R.drop(this.man, c); this.drops = (this.drops || 0) + 1; setTimeout(() => { if (R.closed || !R.men.includes(this.man)) return; const x = R.back(this.token, this.plug()); if (x.err) bad.push('回不来：' + x.err); }, Math.random() * 30); return; }
    if (Math.random() < .03) for (const x of [undefined, 7, 'x', [], [999], {card: -1, targets: [0]}, {skill: '__proto__', cards: [1, 1], targets: null}, {targets: {length: 9}}, [0, 0]]) { const was = R.wait?.id; R.answer(this.man, d.id, x); if (R.wait?.id !== was) return; }
    const r = CD.unpack(d.r, this.G), v = this.choose(r), no = this.R.askNo; this.R.answer(this.man, d.id, JSON.parse(JSON.stringify(CD.packAnswer(r, v) ?? null)));
    if (R.wait && R.wait.id === d.id && R.askNo === no) bad.push(`服务器不认正常的回答 ${d.r.title || d.r.t}：${JSON.stringify(CD.packAnswer(r, v))}`);
  }
}
(async () => {
  const quiet = console.error; console.error = (...a) => { bad.push(a.map(x => x.stack || x).join(' ')); quiet(...a); };
  const one = async g => {
    const size = g % 3 ? 8 : 5, n = g % size + 1, R = new Room('T' + g, {size, hard: g % 2 === 1, rate: .002}), F = Array.from({length: n}, (_, i) => new Fake(R, i === 1 ? '<b>坏人' : '玩家', {lazy: n > 1 && i === n - 1 && g % 4 === 0}));
    for (const f of F) { const r = R.join(f.name, f.plug()); if (r.err) bad.push(r.err); f.man = r.man; } if (R.men.some(m => /[<>]/.test(m.name)) || new Set(R.men.map(m => m.name)).size !== n) bad.push('名字没清干净');
    if (R.join('多', {send() {}}).err === undefined !== n < size) bad.push('满员判断不对'); while (R.men.length > n) R.leave(R.men[n]);
    if (n > 1) { R.start(F[1].man); if (R.state !== 'lobby') bad.push('不是房主也能开始'); } R.start(F[0].man); if (g % 5 === 4 && n > 2) setTimeout(() => R.men.includes(F[1].man) && R.leave(F[1].man), 60);
    const t = Date.now(); while (R.state !== 'lobby' && !R.closed && Date.now() - t < 60000) await new Promise(r => setTimeout(r, 5)); if (R.state !== 'lobby') bad.push(`第 ${g} 局卡住：${R.state} ${JSON.stringify(R.wait && {t: R.wait.r.t, title: R.wait.r.title})}`);
    const w = F.find(f => f.over); if (w) sum[w.over.side] = (sum[w.over.side] || 0) + 1; sum.询问 = (sum.询问 || 0) + F.reduce((a, f) => a + f.asks, 0); sum.断线 = (sum.断线 || 0) + F.reduce((a, f) => a + (f.drops || 0), 0); R.close(); };
  for (let i = 0; i < N; i += 10) await Promise.all(Array.from({length: Math.min(10, N - i)}, (_, j) => one(i + j)));
  /* 打完那一刻正好在刷新网页：位子还在，能回来；掉线早就超过 60 秒的才请走，一直不回来的到时间也请走 */
  { const run = CD.Game.prototype.run, zz = ms => new Promise(r => setTimeout(r, ms)); let end; CD.Game.prototype.run = () => new Promise(r => { end = r; });
    const R = new Room('E', {size: 5, rate: .005}), F = [0, 1, 2, 3].map(i => new Fake(R, '玩家' + i, {})); for (const f of F) { f.check = () => {}; f.man = R.join(f.name, f.plug()).man; } R.start(F[0].man); for (let i = 0; i < 200 && !end; i++) await zz(5);
    const off = f => { const c = f.conn; f.conn = null; R.drop(f.man, c); }; off(F[1]); off(F[2]); off(F[3]); F[2].man.gone -= 1000; end(); await zz(5);
    if (R.state !== 'lobby' || !R.men.includes(F[1].man) || R.men.includes(F[2].man)) bad.push('打完时刚断线的人被请走了，或者早就掉线的没请走'); if (R.back(F[1].token, F[1].plug()).err) bad.push('打完时刷新网页，回不到房间'); await zz(400); if (!R.men.includes(F[1].man) || R.men.includes(F[3].man)) bad.push('回来的人又被请走了，或者一直不回来的没让出位子'); R.close(); CD.Game.prototype.run = run; }
  /* 聊天：人人收到、断线接回能补看、限速、清掉乱码、选角色时不带座位、出局的人标出来、消息里没有口令 */
  { const run = CD.Game.prototype.run, zz = ms => new Promise(r => setTimeout(r, ms)); let end; CD.Game.prototype.run = () => new Promise(r => { end = r; }); const R = new Room('L', {size: 5, rate: .005}), F = [0, 1, 2].map(i => new Fake(R, '玩家' + i, {}));
    for (const f of F) { f.check = () => {}; f.heard = []; const get = f.get; f.get = function (d) { if (d.k === 'talk') this.heard.push(d); if (d.k === 'talks') this.old = d.l; get.call(this, d); }; f.man = R.join(f.name, f.plug()).man; } const last = f => f.heard.at(-1)?.t, want = (ok, s) => { if (!ok) bad.push('聊天：' + s); };
    R.talk(F[0].man, '  你\n好\u202e '); want(F.every(f => last(f)?.x === '你 好' && last(f).name === '玩家0' && last(f).s === -1), '等人时没有人人收到'); const n = F[0].heard.length; for (const x of [undefined, null, '', ' \n', '\u200b', '\u3164']) R.talk(F[0].man, x); want(F[0].heard.length === n, '空消息发出去了');
    want([...cleanTalk('灯'.repeat(500))].length === TALK.len && cleanTalk('a' + '\u0301'.repeat(50)).length === 3 && cleanTalk('👨‍👩‍👧') === '👨‍👩‍👧', '长度或表情处理不对'); R.talk({no: 9, said: []}, '外人'); want(F[0].heard.length === n, '不在房间里的人也能说');
    for (let i = 0; i < 9; i++) R.talk(F[1].man, '刷' + i); want(F[0].heard.length === n + TALK.many && F[1].heard.at(-1).no === true && !F[0].heard.some(d => d.no), '限速不对'); R.start(F[0].man); R.talk(F[2].man, '选谁'); want(last(F[0]).s === -1, '选角色时漏了座位'); for (let i = 0; i < 200 && !end; i++) await zz(5);
    R.talk(F[2].man, '开打'); want(last(F[0]).s === F[2].man.seat && !last(F[0]).out, '对局中没带座位'); R.G.ps[F[2].man.seat].alive = false; R.talk(F[2].man, '我没了'); want(last(F[0]).out === true, '出局没标出来'); const c = F[1].conn; F[1].conn = null; R.drop(F[1].man, c); R.talk(F[0].man, '还在吗'); R.back(F[1].token, F[1].plug()); want(F[1].old.at(-1).x === '还在吗', '断线回来没补上');
    want(!F.some(f => F.some(g => JSON.stringify([f.heard, f.old]).includes(g.token))), '消息里带了口令'); end(); await zz(5); R.close(); CD.Game.prototype.run = run; }
  const kinds = {}; for (const b of bad) kinds[b] = (kinds[b] || 0) + 1; console.log(`${N} 局`, sum, '问题', bad.length); Object.entries(kinds).slice(0, 8).forEach(([k, n]) => console.log(n, '次', k)); process.exit(bad.length ? 1 : 0);
})();
