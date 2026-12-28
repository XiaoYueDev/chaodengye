// 说明气泡的手势：手机点一下就固定、点空白收起，点能用的牌和目标不弹；电脑悬停 2 秒固定。需要 playwright。node test/touch.js [截图目录]。四种尺寸同时跑
const {chromium} = require('playwright'), path = require('path'), fs = require('fs'), root = path.resolve(__dirname, '..'), dir = process.argv[2]; const TY = {html: 'text/html', css: 'text/css', js: 'text/javascript', webp: 'image/webp', woff2: 'font/woff2'};
const web = require('http').createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, {'content-type': TY[f.split('.').pop()] || 'text/plain'}); r.end(b); }); }).listen(0);
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '通过' : '失败', n, v ? '' : x); };
(async () => {
  const br = await chromium.launch();
  await Promise.all([[320, 568], [358, 640], [390, 664], [1280, 720]].map(async ([w, h]) => {
    const mob = w < 820, pg = await br.newPage({viewport: {width: w, height: h}, hasTouch: mob, isMobile: mob, deviceScaleFactor: mob ? 2 : 1}), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.setDefaultTimeout(20000);
    const T = n => `[${w}] ${n}`, st = () => pg.evaluate(() => { const t = document.getElementById('tip'), r = t.getBoundingClientRect(); return {on: !t.hidden, pin: t.className === 'pin', s: t.innerText, fit: r.left >= 0 && r.right <= document.documentElement.clientWidth && r.top >= 0 && r.bottom <= innerHeight && t.scrollWidth <= t.clientWidth, modal: !document.getElementById('modal').hidden}; });
    const shot = n => dir && pg.screenshot({path: `${dir}/${w}-${n}.png`}), blank = async () => { const [x, y] = await pg.evaluate(() => { for (let y = innerHeight - 2; y > 0; y -= 6) for (let x = 2; x < innerWidth; x += 6) { const e = document.elementFromPoint(x, y); if (e && !e.closest('#tip,button,.seat,.card,[data-k],[data-s],[data-i],[data-ph]')) return [x, y]; } }); await pg.touchscreen.tap(x, y); };
    await pg.addInitScript(() => { const t = window.setTimeout.bind(window); window.setTimeout = (f, ms, ...a) => t(f, (ms || 0) / (window.__fast || 1), ...a); }); // 等自己回合时加快
    const start = async () => { await pg.goto(`http://localhost:${web.address().port}/`); await pg.click('#optN [data-v="5"]'); await pg.click('#btnPick'); await pg.click('#goo'); await pg.click('#heroInfo .go'); };
    await start();
    if (!mob) { // 电脑照旧
      await pg.waitForSelector('#seats .seat'); await pg.hover('#seats .seat .nm'); await pg.waitForTimeout(700); let s = await st(); ok(T('悬停弹出但没固定'), s.on && !s.pin && !/看完整角色牌/.test(s.s)); await pg.waitForTimeout(1800); s = await st(); ok(T('停满 2 秒固定'), s.pin && s.fit, s); await shot('pc');
      await pg.mouse.click(5, h - 5); ok(T('点空白收起'), !(await st()).on); if (!await pg.locator('#seats .seat.can').count()) { await pg.click('#seats .seat .nm'); ok(T('点头像看角色牌'), (await st()).modal); } ok(T('没有报错'), !errs.length); await pg.close(); return; }
    /* 等到自己出牌；途中的询问都不理会，直接按默认 */
    for (let n = 0; ; n++) { if (await pg.evaluate(async () => { window.__fast = 20; for (const t0 = performance.now(); performance.now() - t0 < 15000;) { const b = [...document.querySelectorAll('#btns button')]; if (b.some(x => x.textContent === '结束回合') && document.querySelector('#hand .card:not(.no)')) { window.__fast = 1; return true; } if (window.__G?.over) return false; const t = document.querySelector('#modal:not([hidden]) .tray .card'); if (t) { t.click(); const y = document.getElementById('ty'); if (y && !y.disabled) y.click(); } else { const x = b.find(x => !x.disabled && x.textContent !== '结束回合') || b[0], c = document.querySelector('#hand .card:not(.no):not(.sel)'); const s = document.querySelector('.seat.can:not(.sel)'); if (b.length && b.some(x => x.disabled) && (c || s)) (c || s).click(); else if (x) x.click(); } await new Promise(r => setTimeout(r, 800)); } })) break; if (n > 5) throw Error('一直等不到自己出牌'); await start(); } // 没等到就出局了，重开一局
    await pg.waitForTimeout(1200);
    let s; await pg.tap('#seats .seat .nm'); s = await st(); ok(T('点别人头像，说明固定'), s.pin && s.fit && !s.modal && /看完整角色牌/.test(s.s));
    await pg.waitForTimeout(3000); s = await st(); ok(T('过一会儿还在'), s.pin && s.fit, s); await shot('seat'); await blank(); ok(T('点空白收起'), !(await st()).on);
    await pg.tap('#seats .seat .nm'); await pg.tap('#tip .full'); s = await st(); ok(T('从说明进完整角色牌'), s.modal && !s.on); await pg.evaluate(() => document.querySelector('#sheet [data-x]').click());
    await pg.tap('#seats .seat .role'); await pg.waitForTimeout(50); s = await st(); ok(T('点身份标记，记下猜测并弹说明'), s.pin && s.fit); await blank();
    await pg.tap('#hand .card:not(.no)'); s = await st(); ok(T('点能用的牌只选中'), !s.on && await pg.locator('#hand .card.sel').count() === 1); await shot('card');
    await pg.tap('#ask .kw'); s = await st(); ok(T('点提示里的牌名看说明'), s.pin && s.fit); await blank(); ok(T('收起后牌还选着'), !(await st()).on && await pg.locator('#hand .card.sel').count() === 1); await pg.tap('#hand .card.sel');
    /* 长按：说明固定，牌不会被选中 */
    const c = await pg.locator('#hand .card:not(.no)').first().boundingBox(), cdp = await pg.context().newCDPSession(pg), at = [{x: c.x + 12, y: c.y + 40}]; await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: at}); await pg.waitForTimeout(600); await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await pg.waitForTimeout(100);
    s = await st(); ok(T('长按能用的牌看说明，没选中'), s.pin && s.fit && !await pg.locator('#hand .card.sel').count()); await shot('hold'); await blank();
    /* 选目标：找一张要选人的牌 */
    const n = await pg.locator('#hand .card:not(.no)').count(); let aimed = false; for (let i = 0; i < n && !aimed; i++) { await pg.locator('#hand .card').nth(await pg.evaluate(i => { const l = [...document.querySelectorAll('#hand .card')]; return l.indexOf(l.filter(x => !x.classList.contains('no'))[i]); }, i)).tap({position: {x: 10, y: 30}}); const t = pg.locator('#seats .seat.can:not(.sel)'); if (await t.count()) { const el = await t.first().elementHandle(); await (await el.$('.nm')).tap(); s = await st(); ok(T('点可选目标只指定'), !s.on && !s.modal && await el.evaluate(e => /\bto-/.test(e.className)), [s, await el.evaluate(e => e.className), await pg.innerText('#ask')]); aimed = true; } await pg.evaluate(() => [...document.querySelectorAll('#btns button')].find(b => b.textContent === '取消')?.click()); } if (!aimed) console.log('略过', T('这手牌没有要选目标的'));
    const gray = pg.locator('#hand .card.no'); if (await gray.count()) { await gray.first().tap({position: {x: 10, y: 30}}); await pg.waitForTimeout(50); s = await st(); ok(T('点灰牌，说原因也弹说明'), s.pin && s.fit && /不能用/.test(await pg.innerText('#ask'))); await shot('gray'); await blank(); }
    const sk = pg.locator('#skills button:not(.use)'); if (await sk.count()) { await sk.first().tap(); await pg.waitForTimeout(50); s = await st(); ok(T('点不能发动的技能，弹说明'), s.pin && s.fit && !s.modal); await shot('skill'); await blank(); }
    const go = pg.locator('#skills .use'); if (await go.count()) { await go.first().tap(); ok(T('点能发动的技能只选中'), !(await st()).on && await pg.locator('#skills .on').count() === 1); await shot('use'); }
    ok(T('没有报错'), !errs.length); if (errs.length) console.log(errs); await pg.close();
  }));
  await br.close(); console.log(bad ? `${bad} 项失败` : '全部通过'); process.exit(bad ? 1 : 0);
})();
