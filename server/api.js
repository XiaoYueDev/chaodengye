/* 账号和主页的接口，都在 /api/ 下，收发 JSON。凭证放在 Authorization: Bearer 里。changed(账号) 在改了名字、称号后叫一声 */
const {fail} = require('./store.js');
const LOCK = 15 * 60000, TRIES = 5;
/* 一段时间里最多几次。记在内存里，重启就清零 */
class Meter { constructor(max, ms, now) { Object.assign(this, {max, ms, now, m: new Map()}); } hit(k) { const n = this.now(); if (this.m.size > 5000) for (const [x, e] of this.m) if (e.end < n) this.m.delete(x); let e = this.m.get(k); if (!e || e.end < n) this.m.set(k, e = {n: 0, end: n + this.ms}); return ++e.n <= this.max; } }
module.exports = function ({store, changed = () => {}, now = Date.now}) {
  const calls = new Meter(240, 60000, now), born = new Meter(30, 36e5, now), miss = new Map();
  /* 连续输错 5 次锁 15 分钟，按账号和按来源各算各的。先记一次再核对，同时发一堆也占不到便宜；对了就清掉 */
  const guard = async (keys, f) => {
    const n = now(); if (miss.size > 5000) for (const [k, e] of miss) if (e.end < n) miss.delete(k); const l = keys.map(k => { let e = miss.get(k); if (!e || e.end < n) miss.set(k, e = {n: 0, end: n + LOCK}); return e; });
    const full = l.find(e => e.n >= TRIES); if (full) throw fail(`输错太多次，${Math.ceil((full.end - n) / 60000)} 分钟后再试`, 429); for (const e of l) { e.n++; e.end = n + LOCK; }
    try { const r = await f(); for (const k of keys) miss.delete(k); return r; } catch (e) { if (e.code !== 401) for (const e of l) e.n--; throw e; }
  };
  const acc = d => 'a:' + String(d.account ?? '').trim().toLowerCase().slice(0, 20), need = u => { if (!u) throw fail('登录过期了，重新登录', 401); return u; };
  /* 每个接口：(账号, 收到的数据, {ip, token}) */
  const POST = {
    guest: (u, d, x) => { if (!born.hit(x.ip)) throw fail('新游客号发得太快，过一会儿再试', 429); return store.guest(); },
    me: (u, d) => { store.me(need(u), d); const v = store.user(u.id); changed(v, true); return store.mine(v); }, wear: (u, d) => { store.wear(need(u), d.title); const v = store.user(u.id); changed(v); return store.mine(v); },
    register: (u, d, x) => { need(u); return store.register(u, d.account, d.password); }, login: (u, d, x) => guard([acc(d), 'i:' + x.ip], () => store.login(d.account, d.password)), logout: (u, d, x) => { store.logout(x.token); return {}; },
    password: (u, d, x) => { need(u); return guard(['a:' + String(u.account).toLowerCase(), 'i:' + x.ip], () => store.password(u, d.old, d.password)); }, recover: (u, d, x) => guard([acc(d), 'i:' + x.ip], () => store.recover(d.account, d.code, d.password))
  }, SAFE = new Set(['register', 'login', 'password', 'recover']);
  const GET = [[/^me$/, u => store.mine(need(u))], [/^profile\/(\d{1,12})$/, (u, [, n]) => { const v = store.user(+n); if (!v) throw fail('没有这个玩家', 404); return {...store.open(v), met: u ? store.met(u.id, v.id) : 0}; }], [/^game\/([\w-]{1,40})$/, (u, [, id]) => store.mates(need(u), id)]];
  const body = q => new Promise((ok, no) => { if (!/^application\/json\b/.test(q.headers['content-type'] || '')) { no(fail('要用 JSON')); return; } let n = 0; const l = []; q.on('data', b => { if ((n += b.length) > 4096) { no(fail('内容太长', 413)); q.destroy(); } else l.push(b); }); q.on('error', no); q.on('end', () => { try { const d = JSON.parse(Buffer.concat(l)); ok(d && typeof d === 'object' ? d : {}); } catch { no(fail('内容不对')); } }); });
  return async (q, s, p) => {
    const send = (code, o) => { if (s.headersSent || s.destroyed) return; s.writeHead(code, {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff'}); s.end(JSON.stringify(o)); };
    try {
      if (!store) throw fail('这台服务器没开账号功能', 503); const near = /^(::ffff:)?127\.|^::1$/.test(q.socket.remoteAddress || ''), fwd = near && q.headers['x-forwarded-for'], ip = fwd ? String(fwd).split(',').pop().trim() : q.socket.remoteAddress; if (!calls.hit(ip)) throw fail('点得太快了，歇一会儿再试', 429);
      const token = (q.headers.authorization || '').replace(/^Bearer /, ''), u = store.who(token);
      if (q.method === 'POST' && Object.hasOwn(POST, p)) { if (SAFE.has(p) && (fwd ? q.headers['x-forwarded-proto'] !== 'https' : !near)) throw fail('这里不是加密连接，不能输密码', 403); const d = await body(q); send(200, await POST[p](u, d, {ip, token})); return; }
      if (q.method === 'GET') for (const [re, f] of GET) { const m = p.match(re); if (m) { send(200, f(u, m)); return; } } throw fail('没有这个接口', 404);
    } catch (e) { if (!e.show) console.error('[接口]', p, e); send(e.show ? e.code : 500, {err: e.show ? e.message : '服务器出错了，过一会儿再试'}); }
  };
};
