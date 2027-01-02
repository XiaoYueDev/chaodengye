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
  n = 0; globalThis.fetch = async (u, o) => { if (o.mode === 'no-cors') return res(200, ''); if (++n < 2) throw TypeError('Failed to fetch'); return say('好'); }; ok('用通过的接口断了一下会再连', await L.call(C, M) === '好' && n === 2, n);
  e = await err(async (u, o) => { if (o.mode === 'no-cors') return res(200, ''); throw TypeError('Failed to fetch'); }); ok('用通过的接口连不上，不当成跨域，也不停掉', e.k === 'net' && !e.stop, e.message); n = 0; e = await err(async () => { n++; return res(429, {error: {message: 'insufficient_quota'}}); }); ok('额度用完不白等', e.k === 'http' && n === 1, n);
  let sent; globalThis.fetch = async (u, o) => { sent = o; return res(200, {content: [{type: 'text', text: 'hi'}]}); }; C.url = 'https://api.anthropic.com'; ok('messages 格式', await L.call(C, M) === 'hi' && sent.headers['x-api-key'] === KEY && !sent.headers.authorization && JSON.parse(sent.body).system[0].text === 's'); C.url = 'https://a.com/v1';
  ok('从一大段话里找出答案', L.dig('<think>{"card":"c1"}</think>我选\n```json\n{"card":"c12","targets":[3]}\n```')?.card === 'c12' && L.dig('没有') === null);

  /* 思考强度：各家写法不同，不收就换，照旧思考也换，试出来的记住 */
  const bodies = [], serve = f => { bodies.length = 0; globalThis.fetch = async (u, o) => { const b = JSON.parse(o.body); bodies.push(b); return f(b); }; }, fine = (x = {}) => res(200, {choices: [{message: {content: '{"targets":[3]}', ...x}}]}), mk = (model, think, url = 'https://gw.test/v1') => ({id: 9, url, key: KEY, model, think}); L.cfg.list.push(mk('x'));
  serve(() => fine()); let m = mk('deepseek-chat'); ok('默认不思考', /没有思考/.test(await L.test(m)) && bodies[0].thinking.type === 'disabled' && bodies[0].response_format.type === 'json_object' && bodies.length === 1, bodies);
  m = mk('qwen3-max'); await L.test(m); ok('通义用 enable_thinking', bodies.at(-1).enable_thinking === false); m = mk('a/b', 'off', 'https://openrouter.ai/api/v1'); await L.test(m); ok('OpenRouter 用 reasoning', bodies.at(-1).reasoning.effort === 'none');
  serve(b => b.thinking || b.enable_thinking === false ? res(400, {error: {message: 'unknown field'}}) : fine()); m = mk('some-model'); let t = await L.test(m); ok('接口不收就换一种', /没有思考/.test(t) && bodies.at(-1).reasoning_effort === 'none', [t, bodies.at(-1)]); let n1 = bodies.length; await L.call(m, M); ok('试出来的写法记住', bodies.length === n1 + 1 && bodies.at(-1).reasoning_effort === 'none');
  serve(b => fine(b.chat_template_kwargs ? {} : {reasoning_content: '想'})); m = mk('some-model'); t = await L.test(m); ok('没关掉就再换', /没有思考/.test(t) && !!bodies.at(-1).chat_template_kwargs, [t, bodies.at(-1)]);
  serve(() => fine({reasoning_content: '想'})); m = mk('always'); t = await L.test(m); ok('关不掉就调到最低并说明', /关不掉思考/.test(t) && bodies.at(-1).reasoning_effort === 'low', [t, bodies.at(-1)]);
  serve(b => b.response_format ? res(400, {error: {message: "'response_format.type' must be 'json_schema' or 'text'"}}) : fine()); m = mk('local'); ok('不收 JSON 模式就去掉它', /没有思考/.test(await L.test(m)) && bodies.at(-1).thinking && bodies.length === 2, bodies.length);
  serve(() => res(400, {error: {message: 'model not found'}})); m = mk('typo'); let e2 = await L.test(m).catch(e => e); ok('真的填错了，说得出原因', /model not found/.test(e2.message) && Object.keys(bodies.at(-1)).join() === 'model,messages,stream', e2.message);
  serve(() => fine()); await L.call(mk('k', 'high'), M); ok('调高', bodies[0].reasoning_effort === 'high'); await L.call(mk('k', 'auto'), M); ok('默认档不带', !bodies[1].reasoning_effort && !bodies[1].thinking);
  serve(b => b.thinking?.type === 'disabled' ? res(400, {error: {message: 'thinking'}}) : res(200, {content: [{type: 'text', text: '{"targets":[3]}'}]})); m = mk('claude-opus-5-6', 'off', 'https://api.anthropic.com'); await L.test(m); ok('messages 格式也能换', bodies[1].output_config.effort === 'low'); L.cfg.list.length = 1;

  /* 一次定好整个出牌阶段：能出的牌一口气写完，数一数省了几次请求 */
  { let ask = 0, step = 0; const err = new Set(); for (let g = 0; g < 4; g++) { const d = CD.draft(CD.SETUPS[8].slice(), Math.random); d.auto(); const G = new CD.Game({roles: d.roles, heroes: d.heroes, seed: g, human: -1, why: true, io: {drives: () => true}});
    G.io.pilot = (p, r) => r.t !== 'play' || G.round > 6 ? r.ai() : (async () => { globalThis.fetch = async (u, o) => { ask++; const q = JSON.parse(JSON.parse(o.body).messages[1].content).问题; return say(JSON.stringify({reason: '试', do: (q.能用的牌 || []).filter(c => !c.选几人 || /^1/.test(c.选几人)).slice(0, 6).map(c => ({card: /c\d+/.exec(c.card)[0], targets: c.选几人 ? [c.可选[0]] : []}))})); }; try { const v = await L.decide(C, G, p, r); if (v.calls || v.plan) step++; return v.a; } catch (e) { err.add(e.message); return {end: true}; } })(); await G.run(); }
    ok('出牌阶段一次定好几步', ask < step * .75 && [...err].every(s => /唯一目标/.test(s)), [ask, step, ...err]); console.log(`出牌阶段 ${step} 步，只问了 ${ask} 次`); }

  /* 整局：每个座位都交给“模型”，它其实照电脑的选择来写 JSON，写出来的每个答案都应该被认可 */
  const wire = (r, a) => { const c = l => l.map(c => c === 'hand' ? c : 'c' + c.id), t = l => l.map(p => p.i + 1);
    return r.t === 'yes' ? {yes: a} : r.t === 'option' ? {option: a === null || a === undefined ? 0 : r.opts.findIndex(o => o[0] === a) + 1} : r.t === 'targets' ? {targets: t(a || [])} : r.t === 'pick' ? {cards: c([].concat(a))} : r.t === 'give' ? a ? {cards: c(a.cards), targets: t(a.targets)} : {cards: [], targets: []} : r.t === 'cards' ? {cards: c(a || [])} : !a || a.end ? {do: []} : {do: [{...(a.skill ? {skill: a.skill, cards: c(a.cards || [])} : {card: 'c' + a.card.id}), targets: t(a.targets || [])}]}; };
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
