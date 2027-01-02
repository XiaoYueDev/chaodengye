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
/* 决策模型（jev 这类）：不会对话，只从给定的选项里挑，回每个选项的把握。看模型名或地址认出来 */
const JUDGE = /(^|[\/~_\-\s])(open)?jev(?![a-z])|decision|decide/i, FOUND = new Set(); /* FOUND：名字看不出来，对话接口说它只能走决策接口，才知道的 */
/* 玩家填的地址 → 真正要请求的地址。填到 /v1 就行，写全了也认。看不懂就返回空。
   judge：决策模型的两种写法，map 是 TypeSafe 的 /systemone（OpenRouter 也用它），list 是 OpenAI 的 /decisions；alt：找不到时换的地址 */
function endpoint(s, model = '') {
  s = String(s || '').trim(); if (!s) return null; if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = (/^(localhost|127\.|\[::1\])/.test(s) ? 'http://' : 'https://') + s;
  let u; try { u = new URL(s); } catch (e) { return null; } if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  let p = u.pathname.replace(/\/+$/, ''); const at = {local: LOCAL.test(u.hostname), plain: u.protocol === 'http:'}; u.hash = '';
  const own = /\/(systemone|decisions)$/.test(p), router = /(^|\.)openrouter\.ai$/.test(u.hostname); if (own || /(^|\.)typesafe\.ai$/.test(u.hostname) || JUDGE.test(model) || FOUND.has(model.trim())) {
    if (!own) p = router ? '/api/alpha/decisions' : (p.replace(/\/(chat\/completions|messages)$/, '') || '/v1') + '/systemone'; u.pathname = p;
    return {url: u.href, ...at, judge: router || /systemone$/.test(p) ? 'map' : 'list', alt: router && !own ? u.origin + '/api/v1/decisions' : ''};
  }
  const claude = u.hostname === 'api.anthropic.com' && !/\/chat\/completions$/.test(p) || /\/messages$/.test(p);
  if (!/\/(chat\/completions|messages)$/.test(p)) p = (p || '/v1') + (claude ? '/messages' : '/chat/completions'); u.pathname = p;
  return {url: u.href, claude, ...at};
}
const ready = c => !!(c && endpoint(c.url, c.model) && c.model.trim());
/* k：出错的种类。界面按它写提示，stop 为真的不用再试，改设置才有用 */
class Fail extends Error { constructor(k, msg, stop = false) { super(msg); this.k = k; this.stop = stop; } }
const clean = s => { s = String(s ?? ''); for (const c of cfg.list) if (c.key) s = s.split(c.key).join('***'); return s.replace(/\b(sk|key)-[\w*-]{6,}/gi, '***').replace(/[<>&"`\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim(); };
const sleep = (ms, sig) => new Promise((ok, no) => { const t = setTimeout(ok, ms); sig?.addEventListener('abort', () => { clearTimeout(t); no(new Fail('stop', '已取消')); }, {once: true}); });

/* 浏览器不说是跨域被拒还是根本连不上，只好再探一次：不带 key，只看有没有人应答 */
async function why(e, sig) {
  if (root.navigator && root.navigator.onLine === false) return new Fail('net', '现在没有联网。');
  let up = false; try { await root.fetch(new URL(e.url).origin + '/', {mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: sig}); up = true; } catch (x) { /* 连不上 */ }
  if (sig?.aborted) return null;
  return up ? new Fail('cors', `这个地址有应答，但不允许网页直接调用（跨域限制）。${/typesafe\.ai\//.test(e.url) ? '可以改用 OpenRouter：地址填 https://openrouter.ai/api/v1，模型名填 typesafe/jev-1.16，Key 也换成它家的；' : '换一家支持浏览器直连的接口，'}或用自己的中转地址。`, true) : new Fail('net', e.local ? '连不上本机的接口。看看程序开了没有、端口对不对，并允许这个网页访问。' : '连不上这个地址。检查有没有写错，或换个网络。');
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
/* 发请求之前的检查和请求头 */
function dial(m) {
  const e = endpoint(m.url, m.model); if (!e) throw new Fail('url', '接口地址看不懂，应该像 https://…/v1 这样。', true); if (!m.model.trim()) throw new Fail('model', '还没填模型名。', true);
  if (e.plain && !e.local && root.location?.protocol === 'https:') throw new Fail('mixed', '这个网页是 https 的，浏览器不让它请求 http 地址。请换成 https 地址。', true);
  const key = m.key.trim(), head = {'content-type': 'application/json'}; if (/[^\x21-\x7e]/.test(key)) throw new Fail('key', 'key 里有空格或中文，重新复制一遍。', true);
  if (e.claude) { head['anthropic-version'] = '2023-06-01'; head['anthropic-dangerous-direct-browser-access'] = 'true'; if (key) head['x-api-key'] = key; } else if (key) head.authorization = 'Bearer ' + key;
  return {e, head, id: sign(m)};
}
/* 通过的接口：之后偶尔连不上，是断线或对方出错（出错页常常不带跨域许可，浏览器一律说成跨域），不能当成不让网页用 */
const alive = new Set(), BROKE = /quota|balance|insufficient|credit|per.?day|daily|余额|欠费|额度/i;
/* 发出去，等回答。忙就等一会儿再试；make 写请求正文；other 收到拒绝时看能不能换个写法，能就返回真；done 读回答 */
async function post({e, head, id}, make, other, done, sig) {
  const ctl = new AbortController(), stop = () => ctl.abort(); let late = false; const t = setTimeout(() => { late = true; stop(); }, cfg.wait * 1000), end = Date.now() + cfg.wait * 1000; let drop = 0; if (sig?.aborted) stop(); sig?.addEventListener('abort', stop, {once: true});
  const cut = () => late ? new Fail('slow', `等了 ${cfg.wait} 秒还没有回答。`) : new Fail('stop', '已取消');
  try {
    for (let go = 0; ; go++) {
      let res, txt; try { res = await root.fetch(e.url, {method: 'POST', headers: head, body: JSON.stringify(make()), credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store', signal: ctl.signal}); txt = await res.text(); }
      catch (x) {
        if (ctl.signal.aborted) throw cut(); if (alive.has(id) && !drop++) { try { await sleep(800, ctl.signal); } catch (x) { throw cut(); } go--; continue; }
        const w = await why(e, ctl.signal) || cut(); throw alive.has(id) && w.k === 'cors' ? new Fail('net', '刚才还通，这次没连上，多半是对方临时出错。') : w; }
      let j = null; try { j = JSON.parse(txt); } catch (x) { /* 不是 JSON */ }
      if (!res.ok) {
        const ask = Number(res.headers.get('retry-after')), nap = (ask > 0 ? ask : [2, 5, 10, 20][go]) * 1000; /* 限速多半按分钟算，等久一点比让电脑代打好；等不到了就不等 */
        if ((res.status === 429 && !BROKE.test(txt) || res.status >= 500 && go < 2) && go < 4 && Date.now() + nap < end) { try { await sleep(nap, ctl.signal); } catch (x) { throw cut(); } continue; }
        if (!ctl.signal.aborted && other(res.status, String(j?.error?.message || txt || ''))) { go = -1; continue; }
        const d = j?.detail, t = clean(j?.error?.message || (typeof j?.error === 'string' ? j.error : '') || j?.message || d?.message || d?.[0]?.msg || (typeof d === 'string' ? d : '')).slice(0, 120); throw new Fail('http', `${REASON[res.status] || (res.status >= 500 ? '对方的服务出错了' : '接口拒绝了请求')}（${res.status}）。${t ? '对方说：' + t : ''}`, [401, 402, 403, 404].includes(res.status));
      }
      const out = done(j); alive.add(id); return out;
    }
  } finally { clearTimeout(t); sig?.removeEventListener('abort', stop); }
}
/* 让对话模型 m 回答一次，返回 {out 它写的字, think 有没有思考, ms 用时}。msgs 第一条是 system */
async function send(m, msgs, sig) {
  const D = dial(m), {e} = D, W = way(m), L = ways(m, e), t0 = Date.now(), name = m.model.trim();
  return post(D, () => { const {last, ...x} = L[Math.min(W.i, L.length - 1)]; /* 规则和技能说明放在最前面且不变，接口有缓存的话，第二次起就快了 */
    return e.claude ? {model: name, max_tokens: level(m) === 'off' ? 4096 : 8192, system: [{type: 'text', text: msgs[0].content, cache_control: {type: 'ephemeral'}}], messages: msgs.slice(1), ...x} : {model: name, messages: msgs, stream: false, ...(W.text ? {} : {response_format: {type: 'json_object'}}), ...x}; },
  (code, raw) => { if (code >= 400 && code < 500 && /\/(decisions|systemone)\b/.test(raw) && !FOUND.has(name)) { FOUND.add(name); throw new Fail('judge', '这是决策模型，要走决策接口。'); } if (code !== 400 && code !== 422) return false; if (!e.claude && !W.text && /response_format|json_object|json_schema/i.test(raw)) return W.text = 1; if (W.i < L.length - 1) return ++W.i; if (!e.claude && !W.text) return W.text = 1; W.i = W.text = 0; return false; },
  j => {
    const c = e.claude ? j?.content?.filter?.(x => x.type === 'text').map(x => x.text).join('') : j?.choices?.[0]?.message?.content, out = Array.isArray(c) ? c.map(x => x?.text || '').join('') : c;
    if (!j || typeof out !== 'string') throw new Fail('shape', '对方的回答不是对话接口的格式，地址可能写错了。', !j); if (!out.trim()) throw new Fail('empty', '模型回了空内容。');
    const g = j.choices?.[0]?.message, think = !!(e.claude ? j.content.some(x => /thinking/.test(x.type)) : g?.reasoning_content || g?.reasoning || j.usage?.completion_tokens_details?.reasoning_tokens || /<think>\s*\S/.test(out)), low = !!L[W.i]?.last; if (think && level(m) === 'off' && !low && W.i < L.length - 2) W.i++; /* 没关掉，下一次换个写法 */
    return {out, think, low, ms: Date.now() - t0};
  }, sig);
}
/* 让决策模型 m 从选项里挑。facts 是它判断的依据；qs 是几道题，同时回答：{ask 问什么, opts: [[代号, 说明]…]} 是单选，没有 opts 就是“要不要”。
   返回 {got: 每道题的把握，单选是 {代号: 0～1}，“要不要”是一个数, ms} */
async function weigh(m, facts, qs, sig) {
  const D = dial(m), {e} = D, t0 = Date.now(), model = m.model.trim(), map = e.judge === 'map', YES = {true: '该选它，按题目说的处置', false: '不该选它'};
  const body = map ? {model, state: facts, questions: Object.fromEntries(qs.map((q, i) => ['q' + i, q.opts ? {type: 'choice', instructions: q.ask, criteria: Object.fromEntries(q.opts)} : {type: 'noul', instructions: q.ask, criteria: YES}]))}
    : {model, input: JSON.stringify(facts), questions: qs.map((q, i) => q.opts ? {type: 'choice', name: 'q' + i, instructions: q.ask, choices: q.opts.map(([value, description]) => ({value, description}))} : {type: 'predicate', name: 'q' + i, instructions: q.ask})};
  const W = way(m); if (W.alt && e.alt) { e.url = e.alt; e.alt = ''; }
  return post(D, () => body, code => { if (code !== 404 || !e.alt) return false; e.url = e.alt; e.alt = ''; return W.alt = 1; }, j => {
    const A = j?.answers; if (!A || typeof A !== 'object') throw new Fail('shape', '对方的回答不是决策接口的格式，地址可能写错了。', !j);
    const got = qs.map((q, i) => { const a = Array.isArray(A) ? A.find(a => a?.name === 'q' + i) || A[i] : A['q' + i], P = a?.probabilities; if (!a || a.type === 'refusal') throw new Fail('empty', '模型没有回答这道题。');
      if (!q.opts) { const v = Number(a.noul ?? a.probability); if (!(v >= 0 && v <= 1)) throw new Fail('shape', '对方的回答里没有把握有多大。'); return v; }
      const o = Array.isArray(P) ? Object.fromEntries(P.map(x => [x.value, x.probability])) : P || {[a.choice]: 1}, l = Object.fromEntries(q.opts.map(([k]) => [k, Number(o[k]) || 0])); if (!Object.values(l).some(v => v > 0)) throw new Fail('shape', '对方选了不在选项里的东西。'); return l; });
    return {got, ms: Date.now() - t0};
  }, sig);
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

怎么打：
先看清自己帮谁。掌灯人是谁，局面里写着“掌灯人”的那个才是。护灯使和掌灯人是一边，别打掌灯人，也别打像护灯使的人；掌灯人更不要打自己的护灯使。熄灯客彼此是一边，合力打掌灯人。独行者要最后只剩自己，掌灯人得留到最后再打。
“关系”是按大家公开做过的事替你推的，站在你这边看，没亮身份的可能猜错。没有新线索时就按它来：对敌人用有害的牌，不对同伴用；看不出的，有敌人可打就先别动。
【闪身】什么花色都能挡任何一种【突袭】。体力不多时，能闪就闪，别硬挨。
出牌一般先摸牌、装备，再弃掉或拿走敌人的牌，再【姜酒】、【突袭】。回合结束多出来的手牌要弃掉，用得上的别攒着；【闪身】、【暖汤】、【拨雾】值得留。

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
    你: {...about(G, p, p), 手牌: p.hand.map(card)}, 其他人: G.ps.filter(q => q !== p).map(q => { const {座位, 名字, 身份, ...x} = about(G, p, q); return {座位, 名字, 身份, ...(q.alive ? {关系: side(G, p, q)} : {}), ...x}; }), 只有你知道: m.seen, 你前几次的理由: m.said, 最近发生的事: log});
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
function question(G, p, r, dry) {
  const T = flat(r.title || ''), idle = spare(G, p, r), Q = o => ({q: lean(o.问 && !dry ? {...o, 参考: stake(G, p, r)} : o)}); if (idle) return idle;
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
    const s = G.actives(p).find(s => s.id === o.skill || s.n === String(o.skill).replace(/[「」]/g, '')); if (!s || !G.skillOk(p, s)) return no('这个技能现在不能用'); const {cards: c, targets: t, valid} = s.act; if (!c && !t) return {a: {skill: s.id, cards: [], targets: []}}; /* 点了才选牌的技能，多写的不算错 */ const cs = cards(c ? o.cards : [], p.hand); if (!cs) return no('有的牌不在你手里');
    const inside = (n, q) => n >= num(q?.min ?? 0, G, p, cs) && n <= num(q?.max ?? 0, G, p, cs); if (!inside(cs.length, c) || !cs.every(x => c.f(G, p, x))) return no('选的牌不符合这个技能的要求'); if (!inside(ts.length, t) || !ts.every(x => t.f(G, p, x, cs))) return no('选的目标不符合这个技能的要求');
    if (s.act.hit && G.sole(ts)) return no('翻面的角色不能是唯一目标'); if (valid && !valid(G, p, cs, ts)) return no(s.act.bad || '这样选不符合技能说明'); return {a: {skill: s.id, cards: cs, targets: ts}};
  }
  const c = cards(o.card, p.hand)?.[0]; if (!c) return no('这张牌不在你手里'); if (!G.usable(p, c)) return no('这张牌现在不能用：' + G.why(p, c)); const sp = G.spec(p, c); if (sp.auto) return {a: {card: c, targets: []}};
  if (!ts.every(t => sp.list.includes(t)) || ts.length < sp.min || ts.length > sp.max) return no(`目标或人数不对，${nm(c)}要选 ${many(sp.min, sp.max)} 人，只能选 ${nos(sp.list).join('、')} 号`); return G.sole(ts) ? no('翻面的角色不能是唯一目标') : {a: {card: c, targets: ts}};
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
/* ---------- 决策模型 ---------- */
/* 这类模型读题只看字面、不会绕弯、资料一长就走神，还偏爱排在前面的选项（见 docs.typesafe.ai 的 model-jaggedness 和 best-practices）。所以出题守四条：
   只给这一题用得上的资料；每个选项写明有什么用；是敌是友、对谁有利这类要推的由程序先推好写明；单选把选项正着、倒着各问一遍取平均 */
const KIND = {good: new Set(['lantern', 'salve', 'market', 'dig', 'soup', 'edge']), bad: new Set(['hit', 'duel', 'blaze', 'toss', 'snatch', 'borrow', 'fog', 'famine', 'storm', 'din', 'tide'])};
/* p 眼里 q 是敌是友：引擎按公开行为猜的，和电脑用的是同一套，不看真身份 */
function side(G, p, q) { if (q === p) return '你自己'; const a = G.att(p, q), sure = q.shown || q.role === 'keeper' ? '' : '多半'; return `${q.role === 'keeper' ? '掌灯人，' : ''}${a >= .8 ? `${sure}是敌人` : a <= -.8 ? `${sure}是同伴` : '看不出是敌是友'}`; }
const blood = (p, q) => q.veil && q !== p ? '体力未知' : `体力 ${q.hp}/${q.max}${q.shield ? `，护盾 ${q.shield}` : ''}`, whom = (G, p, q) => `${seat(q)}（${side(G, p, q)}，${blood(p, q)}，手牌 ${q.hand.length} 张）`;
const what = (k, full) => `【${KINDS[k].n}】${full ? '：' + KINDS[k].d : ''}`;
/* 只挑用得上的资料：自己、别人的概况、最近几件事，和题目里提到的人、牌、技能 */
function facts(G, p, text) {
  const me = about(G, p, p), slim = ({座位, 名字, 身份, 距离, 牌堆, 技能状态, ...x}) => x, all = G.ps.flatMap(q => q.alive ? q.sk : []), M = mem(G, p), had = f => text.includes(f);
  return lean({规则: '体力归零就濒死，没人救就出局。每个回合只能用一次【突袭】，除非技能或武器允许。出牌阶段结束后，手牌多于体力的部分要弃掉。', 你: lean({...me, 目标: ROLES[p.role].goal, 手牌: p.hand.map(nm), 技能: p.veil ? null : Object.fromEntries(p.sk.map(s => [s.n, flat(s.d)]))}),
    其他人: G.ps.filter(q => q !== p && q.alive).map(q => ({谁: seat(q), 关系: side(G, p, q), ...slim(about(G, p, q))})), 出局的人: G.ps.filter(q => !q.alive).map(q => `${seat(q)}，${ROLES[q.role].n}`),
    题目里的牌: Object.fromEntries(Object.values(KINDS).filter(K => had(`【${K.n}】`)).map(K => [K.n, K.d])), 题目里的技能: Object.fromEntries(all.filter(s => had(`「${s.n}」`) && !p.sk.includes(s)).map(s => [s.n, flat(s.d)])), 题目里的人: G.ps.filter(q => q !== p && q.alive && had(q.n)).map(q => whom(G, p, q)), 只有你知道: M.seen, 最近发生的事: G.logs.filter(l => l.cls !== 'why').slice(-8).map(l => l.s)});
}
/* 问【拨雾】时，把“这张牌对谁、对你这边是好是坏”推好写明 */
function clash(G, p, r) {
  const T = flat(r.title || ''), on = /即将对(.+?)生效/.exec(T), off = /即将抵消对(?<t>.+?)的【(?<c>.+?)】/.exec(T) || /【(?<c>[^】]+)】即将被【拨雾】抵消（对(?<t>.+?)）/.exec(T), n = on ? on[1] : off?.groups.t, t = n === '你' ? p : G.ps.find(q => q.alive && q.n === n), c = on ? /【([^】]+)】即将对/.exec(T)?.[1] : off?.groups.c, k = Object.keys(KINDS).find(k => KINDS[k].n === c); if (!t || !k) return null;
  const good = KIND.good.has(k), a = t === p ? -5 : G.att(p, t), ours = a <= -.8, foe = a >= .8; return {on: !!on, k, t, good, ours, foe, known: good || KIND.bad.has(k), mine: !!on && (T.startsWith(p.n + '的【') || t === p && good)};
}
function stake(G, p, r) {
  const x = clash(G, p, r); if (!x) return ''; const {on, k, t, good, ours, foe} = x; if (!ours && !foe || !x.known) return `${what(k)}的目标${t === p ? '是你' : `是${seat(t)}，${side(G, p, t)}`}。`;
  return `${what(k)}对目标${good ? '有利' : '不利'}，目标${t === p ? '就是你' : `${seat(t)}${side(G, p, t)}`}。所以它生效对你${good === ours ? '有利' : '不利'}，${on ? good === ours ? '不该抵消' : '抵消它对你有利' : good === ours ? '该用【拨雾】保住它' : '被抵消掉正好，不用反制'}。`;
}
/* 明摆着不用出【拨雾】的，不拿去问：结果本来就对自己这边有利，或是自己刚用的牌（落到同伴头上的照问）。省下的时间最多，也免得答错 */
function spare(G, p, r) {
  const ask = r.t === 'yes', x = ask && /当【拨雾】使用/.test(r.title || '') || r.t === 'cards' && r.tag === 'clear' && (r.opt || !r.min) ? clash(G, p, r) : null; if (!x) return null;
  const sure = x.known && (x.ours || x.foe), fine = sure && (x.good === x.ours) === x.on; return fine || x.mine && !(sure && x.ours && !x.good) ? {must: ask ? false : []} : null;
}
/* 出牌时，这张牌现在用会怎样：波及谁、会不会只伤到自己人、会换掉什么装备 */
function scope(G, p, k, sp) {
  const K = KINDS[k], n = l => { const a = l.map(q => q === p ? -5 : G.att(p, q)), e = a.filter(x => x >= .8).length, f = a.filter(x => x <= -.8).length; return `敌人 ${e} 名，同伴 ${f} 名，看不出的 ${l.length - e - f} 名`; };
  if (K.slot) return p.eq[K.slot] ? `会换掉你现在的【${KINDS[p.eq[K.slot].k].n}】。` : `你的${SLOTS[K.slot]}位置空着。`; if (k === 'din' || k === 'tide') return `会波及：${n(G.others(p))}。`; if (k === 'lantern') return `受伤的人里：${n(G.alive().filter(q => q.hp < q.max))}。`;
  if (k === 'edge') return p.hand.some(c => G.kind(p, c) === 'hit') ? '你手里有【突袭】，要在出【突袭】之前用。' : '你手里没有【突袭】，用了白费。';
  if (sp.auto || !sp.list.length) return ''; if (KIND.bad.has(k) && sp.list.every(q => G.att(p, q) <= -.8)) return '现在能选的全是同伴，用了只会伤到自己人。'; return `能选的目标：${sp.list.map(q => `${seat(q)}，${side(G, p, q)}`).join('；')}。`;
}
/* 从排好名次的 l（[东西, 把握]，高的在前）里按名次试着凑 a～b 个，先试 n 个，第一个通过的就用 */
function* sets(l, a, b, n) {
  const pickN = function* (k, from, got) { if (got.length === k) { yield got; return; } for (let i = from; i <= l.length - (k - got.length); i++) yield* pickN(k, i + 1, [...got, l[i][0]]); };
  b = Math.min(b, l.length); n = Math.max(a, Math.min(b, n)); for (const k of [n, ...Array.from({length: Math.max(0, b - a + 1)}, (_, i) => a + i).filter(x => x !== n)]) if (k <= l.length) { let t = 0; for (const x of pickN(k, 0, [])) { yield x; if (++t > 200) break; } }
}
const sort = l => l.sort((x, y) => y[1] - x[1]);
/* 这类模型把握偏低又不会算账（受着伤拿着【暖汤】也说不用），只凭过不过一半来定会什么都不做。所以请电脑也看一眼（aiPlay、r.ai，用的是同一份公开信息），折成加减分并进把握里：
   模型拿得很准时仍听它的，拿不准时偏向电脑的看法 */
const tilt = (v, w) => { const x = Math.min(.995, Math.max(.005, v)); return 1 / (1 + Math.exp(-Math.log(x / (1 - x)) - w)); };
/* 电脑会怎么出牌：每件事的分数。没列出来的就是不建议做 */
function hunch(G, p) { const was = G.trace, tr = G.trace = {list: [], hint: ''}; try { G.aiPlay(p); } catch (e) { /* 算不出就不参考 */ } finally { G.trace = was; } return tr.list; }
/* 单选：正着、倒着各问一遍，取平均 */
const pickOne = (ask, list, say, lift = () => 0) => list.length === 1 ? {qs: [], read: () => [[list[0], 1]]} : {qs: [list, list.slice().reverse()].map(l => ({ask, opts: l.map(x => ['a' + list.indexOf(x), say(x)])})), read: ([g, h]) => { const l = list.map((x, i) => [x, ((g['a' + i] + h['a' + i]) / 2 + .01) * Math.exp(lift(x))]), t = l.reduce((a, x) => a + x[1], 0); return sort(l.map(([x, v]) => [x, v / t])); }};
/* 把“从 list 里选 a～b 个”写成题目。可以不选的先单独问一句“要不要”（gate），再问选哪个，免得几个差不多的选项把票分散了；要选好几个的，逐个问。返回排好名次的 l 和想选几个 n，yes 是“要不要”的把握 */
function quiz(ask, list, say, a, b, gate = '这样做对你有利吗？', each = '该选它吗？', lift = () => 0, want = 0) {
  if (!list.length || b < 1) return {qs: [], read: () => ({l: [], n: 0})};
  if (b === 1) { const P = pickOne(ask + '选哪个对你最有利？', list, say, lift); if (a >= 1) return {qs: P.qs, read: g => ({l: P.read(g), n: 1})}; return {qs: [{ask: ask + (list.length === 1 ? `可以选：${say(list[0])}。` : '') + gate}, ...P.qs], read: ([y, ...g]) => { y = tilt(y, want); return {l: P.read(g), n: y >= .5 ? 1 : 0, yes: y}; }}; }
  return {qs: list.map(x => ({ask: `${ask}其中一个是：${say(x)}。${each}`})), read: g => { const l = sort(list.map((x, i) => [x, tilt(g[i], lift(x))])); return {l, n: l.filter(x => x[1] >= .5).length, each: true}; }};
}
/* 让决策模型做一次决定，写成和对话模型一样的回答，再用 read 核对。rec 收下每道题和把握，导出时用 */
async function judge(m, G, p, r, sig, rec = {}) {
  const {q, must} = question(G, p, r, true); if (q === undefined) return {a: must, calls: 0}; const M = mem(G, p), me = `你是${seat(p)}，${ROLES[p.role].n}。`, T = (q.问 || '').replace(/([^。？！])$/, '$1。') + (q.说明 ? `（${q.说明}）` : '') + (q.注意 && !r.order ? `（${q.注意}）` : ''), F = facts(G, p, r.t === 'play' ? '' : T + stake(G, p, r)); let calls = 0; rec.局面 = F; rec.问答 = [];
  const tidy = s => s.replace(/。{2,}/g, '。').replace(/。，/g, '，').replace(/。；/g, '；');
  const go = async (...Q) => { const qs = Q.flatMap(x => x.qs).map(q => ({...q, ask: tidy(q.ask)})); let g = []; if (qs.length) { calls++; g = (await weigh(m, F, qs, sig)).got; qs.forEach((q, i) => rec.问答.push(q.opts ? {问: q.ask, 把握: q.opts.map(([k, t]) => [t, +g[i][k].toFixed(3)])} : {问: q.ask, 该: +g[i].toFixed(3)})); } let at = 0; return Q.map(x => x.read(g.slice(at, at += x.qs.length))); };
  const A = `${me}${T}${stake(G, p, r)}`, who = t => whom(G, p, t), pct = v => Math.round(v * 100) + '%', num1 = (v, c) => num(v ?? 0, G, p, c), card1 = c => c === 'hand' ? '随机一张看不到的手牌' : nm(c) + '：' + KINDS[c.k].d;
  /* rows：每个选项和把握，给“电脑思路”看 */
  const done = (a, rows, v) => { const pick = spell(G, p, r, a); M.said = [...M.said, pick].slice(-4); return {a, why: v === undefined ? '' : '把握 ' + pct(v), rows: rows.map(x => [x[0], pct(x[1]), x[2] ? 1 : 0, x[3] || '']), pick, calls, by: title(m), judge: true}; };
  const first = (l, f) => { for (const x of l) { const o = read(G, p, r, f(x)); if (!o.no) return [o.a, x]; } return null; }, lost = () => new Fail('rule', '它选的都不合规则。');
  /* 电脑会怎么答。G.trace 空着，不会写进“电脑思路” */
  let tip; if (r.t !== 'play' && r.ai) try { tip = await (r.raw || r.ai)(); rec.电脑会选 = tryit(() => spell(G, p, r, tip), ''); } catch (e) { tip = undefined; } const has = tip !== undefined, W = .9, none = !tip || Array.isArray(tip) && !tip.length, lead = !has ? 0 : none ? -W : W;
  if (r.t === 'yes') { const [y] = await go({qs: [{ask: A + '回答“是”对你有利吗？'}], read: ([y]) => tilt(y, lead)}); return done(y >= .5, [['是', y, y >= .5], ['否', 1 - y, y < .5]], Math.max(y, 1 - y)); }
  if (r.t === 'option') {
    const L = r.opts.map(([, t], i) => [i + 1, flat(t)]), [{l, n, yes}] = await go(quiz(A, L, x => x[1], r.opt ? 0 : 1, 1, '从里面选一项，比都不选对你更有利吗？', undefined, x => has && r.opts[x[0] - 1][0] === tip ? W : 0, lead)), x = first([...(r.opt && !n ? [[0]] : []), ...l.map(x => x[0])], x => ({option: x[0]})); if (!x) throw lost();
    return done(x[0], [...l.map(([o, v]) => [o[1], v, o === x[1]]), ...(r.opt ? [['都不选', 1 - yes, !x[1][0]]] : [])], x[1][0] ? yes ?? l[0][1] : 1 - yes);
  }
  if (r.t !== 'play') {
    const give = r.t === 'give', pick = r.t === 'pick', ppl = r.t === 'targets', n = r.n || 1, over = /^手牌超过上限/.test(r.title || ''), a = pick ? n : r.opt ? 0 : give ? n : r.min ?? 1, b = pick || give ? n : r.max ?? 1, list = ppl ? r.list : pick ? [...r.eq, ...(r.hand ? ['hand'] : [])] : r.list;
    const say = x => ppl ? who(x) : card1(x) + (r.by ? `（${r.by[r.list.indexOf(x)]}）` : ''), tell = x => ppl ? seat(x) : x === 'hand' ? '随机一张手牌' : nm(x), gate = r.tag === 'clear' ? '现在该打出【拨雾】吗？' : ppl ? '选一个人，比都不选对你更有利吗？' : '出这样一张牌，比不出对你更有利吗？';
    const got0 = !has || none ? [] : give ? [...tip.cards, ...tip.targets] : [].concat(tip), up = x => got0.includes(x) ? W : 0;
    /* 弃到上限：问每张值不值得留，丢最不值得留的。一张牌平时值多少由电脑估，免得丢掉【暖汤】留一把【突袭】 */
    const Q = [over ? quiz(`${me}你要弃掉多余的手牌，`, list, say, 2, 99, gate, '这张牌很有用、应该留下吗？', c => (G.val(p, c) - 4) * .6) : quiz(A + (give ? '先选给哪张牌。' : ''), list, say, give && n > 1 ? n : a, b, gate, undefined, up, lead)]; if (give) Q.push(quiz(A + '再选给谁。', r.to, who, 1, 1, undefined, undefined, up));
    const [L, B] = await go(...Q); let l = L.l, want = L.n; if (over) { l = list.length === 1 ? l : sort(l.map(([c, v]) => [c, 1 - v])); want = r.min ?? 1; } const show = l; if (pick && r.hand > 1) l = l.flatMap(x => x[0] === 'hand' ? Array(Math.min(n, r.hand)).fill(x) : [x]);
    const wr = x => ppl ? {targets: x.map(t => t.i + 1)} : {cards: x.map(c => c === 'hand' ? c : 'c' + c.id)}, to = give ? B.l.map(x => x[0]) : [null], all = function* () { for (const x of sets(l, a, b, want)) if (!give) yield x; else if (!x.length) yield [[], null]; else for (const t of to) yield [x, t]; };
    const x = first(all(), x => give ? {...wr(x[0]), targets: x[1] ? [x[1].i + 1] : []} : wr(x)); if (!x) throw lost(); const got = give ? x[1][0] : x[1], gated = L.yes !== undefined;
    return done(x[0], [...show.map(([o, v]) => [tell(o), v, got.includes(o)]), ...(gated ? [['都不选', 1 - L.yes, !got.length]] : []), ...(give && B.l.length > 1 && got.length ? B.l.map(([o, v]) => ['给' + seat(o), v, o === x[1][1]]) : [])], gated ? got.length ? L.yes : 1 - L.yes : over ? undefined : show.find(x => got.includes(x[0]))?.[1]);
  }
  /* 出牌：先逐件问值不值得现在做，再问先做哪件；都不值得就结束。要选牌、选人的，定下来再问。同名的牌只列一张，免得分散票数 */
  if (M.turn !== G.turnNo) { M.turn = G.turnNo; M.steps = 0; } if (++M.steps > 40) return {a: {end: true}, calls: 0};
  const acts = [], seen = new Set(), tips = hunch(G, p); rec.电脑会选 = sort(tips.slice().map(([s, a]) => [a, s])).slice(0, 4).map(([a, s]) => `${tryit(() => spell(G, p, r, a), '')}（${Math.round(s)}）`);
  for (const c of G.cheap(p, p.hand)) if (G.usable(p, c)) { const k = G.kind(p, c), sp = G.spec(p, c, k), bad = KIND.bad.has(k), ok = sp.auto || !bad || !sp.list.length || sp.list.some(q => G.att(p, q) > -.8) || tips.some(([, a]) => a.card === c), same = `${k}${c.nat || ''}${k === c.k ? '' : c.k}${c.gift ? '赠' : ''}`; if (!ok || seen.has(same) || !sp.auto && !sp.list.length && sp.min) continue; seen.add(same);
    const t = `用${nm(c)}${k !== c.k ? `当【${KINDS[k].n}】` : ''}`; acts.push({t, d: `${t}。${KINDS[k].n}的效果：${KINDS[k].d}${scope(G, p, k, sp)}`, c, sp, k, tip: tips.find(([, a]) => a.card && (a.card === c || G.kind(p, a.card) === k && a.card.nat === c.nat))}); }
  for (const s of G.actives(p)) if (G.skillOk(p, s)) acts.push({t: `发动「${s.n}」`, d: `发动技能「${s.n}」。效果：${flat(s.d)}`, s, tip: tips.find(([, a]) => a.skill === s.id)});
  if (!acts.length) return {a: {end: true}, calls: 0};
  /* 电脑觉得该做的加分，划算的（摸牌、装备、救急，80 分以上）多加；不建议的减分，只能打看不出身份的人时，掌灯人一方再多减，免得误伤 */
  const lean1 = x => x.tip ? x.tip[0] >= 80 ? 2.2 : 1.3 : x.c && KIND.bad.has(x.k) && !x.sp.auto && /keeper|guard/.test(p.role) && !x.sp.list.some(q => G.att(p, q) >= .8) ? -2.2 : -.9;
  /* 选目标：有害的给敌人，有利的给同伴 */
  const mark = x => q => (x.tip && x.tip[1].targets?.includes(q) ? 1.2 : 0) + (!x.c ? 0 : (KIND.bad.has(x.k) ? 1 : KIND.good.has(x.k) ? -1 : 0) * (G.att(p, q) >= .8 ? 1 : G.att(p, q) <= -.8 && !x.tip?.[1].targets?.includes(q) ? -3 : 0));
  const D = `${me}现在是你的出牌阶段。`, P = pickOne(D + '现在先做哪件事对你最有利？', acts, x => x.d, x => x.tip ? x.tip[0] / 40 : 0), [{l, v}] = await go({qs: [...acts.map(x => ({ask: `${D}可以做的一件事：${x.d} 现在做这件事对你有利吗？`})), ...P.qs], read: g => ({v: new Map(acts.map((x, i) => [x, tilt(g[i], lean1(x))])), l: P.read(g.slice(acts.length))})});
  const good = l.filter(([x]) => v.get(x) >= .5), top = () => Math.max(...v.values()), rows = x => [...sort(l.map(([o]) => [o.t, v.get(o), o === x, l.length > 1 ? '先做 ' + pct(l.find(y => y[0] === o)[1]) : ''])), ['结束出牌', 1 - top(), !x]]; let tries = 0;
  for (const [x] of good) {
    if (++tries > 3) break; let all;
    if (x.c) { const o = ts => ({card: 'c' + x.c.id, targets: ts.map(t => t.i + 1)}); if (x.sp.auto) all = [o([])]; else { const aim = KIND.good.has(x.k) ? '这个效果对目标有利，给同伴或自己。' : KIND.bad.has(x.k) ? '这个效果对目标不利，要对敌人用。' : '', [t] = await go(quiz(`${D}你要${x.t}。效果：${KINDS[x.k].d}${aim}`, x.sp.list, who, x.sp.min, x.sp.max, '选一个目标，比不选目标对你更有利吗？', '该选其当目标吗？', mark(x), x.tip ? x.tip[1].targets?.length ? 1 : -1 : 0)); all = [...sets(t.l, x.sp.min, x.sp.max, t.n)].map(o); } }
    else { const {cards: c, targets: t} = x.s.act, S = `${D}你要${x.t}。技能说明：${flat(x.s.d)} `, hand = c ? p.hand.filter(y => tryit(() => c.f(G, p, y), false)) : [], ppl = t ? G.alive().filter(y => tryit(() => t.f(G, p, y, []), false)) : [], ppl2 = ppl.length || !t ? ppl : G.alive(), size = (o, d) => o ? [tryit(() => num1(o.min, []), d), typeof o.max === 'function' ? 99 : num1(o.max, [])] : [0, 0];
      const [C, W] = await go(quiz(S + '先选用哪张牌。', hand, card1, ...size(c, 1), '用一张牌，比不用对你更有利吗？', '该用这张牌吗？', y => x.tip?.[1].cards?.includes(y) ? 1.2 : -(G.val(p, y) - 4) * .2), quiz(S + '再选对谁用。', ppl2, who, ...size(t, 1), '选一个人，比不选对你更有利吗？', '该选其当目标吗？', mark(x)));
      /* 问到选谁时，个个都不该选：这一步作罢，别硬挑一个（「万剑归一」打过自己的掌灯人） */
      if (t && W.each && size(t, 1)[0] >= 1 && !(W.l[0]?.[1] >= .35)) { v.set(x, W.l[0]?.[1] ?? 0); continue; }
      all = (function* () { let n = 0; for (const a of c ? sets(C.l, tryit(() => num1(c.min, []), 0), typeof c.max === 'function' ? 99 : num1(c.max, []), C.n) : [[]]) { const f = z => tryit(() => num1(t[z], a), 1); for (const b of t ? sets(W.l, f('min'), f('max'), W.n) : [[]]) { yield {skill: x.s.id, cards: a.map(c => 'c' + c.id), targets: b.map(t => t.i + 1)}; if (++n > 3000) return; } } })(); }
    const got = first(all, o => o); if (got) return done(got[0], rows(x), v.get(x));
  }
  return done({end: true}, rows(null), 1 - top());
}
/* ---------- 导出 ---------- */
/* 每一局里大模型的每步决定：看到的局面、问了什么、怎么答的、有没有由电脑代打。只放在内存里，玩家点导出才写成文件；key 不进来 */
const book = new WeakMap(), kept = G => book.get(G)?.length || 0;
/* 大模型没答成，由电脑（或玩家自己）选了 a */
const missed = (G, p, r, a) => { const l = book.get(G), x = l?.[l.length - 1]; if (x && !x.选了) { x.代打 = true; x.选了 = tryit(() => spell(G, p, r, a), '') || '不选'; } };
function dump(G, seats, ver) {
  const s = JSON.stringify({说明: '《潮灯夜》对局数据。里面有所有人的身份和手牌，没有 Key。', 版本: ver, 时间: new Date().toISOString(), 结果: G.over ? G.over.why : `没打完，第 ${G.round} 轮`, 座位: G.ps.map((q, i) => ({座位: i + 1, 名字: q.n, 身份: ROLES[q.role].n, 谁在打: seats[i], 体力: `${q.hp}/${q.max}`, 出局: !q.alive})),
    模型: cfg.list.filter(m => seats.includes(title(m))).map(m => { const e = endpoint(m.url, m.model), u = e && new URL(e.url); return {名字: m.model.trim(), 接口: u ? u.origin + u.pathname : '', 决策模型: !!e?.judge, 思考: level(m)}; }), 技能说明: Object.fromEntries(G.ps.map(q => [seat(q), Object.fromEntries(q.sk.map(s => [s.n, flat(s.d)]))])), 经过: G.logs.filter(l => l.cls !== 'why').map(l => `${l.round}-${l.turn} ${l.s}`), 决定: book.get(G) || []});
  return cfg.list.reduce((s, m) => m.key.trim() ? s.split(m.key.trim()).join('***') : s, s);
}
/* 让模型 m 做一次完整的决定。答案不合规则会指出来再问一次；还不行就抛错，由调用的人换电脑来选。返回 {a, why, pick, calls} */
async function decide(m, G, p, r, sig) {
  const t0 = Date.now(), rec = {轮: G.round, 回合: G.turnNo, 座位: p.i + 1, 身份: ROLES[p.role].n, 模型: title(m), 阶段: G.ph || '', 询问: r.t === 'play' ? '出牌' : flat(r.title || '')}, save = x => { const l = book.get(G) || []; if (!l.length) book.set(G, l); if (l.length < 4000) l.push(Object.assign(rec, {毫秒: Date.now() - t0}, x)); };
  try { let x; try { x = await settle(m, G, p, r, sig, rec); } catch (e) { if (e.k !== 'judge') throw e; x = await settle(m, G, p, r, sig, rec); } if (x.calls || x.plan) save({选了: x.pick, ...(rec.局面 ? {} : {局面: JSON.stringify({局面: state(G, p)})}), 理由: x.why, ...(x.plan ? {沿用: true} : {})}); return x; }
  catch (e) { if (e.k !== 'stop') save({出错: clean(e.message)}); throw e; }
}
async function settle(m, G, p, r, sig, rec = {}) {
  if (endpoint(m.url, m.model)?.judge) return judge(m, G, p, r, sig, rec);
  const {q, must} = question(G, p, r); if (q === undefined) { if (r.t === 'play') mem(G, p).plan = null; return {a: must, calls: 0}; } const old = follow(G, p, r); if (old) return old;
  const msgs = [{role: 'system', content: brief(G)}, {role: 'user', content: JSON.stringify({局面: state(G, p), 问题: q})}], at = scene(G, p); let bad = ''; rec.局面 = msgs[1].content; rec.回答 = [];
  for (let i = 1; i < 3; i++) {
    const s = await call(m, msgs, sig); rec.回答.push(s.slice(-3000)); const o = dig(s), x = read(G, p, r, o); if (!x.no) { const w = clean(o.reason).slice(0, 80), pick = spell(G, p, r, x.a), me = mem(G, p); me.said = [...me.said, `${pick}${w ? '：' + w : ''}`].slice(-4); if (r.t === 'play') me.plan = Array.isArray(o.do) && !x.a.end ? {...at, rest: o.do.slice(1, 6), why: w, by: title(m)} : null; return {a: x.a, why: w, pick, calls: i, by: title(m)}; }
    bad = x.no; msgs.push({role: 'assistant', content: s.slice(-1500)}, {role: 'user', content: `这个回答不行：${bad}。重新选，只回答 JSON 对象。`});
  }
  throw new Fail('rule', `连着两次答得不合规则：${bad}。`);
}
/* 试一下接口通不通，顺便找出能关掉思考的写法。返回一句话 */
async function test(m, sig) {
  if (endpoint(m.url, m.model)?.judge) { const {got: [g], ms} = await weigh(m, {体力: {'1 号': 2, '2 号': 4, '3 号': 1}}, [{ask: '谁的体力最少？', opts: [['a1', '1 号'], ['a2', '2 号'], ['a3', '3 号']]}], sig); return `通了，${(ms / 1000).toFixed(1)} 秒，是决策模型。` + (g.a3 >= g.a1 && g.a3 >= g.a2 ? '' : '但一道容易的题答错了，打牌可能不太准。'); }
  let x; try { for (let i = 0; i < 7; i++) { const n = way(m).i; x = await send(m, [{role: 'system', content: '只回答一个 JSON 对象，不要写别的。'}, {role: 'user', content: '1 号体力 2，2 号体力 4，3 号体力 1。谁的体力最少？回答 {"targets":[座位号]} 这样的 JSON。'}], sig); if (way(m).i === n) break; } } catch (e) { if (e.k !== 'judge') throw e; return test(m, sig); }
  const s = `通了，${(x.ms / 1000).toFixed(1)} 秒`; if (!dig(x.out)) return s + '。但模型没按要求的格式回答，打牌时可能常要电脑代打。'; if (level(m) !== 'off') return s + '，可以用。';
  return x.think || x.low ? s + '。这个模型关不掉思考，已调到能调的最低。' : s + '，没有思考。';
}
/* 记进对局记录的“电脑思路”，和电脑自己的决策依据放在一起 */
const note = (G, p, r, x) => { if (G.notes && (x.calls || x.plan)) G.logs.push({s: x.why, cls: 'why', round: G.round, turn: G.turnNo, ph: G.ph || '', step: G.step, d: {p: p.i, role: p.role, hp: p.hp, pick: x.pick, mode: 'llm', by: x.by, rows: x.rows || [], ...(x.judge ? {judge: 1} : {}), hand: p.hand.map(c => G.cn(c)), ...(r.t === 'play' ? {} : {ask: r.title}), ...(r.tag === 'clear' && Array.isArray(x.a) && !x.a.length ? {no: 1} : {})}}); };
CD.LLM = {cfg, judge, weigh, facts, kept, missed, dump, THINK, level, ways, way, send, brief, state, endpoint, ready, call, test, decide, title, note, question, read, table, RULES, Fail, dig, clean};
if (typeof module !== 'undefined') module.exports = CD;
})(typeof window !== 'undefined' ? window : globalThis);
