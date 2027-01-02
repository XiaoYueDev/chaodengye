/* 让大模型替座位打牌：把这个座位看得到的局面写成文字，发给玩家自己填的接口，再核对回答合不合规则。
   不碰界面，可以在 Node 里跑。只在单人版用，入口和开关在 js/ui.js。
   两条底线：只写这个座位本来就看得到的内容（别人的手牌、身份、扣着的牌一律只说张数或不说）；key 只放进请求头，不进对局记录、报错和日志 */
(function (root) {
'use strict';
const CD = root.CD, num = CD.num, {KINDS, ROLES, SUITS, SLOTS} = CD;
/* list：玩家存的几个模型，每个是 {id, url, key, model, think 思考强度, way 试出来的写法}；wait：每个决定最多等几秒 */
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
/* ---------- 思考强度 ---------- */
const THINK = {off: '不思考', low: '低', medium: '中', high: '高', auto: '默认'}, level = m => THINK[m.think] ? m.think : 'off';
/* 关掉思考、调思考强度没有统一写法，各家认的字段不一样。按最可能的次序排好，接口不收（400）就换下一种；照旧在思考也换下一种。last：已经是能调到的最低，不再换。最后一种是什么都不带 */
function ways(m, e) {
  const t = level(m), who = (new URL(e.url).hostname + ' ' + m.model).toLowerCase(), none = [{}]; if (t === 'auto') return none;
  if (e.claude) return t === 'off' ? [{thinking: {type: 'disabled'}}, {thinking: {type: 'between_tools'}, output_config: {effort: 'low'}}, {output_config: {effort: 'low'}, last: 1}, ...none] : [{output_config: {effort: t}}, ...none];
  const router = /openrouter/.test(who), ef = x => router ? {reasoning: {effort: x}} : {reasoning_effort: x};
  if (t !== 'off') return [ef(t), ...(t === 'medium' ? [ef('high')] : []), ...none];
  const A = {thinking: {type: 'disabled'}}, B = {enable_thinking: false}, C = ef('none'), D = {chat_template_kwargs: {enable_thinking: false, thinking: false}}, low = {...ef('low'), last: 1};
  return [...(router ? [C] : /dashscope|aliyun|siliconflow|modelscope|qwen|qwq/.test(who) ? [B, A, D, C] : /openai\.com|googleapis|x\.ai|groq|azure|gpt-|gemini|grok|\bo\d/.test(who) ? [C, ef('minimal')] : [A, B, C, D]), low, ...none];
}
/* 试出来能用的写法记在模型上（m.way），改了地址、模型名或强度就重新试 */
const sign = m => [m.url.trim(), m.model.trim(), level(m)].join(' '), way = m => m.way?.for === sign(m) ? m.way : m.way = {for: sign(m), i: 0, text: 0};
/* 用模型 m 发一次请求，返回 {out 它写的字, think 有没有思考, ms 用时}。msgs 第一条是 system */
async function send(m, msgs, sig) {
  const e = endpoint(m.url); if (!e) throw new Fail('url', '接口地址看不懂，应该像 https://…/v1 这样。', true); if (!m.model.trim()) throw new Fail('model', '还没填模型名。', true);
  if (e.plain && !e.local && root.location?.protocol === 'https:') throw new Fail('mixed', '这个网页是 https 的，浏览器不让它请求 http 地址。请换成 https 地址。', true);
  const key = m.key.trim(), head = {'content-type': 'application/json'}; if (/[^\x21-\x7e]/.test(key)) throw new Fail('key', 'key 里有空格或中文，重新复制一遍。', true);
  if (e.claude) { head['anthropic-version'] = '2023-06-01'; head['anthropic-dangerous-direct-browser-access'] = 'true'; if (key) head['x-api-key'] = key; } else if (key) head.authorization = 'Bearer ' + key;
  const W = way(m), L = ways(m, e), t0 = Date.now(), name = m.model.trim(), make = () => { const {last, ...x} = L[Math.min(W.i, L.length - 1)]; /* 规则和技能说明放在最前面且不变，接口有缓存的话，第二次起就快了 */
    return e.claude ? {model: name, max_tokens: level(m) === 'off' ? 4096 : 8192, system: [{type: 'text', text: msgs[0].content, cache_control: {type: 'ephemeral'}}], messages: msgs.slice(1), ...x} : {model: name, messages: msgs, stream: false, ...(W.text ? {} : {response_format: {type: 'json_object'}}), ...x}; };
  const ctl = new AbortController(), stop = () => ctl.abort(); let late = false; const t = setTimeout(() => { late = true; stop(); }, cfg.wait * 1000); if (sig?.aborted) stop(); sig?.addEventListener('abort', stop, {once: true});
  const cut = () => late ? new Fail('slow', `等了 ${cfg.wait} 秒还没有回答。`) : new Fail('stop', '已取消');
  try {
    for (let go = 0; ; go++) {
      let res, txt; try { res = await root.fetch(e.url, {method: 'POST', headers: head, body: JSON.stringify(make()), credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store', signal: ctl.signal}); txt = await res.text(); }
      catch (x) { if (ctl.signal.aborted) throw cut(); throw await why(e, ctl.signal) || cut(); }
      let j = null; try { j = JSON.parse(txt); } catch (x) { /* 不是 JSON */ }
      if (!res.ok) {
        if ((res.status === 429 || res.status >= 500) && go < 2) { const w = Number(res.headers.get('retry-after')); try { await sleep(Math.min(10, w > 0 ? w : 1.5 * (go + 1)) * 1000, ctl.signal); } catch (x) { throw cut(); } continue; }
        const raw = String(j?.error?.message || txt || ''); if ([400, 422].includes(res.status) && !ctl.signal.aborted) { if (!e.claude && !W.text && /response_format|json_object|json_schema/i.test(raw)) { W.text = 1; go = -1; continue; } if (W.i < L.length - 1) { W.i++; go = -1; continue; } if (!e.claude && !W.text) { W.text = 1; go = -1; continue; } W.i = W.text = 0; }
        const t = clean(j?.error?.message || (typeof j?.error === 'string' ? j.error : '') || j?.message).slice(0, 120); throw new Fail('http', `${REASON[res.status] || (res.status >= 500 ? '对方的服务出错了' : '接口拒绝了请求')}（${res.status}）。${t ? '对方说：' + t : ''}`, [401, 402, 403, 404].includes(res.status));
      }
      const c = e.claude ? j?.content?.filter?.(x => x.type === 'text').map(x => x.text).join('') : j?.choices?.[0]?.message?.content, out = Array.isArray(c) ? c.map(x => x?.text || '').join('') : c;
      if (!j || typeof out !== 'string') throw new Fail('shape', '对方的回答不是对话接口的格式，地址可能写错了。', !j); if (!out.trim()) throw new Fail('empty', '模型回了空内容。');
      const g = j.choices?.[0]?.message, think = !!(e.claude ? j.content.some(x => /thinking/.test(x.type)) : g?.reasoning_content || g?.reasoning || j.usage?.completion_tokens_details?.reasoning_tokens || /<think>\s*\S/.test(out)), low = !!L[W.i]?.last; if (think && level(m) === 'off' && !low && W.i < L.length - 2) W.i++; /* 没关掉，下一次换个写法 */
      return {out, think, low, ms: Date.now() - t0};
    }
  } finally { clearTimeout(t); sig?.removeEventListener('abort', stop); }
}
const call = async (m, msgs, sig) => (await send(m, msgs, sig)).out;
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

每次我给你一个 JSON：现在看得到的局面，和一个要你决定的“问题”。牌用 c 加数字表示，角色用座位号表示，没写出来的项就是没有。
你只回答一个 JSON 对象，不写别的，也不要先分析。"reason" 用不超过 20 个字的中文说明理由。格式看“问题”里的“类型”：
出牌：{"reason":"…","do":[{"card":"c12","targets":[3]},{"skill":"技能代号","cards":["c12"],"targets":[3]}]}。do 按先后写完这个出牌阶段要做的事，最多 6 步，不用选目标就写 []；做完就结束出牌，什么都不做写 []。中途摸到新牌或局面有变，会再问你。
是否：{"reason":"…","yes":true}
选项：{"reason":"…","option":序号}，可以不选时写 0。
选人：{"reason":"…","targets":[座位号]}
选牌：{"reason":"…","cards":["c12"]}
给牌：{"reason":"…","cards":["c12"],"targets":[3]}
挑牌：{"reason":"…","cards":["hand"]}，"hand" 是随机一张看不到的手牌，明着的牌写编号。
“可不选”为 true 时，不选就写 []。`;
})();
/* 角色身上的公开标记，和界面头像上的是同一份说法 */
const marks = p => [...Object.entries(CD.MARKS).filter(([k, M]) => M.say && (Array.isArray(p.m[k]) ? p.m[k].length : p.m[k])).map(([k, M]) => M.say(p.m[k], p)), ...p.sk.filter(s => s.badge && s.say && s.badge(p)).map(s => s.say(p))];
const STATE = {ready: '未用', live: '生效中', spent: '已用', doing: '进行中', won: '成功', lost: '失败'};
/* 场上各人的技能说明。一局里很少变，和规则一起放在最前面 */
const skills = G => '场上角色的技能：\n' + JSON.stringify(Object.fromEntries(G.alive().map(p => [`${seat(p)}${CD.facOf(p) && !p.veil ? ' ' + CD.facOf(p) : ''} ${p.sex === 'f' ? '女' : '男'}`, Object.fromEntries(p.sk.map(s => [s.n, flat(s.d)]))])));
/* 去掉空的项，少写字 */
const lean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length) && !(v.constructor === Object && !Object.keys(v).length)));
function about(G, me, p) {
  const own = p === me, dark = !!p.veil && !own, h = own && p.veil || null; if (!p.alive) return {座位: p.i + 1, 名字: p.n, 出局: true, 身份: ROLES[p.role].n};
  const pile = {}; for (const s of p.sk) { const x = s.stash?.(p); if (x && x[1]?.length && (x[2] || own)) pile[x[0]] = x[1].map(c => own ? card(c) : nm(c)); }
  return lean({座位: p.i + 1, 名字: p.n, 身份: own || p.shown ? ROLES[p.role].n : '未知', 体力: dark ? '未知' : `${p.hp}/${p.max}`, 护盾: p.shield || 0 ? p.shield : '', 手牌数: p.hand.length, 装备: G.eqs(p).map(nm), 判定区: p.judge.map(j => `【${KINDS[CD.jk(j)].n}】`), 状态: [p.link && '横置', p.stun && '翻面，下个回合跳过'].filter(Boolean),
    ...(own ? {} : {距离: G.dist(me, p), 你打得到: G.inR(me, p), 打得到你: G.inR(p, me)}), 技能状态: Object.fromEntries(p.sk.map(s => [s.n, STATE[CD.skillState(G, p, s)]]).filter(x => x[1])), 标记: marks(p).map(flat), 牌堆: pile, ...(h ? {未登场: `别人只看到“蒙面人”，你的真身是${h.n}`, 真身技能: Object.fromEntries(h.skills.map(s => [s.n, flat(s.d)]))} : {})});
}
/* 这个座位私下知道的事和自己说过的理由。跟着这一局走，不写进对局记录 */
const mind = new WeakMap(), mem = (G, p) => { let m = mind.get(G); if (!m) mind.set(G, m = new Map()); let x = m.get(p.i); if (!x) m.set(p.i, x = {seen: [], said: [], plan: null}); return x; };
const PHASE = {start: '回合开始', judge: '判定', draw: '摸牌', play: '出牌', drop: '弃牌', finish: '回合结束'};
/* 固定的部分（规则、技能）和这一刻的局面分开：前者每次一样，接口能缓存 */
const brief = G => `${RULES}\n\n${skills(G)}`;
function state(G, p) {
  const m = mem(G, p), set = CD.SETUPS[G.ps.length] || [], log = G.logs.filter(l => l.cls !== 'why').slice(-LOGS).map(l => l.s);
  return lean({轮次: G.round, 现在: G.cur ? `${seat(G.cur)}的${PHASE[G.ph] || ''}阶段` : '开局', 牌堆剩: G.deck.length, 这局的身份: Object.fromEntries([...new Set(set)].map(k => [ROLES[k].n, set.filter(x => x === k).length])),
    你: {...about(G, p, p), 手牌: p.hand.map(card)}, 其他人: G.ps.filter(q => q !== p).map(q => about(G, p, q)), 只有你知道: m.seen, 你前几次的理由: m.said, 最近发生的事: log});
}
const LOGS = 24, table = (G, p) => brief(G) + '\n' + JSON.stringify(state(G, p));

/* ---------- 问题和回答 ---------- */
const many = (a, b) => a === b ? `${a}` : b > 90 ? `至少 ${a}` : `${a} 到 ${b}`, tryit = (f, d) => { try { return f(); } catch (e) { return d; } };
const nos = l => l.map(p => p.i + 1), ids = l => l.map(c => 'c' + c.id);
function moves(G, p) {
  const use = [], sk = []; for (const c of p.hand) {
    if (!G.usable(p, c)) continue; const k = G.kind(p, c), sp = G.spec(p, c, k);
    use.push(lean({card: card(c), 当作: k !== c.k ? `【${KINDS[k].n}】` : '', ...(sp.auto ? {} : {选几人: many(sp.min, sp.max), 可选: nos(sp.list)}), 注意: k === 'cable' ? '不选目标就是弃掉它再摸一张' : ''})); }
  for (const s of G.actives(p)) if (G.skillOk(p, s)) { const {cards: c, targets: t} = s.act, o = {skill: s.id, 名字: s.n}, free = !c || !num(c.min, G, p, []);
    if (c) Object.assign(o, {选几张: many(num(c.min, G, p, []), num(c.max, G, p, [])), 可用的牌: ids(p.hand.filter(x => tryit(() => c.f(G, p, x), false)))});
    if (t) { const a = tryit(() => num(t.min, G, p, []), 1), b = tryit(() => num(t.max, G, p, []), 1), vary = typeof t.max === 'function' || typeof t.min === 'function', q = G.alive().filter(x => tryit(() => t.f(G, p, x, []), false)); Object.assign(o, {选几人: c && vary ? '和选的牌有关，见技能说明' : many(a, b), [free ? '可选' : '大致可选']: nos(q)}); }
    if (s.act.bad) o.注意 = s.act.bad; sk.push(lean(o)); }
  return {use, sk};
}
/* 返回 {q 问题, must 不用问就知道的答案} */
function question(G, p, r) {
  const T = flat(r.title || ''), Q = o => ({q: lean(o)});
  if (r.t === 'play') { const {use, sk} = moves(G, p); return !use.length && !sk.length ? {must: {end: true}} : Q({类型: '出牌', 能用的牌: use, 能用的技能: sk}); }
  if (r.t === 'yes') return Q({类型: '是否', 问: T, 说明: r.d ? flat(r.d) : ''});
  if (r.t === 'option') { if (r.opts.length === 1 && !r.opt) { mem(G, p).seen.push(T); return {must: r.opts[0][0]}; } return Q({类型: '选项', 问: T, 选项: Object.fromEntries(r.opts.map(([, t], i) => [i + 1, flat(t)])), 可以不选: !!r.opt}); }
  if (r.t === 'targets') { const a = r.min ?? 1, b = r.max ?? 1; if (!r.opt && a === b && r.list.length === a) return {must: r.list.slice()}; return Q({类型: '选人', 问: T, 选几人: many(a, b), 可选: nos(r.list), 可不选: !!r.opt, 注意: r.sole ? '翻面的角色不能是唯一目标' : ''}); }
  if (r.t === 'give') return Q({类型: '给牌', 问: T, 选几张: r.n, 可选的牌: r.list.map(card), 选几人: 1, 可选的人: nos(r.to), 可不选: !!r.opt});
  if (r.t === 'pick') { if (!r.eq.length) return {must: r.n ? Array(r.n).fill('hand') : 'hand'}; return Q({类型: '挑牌', 问: T, 从谁那里: seat(r.who), 挑几张: r.n || 1, 看不到的手牌: r.hand, 明着的牌: r.eq.map(card)}); }
  return Q({类型: '选牌', 问: T, 亮出的牌: r.show && r.show.some(c => !r.list.includes(c)) ? r.show.map(card) : [], 选几张: many(r.min ?? 1, r.max ?? 1), 可选的牌: r.list.map((c, i) => card(c) + (r.by ? `（${r.by[i]}）` : '')), 每组最多选一张: r.kin ? [...new Set(r.kin)].map(k => ids(r.list.filter((c, i) => r.kin[i] === k))) : [], 可不选: !!r.opt, 注意: [r.order && '按你要的先后次序写', r.opt && r.reorder && '顺序不变就写 []'].filter(Boolean).join('；')});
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
  if (Array.isArray(o.do)) { if (!o.do.length) return {a: {end: true}}; o = o.do[0]; if (!o || typeof o !== 'object') return no('do 里每一步都要是对象'); } if (o.end === true) return {a: {end: true}}; const ts = ppl(o.targets, G.alive()); if (!ts) return no('有的座位号不对，或已经出局');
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
/* 出牌阶段一次定好几步，后面的步骤不用再问。摸到了没见过的牌、自己掉了体力、有人出局，或这一步已经不合规则，就作废重问 */
const scene = (G, p) => ({turn: G.turnNo, hp: p.hp, alive: G.alive().length, hand: new Set(p.hand)});
function follow(G, p, r) {
  const M = mem(G, p), L = M.plan; if (r.t !== 'play' || !L) return null; M.plan = null;
  if (L.turn !== G.turnNo || p.hp < L.hp || G.alive().length !== L.alive || p.hand.some(c => !L.hand.has(c))) return null;
  const x = read(G, p, r, {do: L.rest.slice(0, 1)}); if (x.no) return null; if (!x.a.end) M.plan = {...L, hp: p.hp, rest: L.rest.slice(1)}; return {a: x.a, why: L.why, pick: spell(G, p, r, x.a), calls: 0, plan: true, by: L.by};
}
/* 让模型 m 做一次完整的决定。答案不合规则会指出来再问一次；还不行就抛错，由调用的人换电脑来选。返回 {a, why, pick, calls} */
async function decide(m, G, p, r, sig) {
  const {q, must} = question(G, p, r); if (q === undefined) { if (r.t === 'play') mem(G, p).plan = null; return {a: must, calls: 0}; } const old = follow(G, p, r); if (old) return old;
  const msgs = [{role: 'system', content: brief(G)}, {role: 'user', content: JSON.stringify({局面: state(G, p), 问题: q})}], at = scene(G, p); let bad = '';
  for (let i = 1; i < 3; i++) {
    const s = await call(m, msgs, sig), o = dig(s), x = read(G, p, r, o); if (!x.no) { const w = clean(o.reason).slice(0, 80), pick = spell(G, p, r, x.a), me = mem(G, p); me.said = [...me.said, `${pick}${w ? '：' + w : ''}`].slice(-4); if (r.t === 'play') me.plan = Array.isArray(o.do) && !x.a.end ? {...at, rest: o.do.slice(1, 6), why: w, by: title(m)} : null; return {a: x.a, why: w, pick, calls: i, by: title(m)}; }
    bad = x.no; msgs.push({role: 'assistant', content: s.slice(-1500)}, {role: 'user', content: `这个回答不行：${bad}。重新选，只回答 JSON 对象。`});
  }
  throw new Fail('rule', `连着两次答得不合规则：${bad}。`);
}
/* 试一下接口通不通，顺便找出能关掉思考的写法。返回一句话 */
async function test(m, sig) {
  let x; for (let i = 0; i < 7; i++) { const n = way(m).i; x = await send(m, [{role: 'system', content: '只回答一个 JSON 对象，不要写别的。'}, {role: 'user', content: '1 号体力 2，2 号体力 4，3 号体力 1。谁的体力最少？回答 {"targets":[座位号]} 这样的 JSON。'}], sig); if (way(m).i === n) break; }
  const s = `通了，${(x.ms / 1000).toFixed(1)} 秒`; if (!dig(x.out)) return s + '。但模型没按要求的格式回答，打牌时可能常要电脑代打。'; if (level(m) !== 'off') return s + '，可以用。';
  return x.think || x.low ? s + '。这个模型关不掉思考，已调到能调的最低。' : s + '，没有思考。';
}
/* 记进对局记录的“电脑思路”，和电脑自己的决策依据放在一起 */
const note = (G, p, r, x) => { if (G.notes && (x.calls || x.plan)) G.logs.push({s: x.why, cls: 'why', round: G.round, turn: G.turnNo, ph: G.ph || '', step: G.step, d: {p: p.i, role: p.role, hp: p.hp, pick: x.pick, mode: 'llm', by: x.by, rows: [], hand: p.hand.map(c => G.cn(c)), ...(r.t === 'play' ? {} : {ask: r.title}), ...(r.tag === 'clear' && Array.isArray(x.a) && !x.a.length ? {no: 1} : {})}}); };
CD.LLM = {cfg, THINK, level, ways, way, send, brief, state, endpoint, ready, call, test, decide, title, note, question, read, table, RULES, Fail, dig, clean};
if (typeof module !== 'undefined') module.exports = CD;
})(typeof window !== 'undefined' ? window : globalThis);
