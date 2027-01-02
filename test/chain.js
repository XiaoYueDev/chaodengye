// 结算链：还没轮到目标就发动的技能（踩中“弹”）单独写一行，掉的体力不能丢，目标也不会提前写上“没事”。需要 playwright。node test/chain.js [截图目录]
const {chromium} = require('playwright'), path = require('path'), fs = require('fs'), root = process.env.ROOT || path.resolve(__dirname, '..'), dir = process.argv[2]; const TY = {html: 'text/html', css: 'text/css', js: 'text/javascript', webp: 'image/webp', woff2: 'font/woff2'};
const web = require('http').createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, {'content-type': TY[f.split('.').pop()] || 'text/plain'}); r.end(b); }); }).listen(0);
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '通过' : '失败', n, v ? '' : JSON.stringify(x)); };
(async () => {
  const br = await chromium.launch();
  await Promise.all([[1440, 900], [390, 664], [320, 568]].map(async ([w, h]) => {
    const mob = w < 821, pg = await br.newPage({viewport: {width: w, height: h}, hasTouch: mob, isMobile: mob, reducedMotion: 'reduce'}), errs = [], T = n => `[${w}] ${n}`; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(`http://localhost:${web.address().port}/`); await pg.evaluate(() => { window.CD.Game.prototype.run = () => new Promise(() => {}); }); await pg.click('#btnPick'); await pg.click('#goo'); await pg.click('#heroInfo .go'); await pg.waitForSelector('#seats .seat');
    /* 严关身上有梅花“弹”，用梅花的牌。顾停坐在严关上家，鼓噪最后才轮到 */
    await pg.evaluate(() => { const {CD, __G: G} = window, H = CD.HEROES, ids = ['leidatong', 'yanguan', 'chending', 'xiaying', 'axu', 'lanshuai', 'sufu', 'guting'], ev = G.io.ev; let id = 9000; const C = (k, s = 3) => ({k, s, h: 7, id: id++});
      window.__play = async (kind, stop) => { G.ps.forEach((q, i) => { q.h = H[ids[i]]; q.n = q.h.n; q.sk = ids[i] === 'guting' ? q.h.skills.slice(0, 1) : []; q.veil = null; q.max = q.hp = 4; q.shield = 0; q.alive = true; q.hand = []; q.eq = {}; q.t = {}; q.m = {}; q.v = {}; q.role = 'guard'; }); const p = G.ps[1], g = G.ps[7]; G.over = null; G.cur = p; G.turnNo++; G.step += 50; G.phase('play'); G.ps[2].hand = [C('hit', 0)];
        G.respond = async (q, t, f) => q.hand.find(f) || null; G.yes = async () => false; G.io.ask = async (q, r) => r.none ?? null; G.skip = true; p.m.needle = {c: C('soup'), p: g}; const c = C(kind); p.hand = [c]; const snaps = []; let n = 0;
        G.io.ev = async e => { if (stop !== undefined && n > stop) return new Promise(() => {}); await ev(e); snaps.push([e.t, e.p?.n, document.getElementById('played').innerText.replace(/\s+/g, ' ')]); if (e.t === 'dmg' && e.p === p) snaps.hit = snaps.at(-1)[2]; n++; };
        await G.use(p, c, kind === 'din' ? [2, 3, 4, 5, 6, 7, 0].map(i => G.ps[i]) : [g]); return {hp: p.hp, ghp: g.hp, hit: snaps.hit, snaps}; }; });
    const open = async () => { await pg.evaluate(() => document.querySelector('#btnLog').click()); await pg.waitForTimeout(400); await pg.evaluate(() => { const l = [...document.querySelectorAll('.zev')].sort((a, b) => b.dataset.r - a.dataset.r); l[0].click(); }); await pg.waitForTimeout(150); };
    const rows = () => pg.evaluate(() => [...document.querySelectorAll('.zpl .zln')].map(x => (x.textContent || '').replace(/\s+/g, ' ').trim()));
    for (const kind of ['din', 'hit']) { const r = await pg.evaluate(k => window.__play(k), kind); ok(T(kind + '：严关真的掉 1 点'), r.hp === 3 && r.ghp === 3, r); ok(T(kind + '：台面当场写出来'), /−1/.test(r.hit) , r.hit); if (dir) await pg.screenshot({path: `${dir}/台面-${kind}-${w}.png`});
      await open(); const sum = await pg.evaluate(() => [...document.querySelectorAll('.zev')].sort((a, b) => b.dataset.r - a.dataset.r)[0].innerText.replace(/\s+/g, ' ')); ok(T(kind + '：记录里写了严关 −1，顾停也算掉体力'), /严关 “弹”移去、−1/.test(sum) && /顾停[^没，；]* −1/.test(sum), sum);
      const all = []; await pg.evaluate(() => { for (let i = 0; i < 40; i++) document.querySelector('#z0')?.click(); }); for (let i = 0; i < 24; i++) { all.push(await rows()); if (i === 3) { const v = await pg.evaluate(() => { const a = document.querySelector('.zpl .zfore')?.getBoundingClientRect(), b = document.querySelector('.zbx').getBoundingClientRect(); return a && a.top >= b.top - 1 && a.bottom <= b.bottom + 1; }); ok(T(kind + '：放到“弹”爆开那步，这一行看得见'), v); } if (dir && w !== 320 && kind === 'din' && (i === 3 || i === 13)) await pg.screenshot({path: `${dir}/回放-${kind}-${w}-${i}.png`}); await pg.evaluate(() => document.querySelector('#z2')?.click()); }
      if (dir) await pg.screenshot({path: `${dir}/回放-${kind}-${w}-末.png`}); const last = all.at(-1); ok(T(kind + '：回放单独有一行“结算前”'), last.some(x => /结算前.*爆弹.*−1/.test(x)), last); ok(T(kind + '：顾停那行从没写过“没事”'), !all.flat().some(x => /^顾停.*没事/.test(x)), last);
      const over = await pg.evaluate(() => { const b = document.querySelector('.zpl'); return b.scrollWidth - b.clientWidth; }); ok(T(kind + '：没有左右溢出'), over <= 1, over); await pg.evaluate(() => document.querySelector('#sheet [data-x]')?.click()); }
    if (dir) for (const [n, k] of [['踩弹时', 4], ['轮到别人', 8]]) { pg.evaluate(k => void window.__play('din', k), k).catch(() => {}); await pg.waitForTimeout(6000); await pg.screenshot({path: `${dir}/台面-${n}-${w}.png`}); }
    ok(T('没有报错'), !errs.length, errs); await pg.close();
  }));
  console.log(bad ? `有 ${bad} 项没过` : '全部通过'); await br.close(); process.exit(bad ? 1 : 0);
})();
