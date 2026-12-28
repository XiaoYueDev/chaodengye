// 打包后的电脑版能不能用：真的打开它，开一局，查报错、字体、图片和存档，并截图。node test/smoke.js 程序路径 截图目录
const {_electron} = require('playwright-core'), path = require('path'), fs = require('fs'), [exe, dir] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(dir, {recursive: true}); const errs = [], app = await _electron.launch({executablePath: path.resolve(exe), args: process.env.CI && process.platform === 'linux' ? ['--no-sandbox'] : [], timeout: 120000}), pg = await app.firstWindow({timeout: 120000});
  // 下面会重新载入一遍，好从头查起；那一下打断的请求（ERR_ABORTED）不算错
  pg.on('pageerror', e => errs.push(e.stack)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  pg.on('requestfailed', r => r.failure()?.errorText !== 'net::ERR_ABORTED' && errs.push('没取到 ' + r.url() + ' ' + r.failure()?.errorText)); pg.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  pg.setDefaultTimeout(60000); await pg.reload(); await pg.waitForSelector('#btnPick'); await pg.waitForTimeout(3000); await pg.screenshot({path: path.join(dir, 'home.png')});
  const info = await pg.evaluate(async () => { await document.fonts.ready; localStorage.setItem('cdy-smoke', '1'); const ok = localStorage.getItem('cdy-smoke') === '1'; localStorage.removeItem('cdy-smoke');
    const song = await fetch(document.getElementById('song-main').href).then(r => r.arrayBuffer()); return {url: location.href, fonts: [...document.fonts].filter(f => f.status === 'loaded').length, save: ok, song: song.byteLength}; });
  if (!info.fonts) errs.push('字体没加载'); if (!info.save) errs.push('不能存档'); if (info.song < 1e5) errs.push('音乐没取到');
  await pg.click('#btnPick'); await pg.click('#goo'); await pg.click('.hero[data-id]'); await pg.click('#heroInfo .go'); await pg.waitForSelector('#seats .seat'); await pg.click('#btnAuto');
  await pg.waitForFunction(() => window.__G.logs.length > 12, null, {timeout: 120000}); await pg.waitForTimeout(1500); await pg.screenshot({path: path.join(dir, 'game.png')});
  const broken = await pg.evaluate(() => [...document.images].filter(i => i.complete && !i.naturalWidth).map(i => i.src)); if (broken.length) errs.push('图片坏了 ' + broken.slice(0, 3));
  console.log(info, '对局记录', await pg.evaluate(() => window.__G.logs.length), '条'); await app.close(); if (errs.length) { console.log('有问题：', errs.slice(0, 8)); process.exit(1); } console.log('通过');
})().catch(e => { console.error(e); process.exit(1); });
