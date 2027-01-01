// 台面特效的声音：合集能取到、每一条切得准（开头就响、结尾收干净、响度合适），每个代号都有特效在用，真的放得出来。需要 playwright。node test/fx.js
const {chromium} = require('playwright'), path = require('path'), fs = require('fs'), root = path.resolve(__dirname, '..'); const TY = {html: 'text/html', css: 'text/css', js: 'text/javascript', mp3: 'audio/mpeg'};
const web = require('http').createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, {'content-type': TY[f.split('.').pop()] || 'application/octet-stream'}); r.end(b); }); }).listen(0);
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '通过' : '失败', n, v ? '' : JSON.stringify(x)); };
(async () => {
  const src = fs.readFileSync(path.join(root, 'js/audio.js'), 'utf8'), tab = Function('return {' + /const fxTable = \{([^}]*)\}/.exec(src)[1] + '}')(), used = new Set(['sword', 'porridge', 'shield', 'hat', 'drum', 'props'].flatMap(f => [...fs.readFileSync(path.join(root, `js/${f}.js`), 'utf8').matchAll(/snd\('([\w-]+)'/g)].map(m => m[1])));
  ok('代号和特效里用的对得上', Object.keys(tab).every(k => used.has(k)) && [...used].every(k => tab[k]), [Object.keys(tab).filter(k => !used.has(k)), [...used].filter(k => !tab[k])]);
  const br = await chromium.launch(), pg = await br.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); await pg.goto(`http://localhost:${web.address().port}/`);
  const r = await pg.evaluate(async tab => {
    const b = await new OfflineAudioContext(1, 1, 32000).decodeAudioData(await (await fetch(document.getElementById('song-fx').href)).arrayBuffer()), d = b.getChannelData(0), out = [], top = (a, n) => { let m = 0; for (let i = a; i < a + n; i++) m = Math.max(m, Math.abs(d[i] || 0)); return m; };
    for (const [k, [a, n, v]] of Object.entries(tab)) for (let i = 0; i < v; i++) { const s = a + i * (n + 3200), all = top(s, n); let j = 0; while (j < n && Math.abs(d[s + j]) < all * .02) j++; const p = []; if (all < .03 || all > .95) p.push('峰值 ' + all.toFixed(2)); if (j > 640) p.push(`开头空了 ${j / 32 | 0} 毫秒`); if (top(s + n - 64, 64) > .01) p.push('结尾没收干净'); if (top(s + n + 400, 2400) > .004) p.push('串到下一条'); if (p.length) out.push(k + (i + 1) + '：' + p.join('，')); }
    return {out, long: b.length};
  }, tab);
  ok(`每一条都切得准`, !r.out.length, r.out); const last = Object.values(tab).at(-1); ok('合集够长', r.long >= last[0] + last[2] * (last[1] + 3200) - 3200, r.long);
  await pg.evaluate(() => { window.CD.Game.prototype.run = () => new Promise(() => {}); }); await pg.click('#btnPick'); await pg.click('#goo'); await pg.click('#heroInfo .go'); await pg.waitForSelector('#seats .seat');
  const p = await pg.evaluate(async keys => { const A = window.CD.AUDIO, {ac} = A.port(), make = ac.createBufferSource.bind(ac); let n = 0; for (let i = 0; i < 100 && !n; i++) { await new Promise(r => setTimeout(r, 100)); ac.createBufferSource = () => { const s = make(), go = s.start.bind(s); s.start = (...a) => { if (a.length === 3) n++; go(...a); }; return s; }; A.fx(keys[0], 100, 1); } n = 0; for (const k of keys) { A.fx(k, 200, 1)(); await new Promise(r => setTimeout(r, 30)); } return n; }, Object.keys(tab));
  ok('每个代号都放得出来', p === Object.keys(tab).length, p); ok('没有报错', !errs.length, errs); console.log(bad ? `有 ${bad} 项没过` : '全部通过'); await br.close(); process.exit(bad ? 1 : 0);
})();
