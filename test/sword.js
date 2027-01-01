// 「至尊」的红线和飞剑：在各种屏幕上真的发动一次，途中有人闪开、有人出局、护盾和防具挡下，查次序、命中、收场，也查对局有没有因此变慢。需要 playwright。node test/sword.js [截图目录]
const {chromium} = require('playwright'), path = require('path'), fs = require('fs'), root = path.resolve(__dirname, '..'), dir = process.argv[2]; const TY = {html: 'text/html', css: 'text/css', js: 'text/javascript', webp: 'image/webp', woff2: 'font/woff2'};
const web = require('http').createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, {'content-type': TY[f.split('.').pop()] || 'text/plain'}); r.end(b); }); }).listen(0);
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '通过' : '失败', n, v ? '' : JSON.stringify(x)); };
(async () => {
  const br = await chromium.launch();
  const one = async ([w, h, Y, clock]) => {
    const mob = w < 821, pg = await br.newPage({viewport: {width: w, height: h}, hasTouch: mob, isMobile: mob}), errs = [], T = n => `[${w}，${Y ? '别人' : '自己'}发动] ${n}`; pg.on('pageerror', e => errs.push(e.message)); pg.setDefaultTimeout(20000);
    await pg.goto(`http://localhost:${web.address().port}/`); await pg.evaluate(() => { window.CD.Game.prototype.run = () => new Promise(() => {}); }); await pg.click('#btnPick'); await pg.click('#goo'); await pg.click('#heroInfo .go'); await pg.waitForSelector('#seats .seat'); await pg.evaluate(() => document.fonts.ready);
    /* 从隔一位的人开始逆时针：第 2 人先闪开再中，第 3 人出局，第 4 人有护盾，第 5 人的蓑衣挡下 */
    await pg.evaluate(Y => { const {CD, __G: G} = window, H = CD.HEROES, ids = ['axu', 'niudun', 'shenxian', 'leidatong', 'fangyuan', 'wenbo', 'luoqi', 'keyuan'], ev = G.io.ev; let id = 9000; const C = (k, s = 1) => ({k, s, h: 7, id: id++});
      window.__go = async (off, dir = 1) => { G.ps.forEach((p, i) => { p.h = H[i === Y ? 'yuezongyan' : ids[i]]; p.n = p.h.n; p.sk = i === Y ? p.h.skills.slice() : []; p.veil = null; p.max = p.hp = 4; p.shield = 0; p.alive = true; p.hand = [C('toss')]; p.eq = {}; p.t = {}; p.role = i === Y ? 'keeper' : i % 2 ? 'snuff' : 'guard'; }); G.over = null;
        const p = G.ps[Y], at = k => G.ps[(Y + dir * (2 + k) + 80) % 8]; p.v.law = 3; p.v.arms = [C('hit'), C('hit'), C('hit'), C('hit'), C('hit'), C('hit')]; at(1).hand = [C('dodge')]; at(2).hp = 1; at(3).shield = 1; at(4).eq.a = C('cape'); G.round = 3; G.cur = p; G.turnNo++; G.step += 50; G.phase('play');
        const log = window.__log = []; /* 电脑不走 io.ask，方向直接定死 */ G.choose = async (q, title, o, ai) => /哪个方向/.test(title) ? dir : ai(); G.io.ask = async (q, r) => r.ai ? /打出【暖汤】/.test(r.title) ? [] : r.ai() : r.none ?? null;
        G.io.ev = async e => { if (off && e.t === 'skill') window.CD.SWORD.stop(); await ev(off && e.t === 'skill' ? {...e, n: '无'} : e); const s = CD.SWORD.state; if (s && e.t === 'use' && !e.resp) log.push([s.ps.indexOf(s.t), s.ps.length]); };
        const t = performance.now(); await ev({t: 'cast', p, n: '至尊'}); await p.sk.find(s => s.id === 'supreme').act.run(G, p, [], [at(0)]); const s = CD.SWORD.state, r = {ms: performance.now() - t, log, done: s && [...s.done].map(x => s.ps.indexOf(x)), marks: s && s.marks.length, lag: s && s.n, left: p.v.arms.length}; window.__done = r; await G.io.ev({t: 'idle'}); return r; }; }, Y);
    if (clock) { const a = await pg.evaluate(() => window.__go()), b = await pg.evaluate(() => window.__go(true)); ok(T(`和不演时一样快（${a.ms | 0} 和 ${b.ms | 0} 毫秒）`), a.ms < b.ms * 1.08); await pg.close(); return; }
    const run = pg.evaluate(() => window.__go()); for (const t of [900, 1700, 2600, 2900]) { await pg.waitForTimeout(t); if (dir) await pg.screenshot({path: `${dir}/剑-${w}-${Y}-${t}.png`}); }
    ok(T('画布不挡点按'), await pg.evaluate(() => getComputedStyle(document.getElementById('sword')).pointerEvents === 'none')); const r = await run;
    ok(T('次序：中、闪、中、出局、护盾、蓑衣挡下'), JSON.stringify(r.log.map(x => x[0])) === '[0,1,1,2,3,4]' && r.left === 0 && r.done.join() === '0,1,2,3' && r.marks === 4, r); ok(T('演出没有落在对局后面'), r.lag <= 1, r);
    await pg.waitForFunction(() => !window.CD.SWORD.state && !document.getElementById('sword'), null, {timeout: 4000}).then(() => ok(T('演完收掉'), true), () => ok(T('演完收掉'), false));
    { const c = pg.evaluate(() => window.__go(false, -1)).catch(() => {}); await pg.waitForTimeout(1500); ok(T('顺时针也走对'), await pg.evaluate(Y => { const s = window.CD.SWORD.state; return s.ps[1].i === (Y - 3 + 8) % 8; }, Y)); await pg.evaluate(() => { document.getElementById('btnQuit').click(); document.getElementById('q1').click(); }); ok(T('离开对局就收掉'), !await pg.$('#sword')); void c; }
    ok(T('没有报错'), !errs.length, errs); await pg.close();
  };
  await Promise.all([[320, 568, 3], [390, 664, 0], [768, 1024, 3], [1440, 900, 0], [1440, 900, 3]].map(one)); await one([390, 664, 0, true]); // 计时的单独跑，不和别的抢。没有显卡的机器画得慢，留 8% 的余地；真多等了会差出几秒
  console.log(bad ? `有 ${bad} 项没过` : '全部通过'); await br.close(); process.exit(bad ? 1 : 0);
})();
