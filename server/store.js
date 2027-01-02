/* 联机数据的存储：一个 SQLite 文件，四张表：users 账号（含累计表）、tokens 登录凭证、games 战绩明细、ledger 钱包流水。
   战绩、金币、成就怎么算全在 js/career.js，这里只管存取。用 Node 自带的 node:sqlite，不用装别的 */
const fs = require('fs'), path = require('path'), {randomBytes, randomInt, createHash, scrypt, timingSafeEqual} = require('crypto');
const warn = process.emitWarning; process.emitWarning = (w, ...a) => /SQLite/.test(String(w)) ? undefined : warn.call(process, w, ...a); const {DatabaseSync, backup} = require('node:sqlite'); process.emitWarning = warn; // 它每次都会提示“实验功能”，不往运行记录里写
const {CD} = require('./room.js'), C = CD.CAREER, DAY = 864e5, STAY = 30 * DAY, KEEP = 14, LAST = 10; // STAY：登录多久不用就失效；KEEP：留几份每日备份
const sha = s => createHash('sha256').update(s).digest('hex'), fail = (why, code = 400) => Object.assign(new Error(why), {code, show: true});

/* ---------- 密码：只存加盐后的散列。同时最多算两个，免得有人狂发请求把内存占满 ---------- */
const COST = {N: 2 ** 15, r: 8, p: 3, maxmem: 2 ** 26}; let busy = 0; const line = [];
const crack = async (pw, salt) => { if (busy >= 2) { if (line.length >= 20) throw fail('现在人太多，过一会儿再试', 503); await new Promise(r => line.push(r)); } else busy++; try { return await new Promise((ok, no) => scrypt(pw, salt, 32, COST, (e, b) => e ? no(e) : ok(b))); } finally { if (line.length) line.shift()(); else busy--; } };
const lock = async pw => { const s = randomBytes(16); return `s1$${s.toString('hex')}$${(await crack(pw, s)).toString('hex')}`; }, NONE = `s1$${'00'.repeat(16)}$${'00'.repeat(32)}`;
const same = async (pw, x) => { const [, s, h] = x.split('$'); return timingSafeEqual(await crack(pw, Buffer.from(s, 'hex')), Buffer.from(h, 'hex')); };
const WEAK = new Set('password password1 password12 password123 passw0rd p@ssw0rd qwertyuiop qwerty123 qwertyui 1qaz2wsx 1q2w3e4r 1q2w3e4r5t zaq12wsx asdfghjk asdfghjkl zxcvbnm1 iloveyou iloveyou1 woaini520 woaini1314 woaini123 5201314a a5201314 a1234567 a12345678 a123456789 aa123456 aa12345678 abc12345 abc123456 abcd1234 abcdefgh abcdefg1 admin123 administrator letmein1 welcome1 sunshine princess football baseball superman dragon12 monkey12 11223344 12344321 88888888 66668888 12341234 123123123 147258369 159357258 789456123 741852963 987654321 1234567890 0987654321 chaodengye chaodengye1 chaodengye123'.split(' '));
const line1 = s => { const d = [...s].slice(1).map((c, i) => c.codePointAt(0) - s.codePointAt(i)); return d.every(x => x === d[0]) && Math.abs(d[0]) <= 1; }; // 全一样，或者一路顺着、倒着数
const checkAcc = s => { s = String(s ?? '').trim(); if (!/^[A-Za-z0-9_]{4,20}$/.test(s)) throw fail('账号名用 4 到 20 位字母、数字或下划线'); return s; };
const checkPw = (pw, acc) => { if (typeof pw !== 'string' || [...pw].length < 8) throw fail('密码至少 8 位'); if (pw.length > 128) throw fail('密码最多 128 位'); const l = pw.toLowerCase(); if (l === acc.toLowerCase()) throw fail('密码不能和账号名一样'); if (WEAK.has(l) || line1(l)) throw fail('这个密码太常见，很容易被猜到，换一个'); };
/* 找回码：16 位，不用容易看错的字。只存散列 */
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', newCode = () => Array.from({length: 16}, () => ABC[randomInt(ABC.length)]).join('').replace(/.{4}(?=.)/g, '$&-'), flat = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

class Store {
  constructor(dir, {now = Date.now} = {}) {
    this.now = now; this.dir = dir; fs.mkdirSync(path.join(dir, 'backup'), {recursive: true, mode: 0o700}); const f = path.join(dir, 'chaodengye.db'), db = this.db = new DatabaseSync(f); fs.chmodSync(f, 0o600);
    db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, seen INTEGER NOT NULL, account TEXT UNIQUE COLLATE NOCASE, pass TEXT, code TEXT, nick TEXT NOT NULL DEFAULT '', face TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', coins INTEGER NOT NULL DEFAULT 0, played INTEGER NOT NULL DEFAULT 0, totals TEXT NOT NULL, achv TEXT NOT NULL DEFAULT '{}');
      CREATE TABLE IF NOT EXISTS tokens (hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, seen INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS games (id TEXT NOT NULL, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, rec TEXT NOT NULL, PRIMARY KEY (id, user)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS ledger (no INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, n INTEGER NOT NULL, why TEXT NOT NULL, game TEXT);
      CREATE INDEX IF NOT EXISTS tokens_user ON tokens(user); CREATE INDEX IF NOT EXISTS games_user ON games(user, at); CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user);
      INSERT INTO sqlite_sequence (name, seq) SELECT 'users', 1000 WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'users');`); // 编号从 1001 起
    const Q = {}; this.q = (s, ...a) => (Q[s] ||= db.prepare(s)).get(...a); this.run = (s, ...a) => (Q[s] ||= db.prepare(s)).run(...a); this.each = (s, ...a) => (Q[s] ||= db.prepare(s)).all(...a);
  }
  tx(f) { this.db.exec('BEGIN IMMEDIATE'); try { const r = f(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } }
  close() { this.db.close(); }

  /* ---------- 是谁 ---------- */
  user(id) { return Number.isSafeInteger(id) ? this.q('SELECT * FROM users WHERE id = ?', id) : undefined; }
  issue(id) { const t = randomBytes(32).toString('base64url'), n = this.now(); this.run('INSERT INTO tokens VALUES (?, ?, ?, ?)', sha(t), id, n, n); return t; }
  guest() { return this.tx(() => { const n = this.now(), id = Number(this.run('INSERT INTO users (at, seen, totals) VALUES (?, ?, ?)', n, n, JSON.stringify(C.fresh().totals)).lastInsertRowid); return {token: this.issue(id), no: id}; }); }
  /* 凭证对应的账号。登录的 30 天不用就失效；游客没有别的办法回来，不失效 */
  who(token) {
    if (typeof token !== 'string' || token.length !== 43) return null; const h = sha(token), t = this.q('SELECT * FROM tokens WHERE hash = ?', h), n = this.now(); if (!t) return null; const u = this.user(t.user);
    if (u.account && n - t.seen > STAY) { this.run('DELETE FROM tokens WHERE hash = ?', h); return null; } if (n - t.seen > 36e5) { this.run('UPDATE tokens SET seen = ? WHERE hash = ?', n, h); this.run('UPDATE users SET seen = ? WHERE id = ?', n, u.id); } return u;
  }

  /* ---------- 生涯数据，形状和单人版一样 ---------- */
  data(u, games = []) { return {games, totals: JSON.parse(u.totals), wallet: {coins: u.coins, log: []}, achv: JSON.parse(u.achv), title: u.title, me: {nick: u.nick, face: u.face}}; }
  /* 谁都能看的主页：五块全公开，不含账号名 */
  open(u) { return {no: u.id, guest: !u.account, data: this.data(u, this.each('SELECT rec FROM games WHERE user = ? ORDER BY at DESC, id DESC LIMIT ?', u.id, LAST).map(g => JSON.parse(g.rec)).reverse())}; }
  mine(u) { return {...this.open(u), account: u.account || ''}; }
  met(a, b) { return a === b ? 0 : this.q('SELECT count(*) n FROM games a JOIN games b ON a.id = b.id WHERE a.user = ? AND b.user = ?', a, b).n; }
  /* 自己打过的一局里，同桌还有谁 */
  mates(u, game) { if (!this.q('SELECT 1 x FROM games WHERE id = ? AND user = ?', game, u.id)) return []; return this.each('SELECT u.id no, u.nick, u.title, u.face, g.rec FROM games g JOIN users u ON u.id = g.user WHERE g.id = ? AND u.id <> ?', game, u.id).map(({rec, ...x}) => { const r = JSON.parse(rec); return {...x, hero: r.hero, role: r.role, win: r.win}; }); }
  me(u, {nick, face}) { nick = C.nick(nick); face = String(face || ''); if (face && !(CD.HEROES[face] && JSON.parse(u.totals).heroes[face]?.g)) throw fail('这个角色还没用过，不能当头像'); this.run('UPDATE users SET nick = ?, face = ? WHERE id = ?', nick, face, u.id); }
  wear(u, t) { const D = this.data(u); if (!C.wear(D, String(t || ''))) throw fail('这个称号还没得到'); this.run('UPDATE users SET title = ? WHERE id = ?', D.title, u.id); }

  /* 一局打完，每名真人一条：记战绩、算金币、判成就，一起成或一起不成。l：[{uid, rec}]，返回 uid 对应的收获 */
  settle(l) {
    return this.tx(() => new Map(l.map(({uid, rec}) => { const u = this.user(uid); if (!u) return [uid, null]; const D = this.data(u), got = C.add(D, rec);
      this.run('INSERT INTO games VALUES (?, ?, ?, ?)', rec.id, uid, rec.at, JSON.stringify(rec)); for (const e of D.wallet.log) this.run('INSERT INTO ledger (user, at, n, why, game) VALUES (?, ?, ?, ?, ?)', uid, e.at, e.n, e.why, e.id ?? null);
      this.run('UPDATE users SET totals = ?, achv = ?, coins = ?, played = ? WHERE id = ?', JSON.stringify(D.totals), JSON.stringify(D.achv), D.wallet.coins, D.totals.n, uid); return [uid, got]; })));
  }

  /* ---------- 注册、登录、改密码、找回 ---------- */
  fresh(id) { this.run('DELETE FROM tokens WHERE user = ?', id); return this.issue(id); } // 旧凭证全部作废，发一个新的
  /* 游客转正：编号和数据原样保留 */
  async register(u, acc, pw) {
    if (u.account) throw fail('已经注册过了'); acc = checkAcc(acc); checkPw(pw, acc); const taken = () => this.q('SELECT 1 x FROM users WHERE account = ?', acc); if (taken()) throw fail('这个账号名有人用了'); const pass = await lock(pw), code = newCode();
    return this.tx(() => { if (taken()) throw fail('这个账号名有人用了'); if (!this.run('UPDATE users SET account = ?, pass = ?, code = ? WHERE id = ? AND account IS NULL', acc, pass, sha(flat(code)), u.id).changes) throw fail('已经注册过了'); return {token: this.fresh(u.id), code}; });
  }
  async login(acc, pw) { const u = this.q('SELECT * FROM users WHERE account = ?', String(acc ?? '').trim()), ok = await same(String(pw ?? '').slice(0, 128), u?.pass || NONE); if (!u || !ok) throw fail('账号名或密码不对', 401); this.run('UPDATE users SET seen = ? WHERE id = ?', this.now(), u.id); return {token: this.issue(u.id)}; }
  logout(token) { this.run('DELETE FROM tokens WHERE hash = ?', sha(String(token))); }
  async password(u, old, pw) { if (!u.account) throw fail('还没注册'); checkPw(pw, u.account); if (!await same(String(old ?? '').slice(0, 128), u.pass)) throw fail('原来的密码不对', 401); const pass = await lock(pw); return this.tx(() => { this.run('UPDATE users SET pass = ? WHERE id = ?', pass, u.id); return {token: this.fresh(u.id)}; }); }
  /* 凭找回码重设。用过就换一串新的 */
  async recover(acc, code, pw) {
    const u = this.q('SELECT * FROM users WHERE account = ?', String(acc ?? '').trim()), h = sha(flat(code)), no = () => fail('账号名或找回码不对', 401); if (!u || !timingSafeEqual(Buffer.from(h), Buffer.from(u.code))) throw no(); checkPw(pw, u.account); const pass = await lock(pw), next = newCode();
    return this.tx(() => { if (!this.run('UPDATE users SET pass = ?, code = ? WHERE id = ? AND code = ?', pass, sha(flat(next)), u.id, h).changes) throw no(); return {token: this.fresh(u.id), code: next}; });
  }

  /* ---------- 每天一份备份，留 14 份。顺带清掉过期的凭证，和一局没打、30 天没来的游客号 ---------- */
  async daily() {
    const n = this.now(), at = path.join(this.dir, 'backup'), f = path.join(at, new Date(n + 288e5).toISOString().slice(0, 10) + '.db'); if (fs.existsSync(f)) return false; await backup(this.db, f + '.part'); fs.chmodSync(f + '.part', 0o600); fs.renameSync(f + '.part', f);
    for (const x of fs.readdirSync(at).filter(x => /^\d{4}-\d\d-\d\d\.db$/.test(x)).sort().slice(0, -KEEP)) fs.unlinkSync(path.join(at, x));
    this.run('DELETE FROM users WHERE account IS NULL AND played = 0 AND seen < ?', n - STAY); this.run('DELETE FROM tokens WHERE seen < ? AND user IN (SELECT id FROM users WHERE account IS NOT NULL)', n - STAY); return true;
  }
}
module.exports = {Store, fail};
