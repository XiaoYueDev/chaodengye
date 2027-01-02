/* 联机聊天：同一个房间的人互发文字，等人、选角色、对局、结算时都能用。收发在 online.js 和 server/room.js，这里只管界面：
   等人时嵌在房间页里，别的时候收成一个按钮；窗口收着时来了新消息，说话的人头上冒气泡，按钮上记条数 */
(function () {
'use strict';
const CD = window.CD, U = CD.UI, {$, ic} = U, box = $('chat'), list = $('chL'), inp = $('chI'), KEEP = 60;
const svg = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, ICON = svg('M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 9h8M8 12.5h5');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let talks = [], last = -1, unread = 0, sent = '', until = 0, tick = 0, errT = 0; const bubs = new Map();
const docked = () => box.parentNode === $('lobby'), open = () => !box.hidden;

/* ---------- 消息 ---------- */
/* 说话人的头像：开打后用角色头像，当时记下来，下一局换了角色也不变 */
const face = l => { const p = l.s >= 0 && U.G?.ps[l.s]; if (p && !l.pic) l.pic = U.fc(p); return l.pic || `<span class="no">${ic('ppl')}</span>`; };
const row = l => `<li class="${l.u === CHAT.me ? 'my' : ''}${l.out ? ' out' : ''}">${face(l)}<em>${esc(l.name)}${l.out ? '（已出局）' : ''}</em><q>${esc(l.x)}</q></li>`;
function draw() { list.innerHTML = talks.map(row).join(''); list.scrollTop = list.scrollHeight; }
function add(l) {
  if (l.n <= last) return; last = l.n; talks.push(l); if (talks.length > KEEP) { talks.shift(); list.firstElementChild?.remove(); } const low = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  list.insertAdjacentHTML('beforeend', row(l)); if (low || l.u === CHAT.me) list.scrollTop = list.scrollHeight; /* 正往上翻看的时候不拽回来 */
  if (open() || l.u === CHAT.me) return; unread++; count(); bubble(l);
}
/* 进房、断线接回时收到最近的消息。断线期间漏掉的算没看过 */
function all(l) { const was = last < 0 ? Infinity : last; talks = l.slice(); last = l.at(-1)?.n || 0; if (!open()) unread += l.filter(x => x.n > was && x.u !== CHAT.me).length; draw(); count(); }
function count() { for (const b of document.querySelectorAll('.talkb')) { b.dataset.n = unread ? unread > 99 ? '99+' : unread : ''; b.classList.toggle('on', open() && !docked()); b.setAttribute('aria-expanded', open()); b.setAttribute('aria-label', unread ? `聊天，${unread} 条没看` : '聊天'); } }

/* ---------- 气泡：贴在座位的立绘上，不挡名字、体力和手牌数；看不到座位时挂在聊天按钮下面 ---------- */
function bubble(l) {
  const film = !$('recap').hidden && $('modal').hidden, seat = !film && l.s >= 0 && !$('game').hidden && $('modal').hidden && document.querySelector(`.seat[data-p="${l.s}"]`), at = seat || [...document.querySelectorAll(film ? '#recap .talkb' /* 正放着高光就先记成没看，评分页上才冒气泡 */ : $('modal').hidden ? '.screen:not([hidden]) .talkb' : '#sheet .talkb, .screen:not([hidden]) .talkb')].findLast(b => b.offsetWidth); if (!at) return;
  const key = seat ? l.s : 'btn'; bubs.get(key)?.end(); const b = document.createElement('div'); b.className = seat ? 'bub' : 'bub far'; b.innerHTML = `<span>${seat ? '' : `<b>${esc(l.name)}：</b>`}${esc(l.x)}</span>`; document.body.append(b);
  const r = at.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight, mid = r.left + r.width / 2, x = Math.max(6, Math.min(innerWidth - w - 6, mid - w / 2)); let y = seat ? r.bottom - (parseFloat(getComputedStyle(seat).getPropertyValue('--nh')) || 52) - 7 - h : r.top - h - 9;
  if (!seat && y < 6) { y = r.bottom + 9; b.classList.add('up'); } b.style.left = x + 'px'; b.style.top = Math.max(4, y) + 'px'; b.style.setProperty('--tx', Math.max(14, Math.min(w - 14, mid - x)) + 'px');
  const q = b.getBoundingClientRect(); for (const o of [...bubs.values()]) { const z = o.b.getBoundingClientRect(); if (z.left < q.right && q.left < z.right && z.top < q.bottom && q.top < z.bottom) o.end(); } // 相邻两人同时说话，后说的盖住先说的会叠字，只留后说的
  const end = () => { clearTimeout(t); b.remove(); if (bubs.get(key)?.end === end) bubs.delete(key); }, t = setTimeout(end, Math.min(8000, 3000 + 130 * l.x.length)); bubs.set(key, {b, end});
}
const wipe = () => { for (const b of [...bubs.values()]) b.end(); };

/* ---------- 开、收、换地方 ---------- */
function show() { wipe(); unread = 0; box.hidden = false; draw(); count(); if (matchMedia('(hover:hover) and (pointer:fine)').matches) inp.focus({preventScroll: true}); }
function hide() { if (box.contains(document.activeElement)) document.activeElement.blur(); box.hidden = true; count(); }
function dock() { if (docked() && open()) return; wipe(); box.className = ''; $('lobby').append(box); $('lobby').classList.add('talk'); unread = 0; box.hidden = false; draw(); count(); }
function float() { wipe(); if (!docked() && box.classList.contains('fl')) return; $('lobby').classList.remove('talk'); box.className = 'fl'; document.body.append(box); hide(); }
function off() { float(); hide(); talks = []; last = -1; unread = 0; inp.value = ''; turn(0); err(''); list.innerHTML = ''; count(); }

/* 聊着天轮到自己了：窗口里亮一条提醒，点一下收起来 */
function turn(t) { until = t; clearInterval(tick); const f = () => { const s = Math.ceil((until - performance.now()) / 1000); $('chGo').hidden = !until || s <= 0; $('chGo').textContent = `该你了，还剩 ${s} 秒，点这里回到牌局`; if (s <= 0) clearInterval(tick); }; f(); if (t) tick = setInterval(f, 500); }
function err(s) { clearTimeout(errT); $('chE').hidden = !s; $('chE').textContent = s; if (s) errT = setTimeout(() => err(''), 4000); }

$('chX').innerHTML = svg('M5 5l14 14M19 5L5 19'); $('chX').onclick = $('chGo').onclick = hide;
$('chF').onsubmit = e => { e.preventDefault(); const x = inp.value.trim(); if (!x) return; if (!CHAT.send(x)) { err('连接断了，等连上再发'); return; } sent = x; inp.value = ''; err(''); };
/* 在这里按键不能传给牌局：回车是“确定”，Esc 是“取消”。拼音还没选完时，回车只是上屏 */
box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' && !e.isComposing && !docked()) hide(); if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); });
document.addEventListener('click', e => { if (e.target.closest?.('.talkb')) { if (open()) hide(); else show(); } });
for (const b of document.querySelectorAll('.talkb')) { b.hidden = false; b.title = '聊天'; b.innerHTML = ICON + '<i>聊天</i>'; }

const CHAT = CD.CHAT = {me: 0, send: () => false, button: `<button class="talkb">${ICON}<i>聊天</i></button>`, all, add, count, dock, float, off, turn, slow() { if (!inp.value) inp.value = sent; err('说得太快了，歇几秒再发'); }};
})();
