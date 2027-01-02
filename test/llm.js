// 大模型操纵座位（js/llm.js）：地址怎么补全、报错怎么说、问题和回答对不对得上、会不会看到不该看的。用假接口，不联网。node test/llm.js [局数]
require('../js/engine.js'); require('../js/heroes.js'); require('../js/think.js'); require('../js/why.js'); const CD = require('../js/llm.js'), L = CD.LLM, {copy, hide} = CD.trial;
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '通过' : '失败', n, v ? '' : x); }, KEY = 'sk-test-0123456789abcdef';
const res = (status, body, h = {}) => ({ok: status < 400, status, text: async () => typeof body === 'string' ? body : JSON.stringify(body), headers: {get: k => h[k] ?? null}}), say = s => res(200, {choices: [{message: {content: s}}]});
(async () => {
  for (const [a, b] of [['https://a.com', 'https://a.com/v1/chat/completions'], ['a.com/v1/', 'https://a.com/v1/chat/completions'], ['https://a.com/api/paas/v4', 'https://a.com/api/paas/v4/chat/completions'], ['https://a.com/v1/chat/completions', 'https://a.com/v1/chat/completions'], ['https://api.anthropic.com', 'https://api.anthropic.com/v1/messages'], ['localhost:11434/v1', 'http://localhost:11434/v1/chat/completions'], ['https://u:p@a.com', undefined], ['javascript:alert(1)', undefined], ['', undefined]]) ok(`地址 ${a || '（空）'}`, L.endpoint(a)?.url === b, L.endpoint(a)?.url);
  const C = {id: 1, url: 'https://a.com/v1', key: KEY, model: 'some/m'}; Object.assign(L.cfg, {list: [C], wait: 5}); const M = [{role: 'system', content: 's'}, {role: 'user', content: 'u'}], err = async f => { globalThis.fetch = f; try { await L.call(C, M); return {}; } catch (e) { return e; } };
  let e = await err(async () => res(401, {error: {message: `Incorrect API key provided: ${KEY}`}})); ok('401 说 key 不对，且不漏出 key', e.stop && /key 不对/.test(e.message) && !e.message.includes(KEY), e.message);
  e = await err(async (u, o) => { if (o.mode === 'no-cors') { if (o.headers) throw Error('探测带了请求头'); return res(200, ''); } throw TypeError('Failed to fetch'); }); ok('跨域被拒说得清楚', e.k === 'cors' && e.stop, e.message);
  e = await err(async () => { throw TypeError('Failed to fetch'); }); ok('连不上', e.k === 'net', e.message); e = await err(async () => res(200, '<html>')); ok('回的是网页', e.k === 'shape', e.message);
  L.cfg.wait = .05; e = await err((u, o) => new Promise((_, no) => o.signal.addEventListener('abort', () => no(Error('abort'))))); ok('超时', e.k === 'slow', e.message); L.cfg.wait = 20;
  let n = 0; globalThis.fetch = async () => ++n < 2 ? res(429, {}, {'retry-after': '0.01'}) : say('好'); ok('429 会等一下再试', await L.call(C, M) === '好' && n === 2, n);
  let sent; globalThis.fetch = async (u, o) => { sent = o; return res(200, {content: [{type: 'text', text: 'hi'}]}); }; C.url = 'https://api.anthropic.com'; ok('messages 格式', await L.call(C, M) === 'hi' && sent.headers['x-api-key'] === KEY && !sent.headers.authorization && JSON.parse(sent.body).system === 's'); C.url = 'https://a.com/v1';
  ok('从一大段话里找出答案', L.dig('<think>{"card":"c1"}</think>我选\n```json\n{"card":"c12","targets":[3]}\n```')?.card === 'c12' && L.dig('没有') === null);

  /* 整局：每个座位都交给“模型”，它其实照电脑的选择来写 JSON，写出来的每个答案都应该被认可 */
  const wire = (r, a) => { const c = l => l.map(c => c === 'hand' ? c : 'c' + c.id), t = l => l.map(p => p.i + 1);
    return r.t === 'yes' ? {yes: a} : r.t === 'option' ? {option: a === null || a === undefined ? 0 : r.opts.findIndex(o => o[0] === a) + 1} : r.t === 'targets' ? {targets: t(a || [])} : r.t === 'pick' ? {cards: c([].concat(a))} : r.t === 'give' ? a ? {cards: c(a.cards), targets: t(a.targets)} : {cards: [], targets: []} : r.t === 'cards' ? {cards: c(a || [])} : !a || a.end ? {end: true} : {...(a.skill ? {skill: a.skill, cards: c(a.cards || [])} : {card: 'c' + a.card.id}), targets: t(a.targets || [])}; };
  const N = +process.argv[2] || 20, types = {}, refuse = {}; let calls = 0, turns = 0, leak = 0, looks = 0, chars = 0, fail = 0, key = 0;
  for (let g = 0; g < N; g++) {
    const roles = CD.SETUPS[g % 4 ? 8 : 5].slice(); let x = g * 7919 + 13; const R = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; for (let i = roles.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [roles[i], roles[j]] = [roles[j], roles[i]]; } const d = CD.draft(roles, R); d.auto();
    const G = new CD.Game({roles, heroes: d.heroes, seed: g, human: -1, why: true, io: {drives: () => true}});
    G.io.pilot = (p, r) => (async () => {
      let a; globalThis.fetch = async (u, o) => { calls++; chars += o.body.length; if (o.body.includes(KEY)) key++; a = await r.ai(); return say('想了想。\n' + JSON.stringify({...wire(r, a), reason: '试 <b>一</b> 下'})); };
      /* 把看不到的牌和身份全部打乱，给这个座位看的文字应该一个字都不变 */
      if (calls % 7 === 0 && !(p.m.tideBy === p)) { const [A, ta] = copy(G, 1), [B, tb] = copy(G, 1); A.logs = B.logs = G.logs; hide(B, tb(p)); const s = L.table(A, ta(p)), t = L.table(B, tb(p)); looks++; if (s !== t) { leak++; if (leak < 3) { const a = s.split('\n'), b = t.split('\n'); console.log('不一样：', a.filter((l, i) => l !== b[i]).slice(0, 3), b.filter((l, i) => l !== a[i]).slice(0, 3)); } } }
      try { const v = await L.decide(C, G, p, r); types[r.t] = (types[r.t] || 0) + 1; L.note(G, p, r, v); return v.a; } catch (e) { const k = `${r.t} ${r.title || ''} ${e.message}`.replace(/c?\d+/g, '#'); refuse[k] = (refuse[k] || 0) + 1; if (e.k !== 'rule') console.log(e); return r.ai(); }
    })();
    try { await G.run(); turns += G.turnNo; if (JSON.stringify(G.logs).includes(KEY) || G.logs.some(l => l.d?.mode === 'llm' && /[<>]/.test(l.s))) key++; } catch (e) { fail++; console.log(e.stack.split('\n').slice(0, 4).join('|')); }
  }
  ok(`${N} 局全由“模型”打完，没有出错`, !fail); ok('合规的答案都认', !Object.keys(refuse).length, Object.entries(refuse).slice(0, 12)); ok(`看到的内容和别人的手牌、身份无关（查了 ${looks} 次）`, looks > 50 && !leak, leak); ok('key 不进请求正文和对局记录，理由里的标签去掉', !key);
  console.log('各种询问', types, '平均每局请求', (calls / N).toFixed(0), '每回合', (calls / turns).toFixed(1), '每次约', Math.round(chars / calls), '字符'); console.log(bad ? `有 ${bad} 项没过` : '全部通过'); process.exit(bad ? 1 : 0);
})();
