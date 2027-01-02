/* 联机账号：游客号、注册登录，打开自己和别人的联机主页。数据都在服务器上（server/api.js），主页怎么画在 js/profile.js。
   服务器没开账号功能时网页上没有 data-acc，这里什么都不做，联机照常能玩 */
(function () {
'use strict';
const CD = window.CD, U = CD.UI, {$, ic, mark, store} = U, on = !!document.body.dataset.acc, box = $('life'), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/* 凭证 {t, a 账号名，游客为空}。guest：登录别的账号以前的游客号，退出后接着用 */
let key = store.get('me', null), me = null, making = null; const keep = k => { key = k; me = null; store.set('me', k); };
async function api(path, body) {
  let r, d; try { r = await fetch('api/' + path, {method: body ? 'POST' : 'GET', cache: 'no-store', headers: {...(body ? {'content-type': 'application/json'} : {}), ...(key ? {authorization: 'Bearer ' + key.t} : {})}, body: body && JSON.stringify(body)}); d = await r.json(); } catch { throw new Error('连不上服务器，检查一下网络再试'); }
  if (!r.ok) throw Object.assign(new Error(d.err || '没有成功，再试一次'), {code: r.status}); return d;
}
/* 拿到自己的数据。make：没有游客号就领一个。登录过期时把凭证扔掉并说明，再来一次就用游客号 */
async function ensure(make, again) {
  if (!on) return null; if (key && me && !again) return me;
  if (key) { const k = key; try { const d = await api('me'); if (key === k) me = d; return d; } catch (e) { if (e.code !== 401) throw e; const g = store.get('guest', null); keep(k.a && g ? g : null); if (k.a) throw new Error('登录过期了。重新登录，或者再点一次，先用游客号玩'); } }
  if (!make) return null; return making ||= api('guest', {}).then(d => { keep({t: d.token, a: ''}); return ensure(); }).finally(() => { making = null; });
}

/* ---------- 主页叠在当前页面上面，底下的房间和牌局照常走 ---------- */
let n = 0;
function shut() { if (!box.classList.contains('over')) return; n++; CD.LIFE?.stop(); box.hidden = true; box.classList.remove('over'); box.innerHTML = ''; }
const gone = s => { box.innerHTML = `<p class="lf-wait">${esc(s)}</p><p class="lf-wait2"><button>返回</button></p>`; box.querySelector('button').onclick = shut; };
/* no：看哪一号；不给就是自己 */
async function open(no) {
  if (!on) return; shut(); const k = ++n; box.hidden = false; box.classList.add('over'); box.innerHTML = '<p class="lf-wait">正在翻开……</p>'; let d;
  try { const [x] = await Promise.all([no && no !== me?.no ? api('profile/' + no) : ensure(true, true), U.lifeJS()]); d = x; } catch (e) { if (k === n) gone(e.message); return; } if (k !== n) return;
  const own = d.no === me?.no, same = d.met ? `在 ${d.met} 局里同桌过` : '', G = U.G, set = async p => { d = me = await p; ACC.changed(); };
  CD.LIFE.open({data: () => d.data, mode: 'online', own, back: shut, backT: G ? '回牌局' : ACC.room() ? '回房间' : '返回', ART: U.ART, ic, mark, no: d.no, hero: G ? null : U.heroPop,
    me: x => set(api('me', x)), wear: t => set(api('wear', {title: t})), mates: own ? id => api('game/' + id) : null, seat: no => open(no),
    line: own ? d.account ? `账号 ${esc(d.account)}` : '游客号，清掉浏览器数据就没了' : `${d.guest ? '游客' : '注册账号'}${same ? '，' + same : ''}`,
    side: own ? d.account ? '<button data-a="acc">账号</button>' : '<button data-a="login">登录</button><button data-a="reg">注册<i>账号</i></button>' : `${same ? `<small class="lf-met">${same}</small>` : ''}${ACC.link() && !ACC.here(d.no) ? '<button data-a="ask">邀请进房</button>' : ''}`,
    acts: {acc: account, login, reg: register, ask: () => invite(d)}});
}
/* 对方不在房间里才有这个按钮。服务器找不到不在线的人，所以是把邀请复制好，由玩家自己发 */
async function invite(d) { const s = ACC.link(); let ok = true; try { await navigator.clipboard.writeText(s); } catch { ok = false; } const p = pop(`<h3>${ok ? '邀请已复制' : '复制这段邀请'}</h3><p>发给${esc(d.data.me.nick || '对方')}，点开链接就能进你的房间。</p>${ok ? '' : `<textarea readonly rows="3" aria-label="邀请">${esc(s)}</textarea>`}<div class="lf-row"><button class="ok" data-x>好</button></div>`); p.querySelector('textarea')?.select(); }

/* ---------- 注册、登录、改密码、找回 ---------- */
const pop = (html, x = 'acc') => { const p = CD.LIFE.pop(html, x, () => setTimeout(() => { if (ACC.shown && !box.querySelector('.lf-pop,.lf-card,.lf-wait')) shut(); })); /* 底下没有主页的，弹层关掉就整个收起 */ for (const b of p.querySelectorAll('[data-x]')) b.onclick = CD.LIFE.shut; return p; };
const inp = (id, label, type, auto, x = '') => `<label class="lf-in"><span>${label}</span><input name="${id}" type="${type}" autocomplete="${auto}" ${x} required></label>`, ACCT = inp('account', '账号名，登录时用，别人看不到', 'text', 'username', 'maxlength="20" autocapitalize="none" spellcheck="false" placeholder="4 到 20 位字母、数字或下划线"'), NEW = inp('password', '密码', 'password', 'new-password', 'maxlength="128" placeholder="至少 8 位"') + inp('again', '再输一次', 'password', 'new-password', 'maxlength="128"');
/* 一张表单：提交时按钮停用，出错就写在表单里 */
function form(html, ok, f) {
  const p = pop(`<form>${html}<p class="lf-err" role="alert"></p><div class="lf-row"><button type="button" data-x>取消</button><button class="ok">${ok}</button></div></form>`), F = p.querySelector('form'), b = F.querySelector('.ok'), say = s => { F.querySelector('.lf-err').textContent = s; };
  F.onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(F)); if (d.again !== undefined && d.again !== d.password) { say('两次输的密码不一样'); return; } delete d.again; say(''); b.disabled = true; try { await f(d); } catch (x) { say(x.message); } b.disabled = false; }; F.querySelector('input').focus({preventScroll: true}); return p;
}
const back = async () => { ACC.changed(); await open(); };
/* 找回码只给看这一次 */
async function showCode(code, t) { ACC.changed(); await open(); if (!CD.LIFE || box.hidden) return; const p = pop(`<h3>${t}</h3><p>这是你的找回码。忘了密码只能靠它重设，<b>关掉以后就看不到了</b>，现在抄下来或存进备忘录。</p><p class="lf-code">${code}</p><div class="lf-row"><button data-cp>复制</button><button class="ok" data-x>我存好了</button></div>`); p.querySelector('[data-cp]').onclick = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(`潮灯夜找回码：${code}`); b.textContent = '已复制'; } catch { getSelection().selectAllChildren(p.querySelector('.lf-code')); b.textContent = '长按上面复制'; } }; }
const register = () => form(`<h3>注册账号</h3><p>现在的战绩、金币和成就原样保留，以后换设备登录就能接着玩。</p>${ACCT}${NEW}`, '注册', async d => { const r = await api('register', d); keep({t: r.token, a: d.account.trim()}); store.set('guest', null); await showCode(r.code, '注册好了'); });
function login() {
  const mine = key && !key.a && me?.data.totals.n, p = form(`<h3>登录</h3>${mine ? `<p class="lf-warn">这台设备的游客号打过 ${mine} 局，不会并进登录的账号。退出登录后还能接着用它。</p>` : ''}${inp('account', '账号名', 'text', 'username', 'maxlength="20" autocapitalize="none" spellcheck="false"')}${inp('password', '密码', 'password', 'current-password', 'maxlength="128"')}<button type="button" class="lf-link" data-lost>忘了密码</button>`, '登录', async d => { const r = await api('login', d); enter(r.token, d.account); await back(); }); p.querySelector('[data-lost]').onclick = lost;
}
const enter = (t, a) => { if (key && !key.a) store.set('guest', key); keep({t, a: a.trim()}); };
const lost = () => form(`<h3>重设密码</h3><p>用注册时给的找回码。重设以后，其他设备都要重新登录。</p>${inp('account', '账号名', 'text', 'username', 'maxlength="20" autocapitalize="none" spellcheck="false"')}${inp('code', '找回码', 'text', 'off', 'maxlength="24" autocapitalize="characters" spellcheck="false" placeholder="16 位，中间的横线可以不输"')}${NEW}`, '重设', async d => { const r = await api('recover', d); enter(r.token, d.account); await showCode(r.code, '密码改好了，找回码也换了新的'); });
function account() {
  const p = pop(`<h3>账号</h3><p>账号名 <b>${esc(key.a)}</b>，编号 #${me.no}。</p><div class="lf-two"><button data-pw>改密码</button><button data-out>退出登录</button></div><p class="lf-sub">退出后，这台设备${store.get('guest', null) ? '换回原来的游客号' : '会领一个新的游客号'}。账号里的战绩还在，随时能登录回来。</p><p class="lf-err" role="alert"></p>`);
  p.querySelector('[data-pw]').onclick = () => form(`<h3>改密码</h3><p>改好以后，其他设备都要重新登录。</p>${inp('old', '原来的密码', 'password', 'current-password', 'maxlength="128"')}${NEW}`, '改密码', async d => { const r = await api('password', d); keep({t: r.token, a: key.a}); await back(); pop('<h3>密码改好了</h3><p>其他设备已经退出，要用新密码登录。</p><div class="lf-row"><button class="ok" data-x>好</button></div>'); });
  p.querySelector('[data-out]').onclick = async () => { try { await api('logout', {}); } catch (e) { p.querySelector('.lf-err').textContent = e.message; return; } keep(store.get('guest', null)); store.set('guest', null); shut(); ACC.changed(); };
}

const ACC = CD.ACC = {on, api, ensure, open, shut, get token() { return key?.t; }, get me() { return me; }, get name() { return key?.a || ''; }, get shown() { return box.classList.contains('over'); }, old() { me = null; },
  /* 没进房间时，从联机页直接登录：先打开主页，再弹出表单 */
  async go(f) { await open(); if (ACC.shown && CD.LIFE && !box.querySelector('.lf-wait')) ({login, register})[f](); }, async signIn() { if (!key) { await U.lifeJS(); shut(); n++; box.hidden = false; box.classList.add('over'); CD.LIFE.bare({ic, back: shut}); login(); } else ACC.go('login'); },
  /* 下面几个由 online.js 填上 */
  changed() {}, room: () => false, here: () => false, link: () => ''};
})();
