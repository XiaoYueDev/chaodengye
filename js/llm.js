/* 让大模型替座位打牌：把这个座位看得到的局面写成文字，发给玩家自己填的接口，再核对回答合不合规则。
   不碰界面，可以在 Node 里跑。只在单人版用，入口和开关在 js/ui.js。
   两条底线：只写这个座位本来就看得到的内容（别人的手牌、身份、扣着的牌一律只说张数或不说）；key 只放进请求头，不进对局记录、报错和日志 */
(function (root) {
'use strict';
const CD = root.CD, num = CD.num, {KINDS, ROLES, SUITS, SLOTS} = CD;
/* list：玩家存的几个模型，每个是 {id, url, key, model}；wait：每个决定最多等几秒 */
const cfg = {list: [], wait: 60};

/* ---------- 接口 ---------- */
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
/* 玩家填的地址 → 真正要请求的地址。填到 /v1 就行，写全了也认。看不懂就返回空 */
function endpoint(s) {
  s = String(s || '').trim(); if (!s) return null; if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = (/^(localhost|127\.|\[::1\])/.test(s) ? 'http://' : 'https://') + s;
  let u; try { u = new URL(s); } catch (e) { return null; } if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  let p = u.pathname.replace(/\/+$/, ''); const claude = u.hostname === 'api.anthropic.com' && !/\/chat\/completions$/.test(p) || /\/messages$/.test(p);
  if (!/\/(chat\/completions|messages)$/.test(p)) p = (p || '/v1') + (claude ? '/messages' : '/chat/completions'); u.pathname = p; u.hash = '';
  return {url: u.href, claude, local: LOCAL.test(u.hostname), plain: u.protocol === 'http:'};
}
const ready = c => !!(c && endpoint(c.url) && c.model.trim());
/* k：出错的种类。界面按它写提示，stop 为真的不用再试，改设置才有用 */
class Fail extends Error { constructor(k, msg, stop = false) { super(msg); this.k = k; this.stop = stop; } }
const clean = s => { s = String(s ?? ''); for (const c of cfg.list) if (c.key) s = s.split(c.key).join('***'); return s.replace(/\b(sk|key)-[\w*-]{6,}/gi, '***').replace(/[<>&"`\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim(); };
const sleep = (ms, sig) => new Promise((ok, no) => { const t = setTimeout(ok, ms); sig?.addEventListener('abort', () => { clearTimeout(t); no(new Fail('stop', '已取消')); }, {once: true}); });

/* 浏览器不说是跨域被拒还是根本连不上，只好再探一次：不带 key，只看有没有人应答 */
async function why(e, sig) {
  if (root.navigator && root.navigator.onLine === false) return new Fail('net', '现在没有联网。');
  let up = false; try { await root.fetch(new URL(e.url).origin + '/', {mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: sig}); up = true; } catch (x) { /* 连不上 */ }
  if (sig?.aborted) return null;
  return up ? new Fail('cors', '这个地址有应答，但不允许网页直接调用（跨域限制）。换一家支持浏览器直连的接口，或用自己的中转地址。', true) : new Fail('net', e.local ? '连不上本机的接口。看看程序开了没有、端口对不对，并允许这个网页访问。' : '连不上这个地址。检查有没有写错，或换个网络。');
}
const REASON = {400: '接口不接受这次请求，多半是模型名不对', 401: 'key 不对，或已经失效', 402: '额度不够了', 403: '这个 key 没有权限', 404: '找不到，地址或模型名写错了', 429: '请求太多，或额度用完了'};
/* 用模型 m 发一次请求，返回它写的字。msgs 第一条是 system */
async function call(m, msgs, sig) {
  const e = endpoint(m.url); if (!e) throw new Fail('url', '接口地址看不懂，应该像 https://…/v1 这样。', true); if (!m.model.trim()) throw new Fail('model', '还没填模型名。', true);
  if (e.plain && !e.local && root.location?.protocol === 'https:') throw new Fail('mixed', '这个网页是 https 的，浏览器不让它请求 http 地址。请换成 https 地址。', true);
  const key = m.key.trim(), head = {'content-type': 'application/json'}; if (/[^\x21-\x7e]/.test(key)) throw new Fail('key', 'key 里有空格或中文，重新复制一遍。', true);
  if (e.claude) { head['anthropic-version'] = '2023-06-01'; head['anthropic-dangerous-direct-browser-access'] = 'true'; if (key) head['x-api-key'] = key; } else if (key) head.authorization = 'Bearer ' + key;
  const body = e.claude ? {model: m.model.trim(), max_tokens: 4096, system: msgs[0].content, messages: msgs.slice(1)} : {model: m.model.trim(), messages: msgs, stream: false};
  const ctl = new AbortController(), stop = () => ctl.abort(); let late = false; const t = setTimeout(() => { late = true; stop(); }, cfg.wait * 1000); if (sig?.aborted) stop(); sig?.addEventListener('abort', stop, {once: true});
  const cut = () => late ? new Fail('slow', `等了 ${cfg.wait} 秒还没有回答。`) : new Fail('stop', '已取消');
  try {
    for (let go = 0; ; go++) {
      let res, txt; try { res = await root.fetch(e.url, {method: 'POST', headers: head, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store', signal: ctl.signal}); txt = await res.text(); }
      catch (x) { if (ctl.signal.aborted) throw cut(); throw await why(e, ctl.signal) || cut(); }
      let j = null; try { j = JSON.parse(txt); } catch (x) { /* 不是 JSON */ }
      if (!res.ok) {
        if ((res.status === 429 || res.status >= 500) && go < 2) { const w = Number(res.headers.get('retry-after')); try { await sleep(Math.min(10, w > 0 ? w : 1.5 * (go + 1)) * 1000, ctl.signal); } catch (x) { throw cut(); } continue; }
        const t = clean(j?.error?.message || (typeof j?.error === 'string' ? j.error : '') || j?.message).slice(0, 120); throw new Fail('http', `${REASON[res.status] || (res.status >= 500 ? '对方的服务出错了' : '接口拒绝了请求')}（${res.status}）。${t ? '对方说：' + t : ''}`, [401, 402, 403, 404].includes(res.status));
      }
      const c = e.claude ? j?.content?.filter?.(x => x.type === 'text').map(x => x.text).join('') : j?.choices?.[0]?.message?.content, out = Array.isArray(c) ? c.map(x => x?.text || '').join('') : c;
      if (!j || typeof out !== 'string') throw new Fail('shape', '对方的回答不是对话接口的格式，地址可能写错了。', !j); if (!out.trim()) throw new Fail('empty', '模型回了空内容。'); return out;
    }
  } finally { clearTimeout(t); sig?.removeEventListener('abort', stop); }
}
/* 从回答里找出最后一个完整的 {…}。会思考的模型常在前面写一大段，也常包一层代码框 */
function dig(s) {
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, ''); for (let b = s.lastIndexOf('}'); b >= 0; b = s.lastIndexOf('}', b - 1)) for (let a = s.lastIndexOf('{', b), n = 0; a >= 0 && n < 12; a = a ? s.lastIndexOf('{', a - 1) : -1, n++) { try { const o = JSON.parse(s.slice(a, b + 1)); if (o && typeof o === 'object') return o; } catch (e) { /* 接着往前找 */ } }
  return null;
}

/* ---------- 把局面写成文字 ---------- */
const nm = c => `【${KINDS[c.k].n}${c.nat ? '·' + CD.NAT[c.nat] : ''}】${c.ghost ? '' : SUITS[c.s] + CD.rank(c.h)}${c.gift ? '（带“赠”字）' : ''}`, card = c => `c${c.id}${nm(c)}`;
const seat = p => `${p.i + 1}号${p.n}`, flat = s => String(s).replace(/\s*\n\s*/g, ' ');
const RULES = (() => {
  const T = {b: '基本牌', t: '锦囊牌', d: '延时锦囊牌', e: '装备牌'}, by = {}; for (const k in KINDS) (by[KINDS[k].type] ||= []).push(`【${KINDS[k].n}】${KINDS[k].slot ? `（${SLOTS[KINDS[k].slot]}）` : ''}${KINDS[k].d}`);
  return `你在玩身份卡牌游戏《潮灯夜》，操纵其中一个座位。尽力让自己的身份获胜。

身份和获胜条件：
${Object.values(ROLES).map(r => `${r.n}：${r.goal}`).join('\n')}
只有掌灯人开局公开。其他人的身份要从他们帮谁、打谁来猜，出局才亮出。

规则：
每个回合依次是开始、判定、摸牌（两张）、出牌、弃牌（手牌留到和当前体力一样多）、结束。
按座位号从小到大轮流，最大号的下家是 1 号。距离是两人之间隔的座位数，取近的一边，出局的不算；攻击范围默认 1，由武器改变。
♥♦ 是红色，♠♣ 是黑色。点数 A 是 1，J、Q、K 是 11、12、13。
【突袭】出牌阶段限用一次。体力归零时濒死，没人救就出局。受到伤害先扣护盾。
击倒熄灯客的人摸三张牌；掌灯人击倒护灯使，弃掉所有手牌和装备。

牌：
${Object.entries(by).map(([k, l]) => `${T[k]}\n${l.join('\n')}`).join('\n')}

每次我会给你现在看得到的局面和一个问题。牌用 c 加数字表示，角色用座位号表示。
只回答一个 JSON 对象，不要写别的。都要带上 "reason"：用一句不超过 40 个字的中文说明理由。`;
})();
/* 角色身上的公开标记，和界面头像上的是同一份说法 */
const marks = p => [...Object.entries(CD.MARKS).filter(([k, M]) => M.say && (Array.isArray(p.m[k]) ? p.m[k].length : p.m[k])).map(([k, M]) => M.say(p.m[k], p)), ...p.sk.filter(s => s.badge && s.say && s.badge(p)).map(s => s.say(p))];
const STATE = {ready: '未用', live: '生效中', spent: '已用', doing: '进行中', won: '成功', lost: '失败'};
function about(G, me, p) {
  const own = p === me, dark = !!p.veil && !own, l = [`${seat(p)}${own ? '（你）' : ''}`]; if (!p.alive) return `${l[0]}：已出局，身份是${ROLES[p.role].n}`;
  l.push(own || p.shown ? `身份${ROLES[p.role].n}${own && !p.shown ? '（别人还不知道）' : ''}` : '身份未知', dark ? '体力未知' : `体力${p.hp}/${p.max}`); if (p.shield) l.push(`护盾${p.shield}`); l.push(`手牌${p.hand.length}张`);
  const eq = G.eqs(p); if (eq.length) l.push('装备' + eq.map(nm).join('')); if (p.judge.length) l.push('判定区有' + p.judge.map(j => `【${KINDS[CD.jk(j)].n}】`).join('')); if (p.link) l.push('横置中'); if (p.stun) l.push('翻面中，下个回合跳过'); if (CD.facOf(p) && !dark) l.push('势力' + CD.facOf(p)); l.push(p.sex === 'f' ? '女' : '男');
  if (!own) l.push(`你到其距离${G.dist(me, p)}${G.inR(me, p) ? '，在你的攻击范围内' : ''}`, `其到你距离${G.dist(p, me)}${G.inR(p, me) ? '，你在其攻击范围内' : ''}`);
  const out = [l.join('；')], h = own && p.veil || null; for (const s of h ? h.skills : p.sk) { const st = CD.skillState(G, p, s); out.push(`  「${s.n}」（${s.tag}${st ? '，' + STATE[st] : ''}）${flat(s.d)}`); } if (h) out.push(`  你还没登场，别人只看到“蒙面人”，真身是${h.n}。`);
  for (const m of marks(p)) out.push(`  标记：${flat(m)}`); for (const s of p.sk) { const x = s.stash?.(p); if (x && x[1]?.length && (x[2] || own)) out.push(`  ${x[0]}：${x[1].map(c => own ? card(c) : nm(c)).join('、')}`); }
  return out.join('\n');
}
/* 这个座位私下知道的事和自己说过的理由。跟着这一局走，不写进对局记录 */
const mind = new WeakMap(), mem = (G, p) => { let m = mind.get(G); if (!m) mind.set(G, m = new Map()); let x = m.get(p.i); if (!x) m.set(p.i, x = {seen: [], said: []}); return x; };
const PHASE = {start: '回合开始', judge: '判定', draw: '摸牌', play: '出牌', drop: '弃牌', finish: '回合结束'};
function table(G, p) {
  const m = mem(G, p), log = G.logs.filter(l => l.cls !== 'why').slice(-50).map(l => l.s);
  return `第${G.round}轮，${G.cur ? `${seat(G.cur)}的${PHASE[G.ph] || ''}阶段` : '开局'}。牌堆${G.deck.length}张。这局共有${[...new Set(CD.SETUPS[G.ps.length] || [])].map(k => `${ROLES[k].n}${CD.SETUPS[G.ps.length].filter(x => x === k).length}名`).join('、')}。

场上：
${G.ps.map(q => about(G, p, q)).join('\n')}

你的手牌：${p.hand.length ? p.hand.map(card).join('、') : '没有'}
${m.seen.length ? `\n只有你知道：\n${m.seen.join('\n')}\n` : ''}${m.said.length ? `\n你前几次的理由：\n${m.said.join('\n')}\n` : ''}
最近发生的事（从早到晚）：
${log.join('\n') || '还没有'}`;
}

/* ---------- 问题和回答 ---------- */
const many = (a, b) => a === b ? `${a}` : b > 90 ? `至少 ${a}` : `${a} 到 ${b}`, tryit = (f, d) => { try { return f(); } catch (e) { return d; } };
function moves(G, p) {
  const use = [], no = [], sk = []; for (const c of p.hand) {
    if (!G.usable(p, c)) { no.push(`${card(c)}：${G.why(p, c)}`); continue; } const k = G.kind(p, c), sp = G.spec(p, c, k), as = k !== c.k ? `，当【${KINDS[k].n}】用` : '';
    use.push(`${card(c)}${as}：${sp.auto ? '不用选目标' : `目标选 ${many(sp.min, sp.max)} 名，可选 ${sp.list.map(seat).join('、')}${k === 'cable' ? '；不选目标就是弃掉它再摸一张' : ''}`}`); }
  for (const s of G.actives(p)) if (G.skillOk(p, s)) { const {cards: c, targets: t} = s.act, l = [`技能 ${s.id}「${s.n}」`], free = !c || !num(c.min, G, p, []);
    if (c) l.push(`选 ${many(num(c.min, G, p, []), num(c.max, G, p, []))} 张手牌，可选 ${p.hand.filter(x => tryit(() => c.f(G, p, x), false)).map(x => 'c' + x.id).join('、') || '无'}`);
    if (t) { const a = tryit(() => num(t.min, G, p, []), 1), b = tryit(() => num(t.max, G, p, []), 1), vary = typeof t.max === 'function' || typeof t.min === 'function', q = G.alive().filter(x => tryit(() => t.f(G, p, x, []), false)); l.push(`${c && vary ? '目标人数和选的牌有关，见技能说明' : `目标选 ${many(a, b)} 名`}${q.length ? `，${free ? '' : '大致'}可选 ${q.map(seat).join('、')}` : ''}`); }
    if (s.act.bad) l.push(s.act.bad); sk.push(l.join('；')); }
  return {use, no, sk};
}
/* 返回 {q 问题, must 不用问就知道的答案} */
function question(G, p, r) {
  const T = flat(r.title || ''), who = l => l.map(seat).join('、');
  if (r.t === 'play') { const {use, no, sk} = moves(G, p); if (!use.length && !sk.length) return {must: {end: true}};
    return {q: `轮到你出牌，选下一步做什么。做完会再问你，直到你结束。
能用的牌：
${use.join('\n') || '没有'}
能用的技能：
${sk.join('\n') || '没有'}
${no.length ? `现在不能用的牌：\n${no.join('\n')}\n` : ''}
用牌回答 {"card":"c12","targets":[3],"reason":"…"}，targets 写座位号，不用选目标就写 []。
用技能回答 {"skill":"技能代号","cards":["c12"],"targets":[3],"reason":"…"}，不需要的写 []。
结束出牌回答 {"end":true,"reason":"…"}。`}; }
  if (r.t === 'yes') return {q: `${T}${r.d ? '\n' + flat(r.d) : ''}\n回答 {"yes":true,"reason":"…"} 或 {"yes":false,"reason":"…"}。`};
  if (r.t === 'option') { if (r.opts.length === 1 && !r.opt) { mem(G, p).seen.push(T); return {must: r.opts[0][0]}; }
    return {q: `${T}\n${r.opts.map(([, t], i) => `${i + 1}. ${flat(t)}`).join('\n')}\n回答 {"option":序号,"reason":"…"}。${r.opt ? '不发动就写 {"option":0,"reason":"…"}。' : ''}`}; }
  if (r.t === 'targets') { const a = r.min ?? 1, b = r.max ?? 1; if (!r.opt && a === b && r.list.length === a) return {must: r.list.slice()};
    return {q: `${T}\n可选：${who(r.list)}\n选 ${many(a, b)} 名，回答 {"targets":[座位号],"reason":"…"}。${r.opt ? '不选就写 []。' : ''}${r.sole ? '翻面的角色不能是唯一目标。' : ''}`}; }
  if (r.t === 'give') return {q: `${T}\n可选的牌：${r.list.map(card).join('、')}\n可选的人：${who(r.to)}\n选 ${r.n} 张牌和 1 名角色，回答 {"cards":["c12"],"targets":[3],"reason":"…"}。${r.opt ? '不发动就两项都写 []。' : ''}`};
  if (r.t === 'pick') { if (!r.eq.length) return {must: r.n ? Array(r.n).fill('hand') : 'hand'};
    return {q: `${T}\n${seat(r.who)}有手牌 ${r.hand} 张（看不到是什么）${r.eq.length ? `，明着的牌：${r.eq.map(card).join('、')}` : ''}\n挑 ${r.n || 1} 张，回答 {"cards":["hand"],"reason":"…"}，"hand" 是随机一张手牌，明着的牌写编号。`}; }
  const see = r.show && r.show.some(c => !r.list.includes(c)) ? `\n亮出的牌：${r.show.map(card).join('、')}` : '', kin = r.kin ? '\n这几组每组最多选一张：' + [...new Set(r.kin)].map(k => r.list.filter((c, i) => r.kin[i] === k).map(c => 'c' + c.id).join('、')).join('；') : '';
  return {q: `${T}${see}\n可选：${r.list.map((c, i) => card(c) + (r.by ? `（${r.by[i]}）` : '')).join('、')}${kin}\n选 ${many(r.min ?? 1, r.max ?? 1)} 张，回答 {"cards":["c12"],"reason":"…"}。${r.order ? '按你要的先后次序写。' : ''}${r.opt ? r.reorder ? '顺序不变就写 []。' : '不选就写 []。' : ''}`};
}
/* 核对回答。合规就返回 {a: 答案}，不合规返回 {no: 哪里不对} */
function read(G, p, r, o) {
  const no = s => ({no: s}); if (!o) return no('没找到 JSON 对象');
  const arr = x => x === undefined || x === null ? [] : Array.isArray(x) ? x : [x];
  const pick = (ids, list, key, f) => { const l = arr(ids).map(x => list.find(y => y[key] === f(x))); return l.every(Boolean) && new Set(l).size === l.length ? l : null; };
  const cid = x => +(/\d+/.exec(typeof x === 'object' ? '' : String(x)) || [NaN])[0], cards = (x, l) => pick(x, l, 'id', cid), ppl = (x, l) => pick(x, l, 'i', x => cid(x) - 1);
  if (r.t === 'yes') return typeof o.yes === 'boolean' ? {a: o.yes} : no('"yes" 要写 true 或 false');
  if (r.t === 'option') { const i = Number(o.option ?? NaN); return i === 0 && r.opt ? {a: null} : r.opts[i - 1] ? {a: r.opts[i - 1][0]} : no('"option" 不在可选的序号里'); }
  if (r.t === 'pick') { const n = r.n || 1, l = arr(o.cards ?? o.card), e = cards(l.filter(x => x !== 'hand'), r.eq), h = l.length - (e?.length || 0); if (!e || l.length !== n || h > r.hand) return no(`要挑 ${n} 张，只能写 "hand" 或明着的牌`); const a = l.map(x => x === 'hand' ? x : r.eq.find(c => c.id === cid(x))); return {a: r.n ? a : a[0]}; }
  if (r.t === 'targets') { const l = ppl(o.targets, r.list); if (!l) return no('有的座位号不在可选范围里'); if (!(l.length ? l.length >= (r.min ?? 1) && l.length <= (r.max ?? 1) : r.opt || !r.min)) return no('人数不对'); return r.sole && G.sole(l) ? no('翻面的角色不能是唯一目标') : {a: l}; }
  if (r.t === 'give') { const c = cards(o.cards, r.list), t = ppl(o.targets, r.to); if (!c || !t) return no('牌或座位号不在可选范围里'); if (r.opt && !c.length && !t.length) return {a: null}; return c.length === r.n && t.length === 1 ? {a: {cards: c, targets: t}} : no(`要选 ${r.n} 张牌和 1 名角色`); }
  if (r.t === 'cards') { const l = cards(o.cards ?? o.card, r.list); if (!l) return no('有的牌不在可选范围里'); if (r.kin && new Set(l.map(c => r.kin[r.list.indexOf(c)])).size !== l.length) return no('同一组里选了不止一张'); return (l.length ? l.length >= (r.min ?? 1) && l.length <= (r.max ?? 1) : r.opt || !r.min) ? {a: l} : no('张数不对'); }
  if (o.end === true) return {a: {end: true}}; const ts = ppl(o.targets, G.alive()); if (!ts) return no('有的座位号不对，或已经出局');
  if (o.skill) {
    const s = G.actives(p).find(s => s.id === o.skill || s.n === String(o.skill).replace(/[「」]/g, '')); if (!s || !G.skillOk(p, s)) return no('这个技能现在不能用'); const {cards: c, targets: t, valid} = s.act, cs = cards(o.cards, p.hand); if (!cs) return no('有的牌不在你手里');
    const inside = (n, q) => n >= num(q?.min ?? 0, G, p, cs) && n <= num(q?.max ?? 0, G, p, cs); if (!inside(cs.length, c) || !cs.every(x => c.f(G, p, x))) return no('选的牌不符合这个技能的要求'); if (!inside(ts.length, t) || !ts.every(x => t.f(G, p, x, cs))) return no('选的目标不符合这个技能的要求');
    if (s.act.hit && G.sole(ts)) return no('翻面的角色不能是唯一目标'); if (valid && !valid(G, p, cs, ts)) return no(s.act.bad || '这样选不符合技能说明'); return {a: {skill: s.id, cards: cs, targets: ts}};
  }
  const c = cards(o.card, p.hand)?.[0]; if (!c) return no('这张牌不在你手里'); if (!G.usable(p, c)) return no('这张牌现在不能用：' + G.why(p, c)); const sp = G.spec(p, c); if (sp.auto) return {a: {card: c, targets: []}};
  if (!ts.every(t => sp.list.includes(t)) || ts.length < sp.min || ts.length > sp.max) return no('目标或人数不对'); return G.sole(ts) ? no('翻面的角色不能是唯一目标') : {a: {card: c, targets: ts}};
}
/* 把答案说成一句话，写进“电脑思路” */
function spell(G, p, r, a) {
  const cs = l => l.map(c => c === 'hand' ? '一张手牌' : G.cn(c)).join('、'), ts = l => l.map(t => t.n).join('、');
  if (r.t === 'play') return a.end ? '结束出牌' : `${a.skill ? `「${G.actives(p).find(s => s.id === a.skill).n}」${a.cards.length ? ' ' + cs(a.cards) : ''}` : G.cn(a.card)}${a.targets.length ? ' → ' + ts(a.targets) : ''}`;
  if (r.t === 'yes') return a ? '发动' : '不发动'; if (r.t === 'option') return a === null ? '不发动' : String(r.opts.find(o => o[0] === a)[1]); if (r.t === 'pick') return cs([].concat(a)); if (r.t === 'give') return a ? `把${cs(a.cards)}交给${ts(a.targets)}` : '不发动';
  return r.t === 'targets' ? ts(a) || '不选' : cs(a) || '不出';
}
/* 模型显示出来的名字：去掉前面的厂商路径 */
const title = m => clean(m.model).split('/').pop().slice(0, 40) || '没填模型名';
/* 让模型 m 做一次完整的决定。答案不合规则会指出来再问一次；还不行就抛错，由调用的人换电脑来选。返回 {a, why, pick, calls} */
async function decide(m, G, p, r, sig) {
  const {q, must} = question(G, p, r); if (q === undefined) return {a: must, calls: 0};
  const msgs = [{role: 'system', content: RULES}, {role: 'user', content: `${table(G, p)}\n\n现在要你决定：\n${q}`}]; let bad = '';
  for (let i = 1; i < 3; i++) {
    const s = await call(m, msgs, sig), o = dig(s), x = read(G, p, r, o); if (!x.no) { const w = clean(o.reason).slice(0, 80), pick = spell(G, p, r, x.a), me = mem(G, p); me.said = [...me.said, `${pick}${w ? '：' + w : ''}`].slice(-5); return {a: x.a, why: w, pick, calls: i, by: title(m)}; }
    bad = x.no; msgs.push({role: 'assistant', content: s.slice(-1500)}, {role: 'user', content: `这个回答不行：${bad}。重新选，只回答 JSON 对象。`});
  }
  throw new Fail('rule', `连着两次答得不合规则：${bad}。`);
}
/* 试一下接口通不通 */
const test = async (m, sig) => { const s = await call(m, [{role: 'system', content: '只回答一个 JSON 对象，不要写别的。'}, {role: 'user', content: '回答 {"ok":true}'}], sig); return dig(s) ? '' : '通了，但模型没按要求的格式回答，打牌时可能常要电脑代打。'; };
/* 记进对局记录的“电脑思路”，和电脑自己的决策依据放在一起 */
const note = (G, p, r, x) => { if (G.notes && x.calls) G.logs.push({s: x.why, cls: 'why', round: G.round, turn: G.turnNo, ph: G.ph || '', step: G.step, d: {p: p.i, role: p.role, hp: p.hp, pick: x.pick, mode: 'llm', by: x.by, rows: [], hand: p.hand.map(c => G.cn(c)), ...(r.t === 'play' ? {} : {ask: r.title}), ...(r.tag === 'clear' && Array.isArray(x.a) && !x.a.length ? {no: 1} : {})}}); };
CD.LLM = {cfg, endpoint, ready, call, test, decide, title, note, question, read, table, RULES, Fail, dig, clean};
if (typeof module !== 'undefined') module.exports = CD;
})(typeof window !== 'undefined' ? window : globalThis);
