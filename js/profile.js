/* 生涯主页和成就墙：点进来才取。只管画，数据和改动都由 k 给，单人版、联机版、看别人的主页共用。
   k：{data() 一份生涯数据（形状见 js/career.js）, mode: solo | online, own 是不是自己的, back() 回哪去, backT 返回键的字, ART, ic, mark, hero(id) 看角色牌,
       me({nick, face}), wear(称号) 改完返回 Promise，出错就抛给玩家看的话, save 单人版的导出导入（见 ui.js）, line 名片下的小字, side 右上角附加的按钮, acts {按钮的 data-a: 点了做什么}, mates(局号) 联机同桌还有谁, seat(编号) 看那个人的主页} */
(function () {
'use strict';
const CD = window.CD, C = CD.CAREER, {HEROES, ROLES} = CD, $ = id => document.getElementById(id);
/* 成就图标，都是占位线条图，以后换正式的。键是成就代号；friend 给每名角色的三档 */
const ICON = {
  alone: '<path d="M18 20h12v14H18z"/><path d="M15 34h18M24 20v-3"/><path d="M24 17c-3-3-1-7 0-9 1 2 3 6 0 9z"/><path d="M10 42h28"/>',
  bomb: '<circle cx="21" cy="28" r="12"/><path d="M29 20l5-5"/><path d="M34 15c2-3 5-3 6 0M36 10l1-3M41 12l3-1"/>',
  dark: '<path d="M18 10h12v16H18z"/><path d="M24 10V6M16 26h16"/><path d="M12 38c4-4 20-4 24 0-4 3-20 3-24 0z" fill="currentColor" fill-opacity=".3"/>',
  duel: '<path d="M10 38L34 10M34 10l4-2-2 4M38 38L14 10M14 10l-4-2 2 4"/><path d="M14 30l4 4M34 30l-4 4"/>',
  fall: '<path d="M20 22h8v18h-8z"/><path d="M24 22c-3-3-1-8 0-10 1 2 3 7 0 10z"/><path d="M24 6v2M12 12l2 2M36 12l-2 2M8 22h3M37 22h3"/>',
  first: '<path d="M14 42V12l10-6 10 6v30"/><path d="M14 42h20M21 42V30h6v12"/><circle cx="24" cy="19" r="3"/>',
  four: '<circle cx="24" cy="24" r="16"/><path d="M24 8l4 16-4 16-4-16z"/><path d="M8 24l16-4 16 4-16 4z"/>',
  friend: '<path d="M12 14h10v16c0 3-2 5-5 5s-5-2-5-5z"/><path d="M26 14h10v16c0 3-2 5-5 5s-5-2-5-5z"/><path d="M17 10v4M31 10v4M17 35v4M31 35v4M12 20h10M26 20h10"/>',
  heal: '<path d="M24 40C12 32 8 24 12 16c4-6 10-4 12 0 2-4 8-6 12 0 4 8 0 16-12 24z"/><path d="M24 20v12M18 26h12"/>',
  hundred: '<rect x="10" y="14" width="20" height="28" rx="3"/><path d="M16 10h18a3 3 0 013 3v25"/><path d="M22 6h16a3 3 0 013 3v25"/><path d="M15 24h10M15 30h6"/>',
  just: '<path d="M24 6l14 5v11c0 10-6 16-14 20C16 38 10 32 10 22V11z"/><path d="M24 14v18M18 22h12"/>',
  know: '<circle cx="17" cy="17" r="6"/><circle cx="32" cy="19" r="5"/><path d="M6 38c0-7 5-12 11-12s11 5 11 12M26 38c0-5 2-10 6-10s8 4 8 10"/>',
  lamp: '<rect x="10" y="10" width="28" height="28" rx="3"/><rect x="15" y="15" width="18" height="18"/><path d="M19 20h10M24 20v10M19 30h10"/>',
  llm: '<rect x="14" y="18" width="20" height="12" rx="2"/><path d="M18 30v8M30 30v8"/><circle cx="8" cy="22" r="3"/><circle cx="40" cy="22" r="3"/><path d="M8 26v8M40 26v8"/><path d="M40 12l2-3M42 14l3-1"/>',
  loner: '<path d="M8 30h32l-5 7H13z"/><path d="M24 30V10l10 14H24"/><path d="M4 42c4-2 8-2 12 0s8 2 12 0 8-2 12 0"/>',
  many: '<path d="M24 8v28M20 36h8M24 40v4"/><circle cx="8" cy="14" r="2.5"/><circle cx="40" cy="14" r="2.5"/><circle cx="8" cy="30" r="2.5"/><circle cx="40" cy="30" r="2.5"/><path d="M12 14h6M30 14h6M12 30h6M30 30h6"/>',
  nine: '<path d="M6 12l12-4 12 4 12-4v28l-12 4-12-4-12 4z"/><path d="M18 8v28M30 12v28"/><circle cx="12" cy="20" r="1.8"/><circle cx="24" cy="26" r="1.8"/><circle cx="36" cy="18" r="1.8"/>',
  porridge: '<path d="M8 26h32c0 8-7 14-16 14S8 34 8 26z"/><path d="M6 26h36"/><path d="M18 20c-2-3 2-5 0-8M24 20c-2-3 2-5 0-8M30 20c-2-3 2-5 0-8"/>',
  scout: '<path d="M4 24c6-9 13-13 20-13s14 4 20 13c-6 9-13 13-20 13S10 33 4 24z"/><circle cx="24" cy="24" r="6"/><circle cx="24" cy="24" r="2" fill="currentColor"/>',
  seven: '<path d="M4 34c4-3 8-3 12 0s8 3 12 0 8-3 12 0 4 2 4 2"/><path d="M4 42c4-3 8-3 12 0s8 3 12 0 8-3 12 0"/><circle cx="24" cy="18" r="7"/><path d="M24 5v3M13 9l2 2M35 9l-2 2"/>',
  streak: '<path d="M8 32c-2-4 0-8 2-10 0 3 2 4 3 4 0-4 2-7 4-9 0 5 4 7 3 13-1 3-3 4-6 4s-5-1-6-2z"/><path d="M26 32c-2-4 0-8 2-10 0 3 2 4 3 4 0-4 2-7 4-9 0 5 4 7 3 13-1 3-3 4-6 4s-5-1-6-2z"/><path d="M6 42h36"/>',
  ten: '<circle cx="24" cy="24" r="12"/><path d="M24 4v5M24 39v5M4 24h5M39 24h5M10 10l4 4M34 34l4 4M38 10l-4 4M14 34l-4 4"/>',
  veil: '<path d="M8 20c4-6 28-6 32 0v4c0 8-7 14-16 14S8 32 8 24z"/><path d="M14 24c2-2 6-2 8 0M26 24c2-2 6-2 8 0"/><path d="M24 30v4"/>',
  wuhui: '<rect x="8" y="8" width="32" height="32" rx="2"/><path d="M8 19h32M8 29h32M19 8v32M29 8v32"/><circle cx="29" cy="19" r="4" fill="currentColor"/><circle cx="19" cy="29" r="4"/>'
};
const icon = a => `<svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">${ICON[a.tier ? 'friend' : a.id] || ICON.friend}</svg>`, badge = (a, got, x = '') => `<span class="lf-ic${got ? ' got' : ''} ${x}">${icon(a)}</span>`;
const COIN = '<svg class="lf-coin" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#e6b653"/><circle cx="12" cy="12" r="7.6" fill="none" stroke="#8a5f14" stroke-width="1.4"/><path d="M9 9h6v6H9z" fill="#8a5f14"/></svg>';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ','), pct = (w, g) => g ? Math.round(100 * w / g) + '%' : '—', bar = (r, x = '') => `<span class="lf-bar ${x}"><i style="width:${Math.min(100, Math.round(100 * r))}%"></i></span>`;
const at0 = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }, z = n => String(n).padStart(2, '0');
const when = (t, clock) => { const d = new Date(t), n = Math.round((at0(Date.now()) - at0(t)) / 864e5), hm = clock ? ` ${d.getHours()}:${z(d.getMinutes())}` : ''; return n === 0 ? '今天' + hm : n === 1 ? '昨天' + hm : (Date.now() - t < 2592e7 ? '' : d.getFullYear() + '年') + `${d.getMonth() + 1}月${d.getDate()}日`; };
const REC = {streak: ['最长连胜', v => v + ' 连胜'], ko: ['单局最多击倒', v => v + ' 人'], score: ['单局最高评分', v => v.toFixed(1)], save: ['单局最多救人', v => v + ' 次'], fast: ['最快获胜', v => `第 ${v} 轮`]}, ORDER = ['keeper', 'guard', 'snuff', 'loner'], CAT = {hero: '角色成就', in: '局内成就', out: '局外成就'};
const WHY = {play: '打完一局', win: '获胜', loner: '独行者获胜', fine: '评分 8 分以上', first: '今日首胜'}; C.WHY = WHY;
const side = r => r.side === 'draw' ? ['平', 'even'] : r.win ? ['胜', 'win'] : ['负', 'lose'];
/* 一局的备注：达成了什么、破了什么纪录、是不是首胜。一行写得下几项写几项 */
const note = r => [...(r.got || []).map(C.by).filter(Boolean).map(a => `达成「${a.n}」`), ...(r.news || []).filter(([k]) => REC[k]).map(([k, v]) => `新纪录：${REC[k][0]} ${REC[k][1](v)}`), ...(r.first ? ['今日首胜'] : []), ...(r.away ? ['掉线，电脑代打'] : [])].join('，') || (r.mode !== 'online' ? '' : r.humans < 2 ? '电脑局，金币减半' : `真人 ${r.humans}${r.n > r.humans ? `，电脑 ${r.n - r.humans}` : ''}`);
const h2 = (t, x = '') => `<h2><i></i>${t}${x}</h2>`, thumb = (id, x = '') => `<img class="${x}" src="${k.ART.src('h-' + id)}" width="200" height="240" loading="lazy" decoding="async" alt="">`, face = id => `<span class="lf-face"${id ? ` style="--f:${CD.FAC[HEROES[id].fac]}"` : ''}>${id ? k.ART.face(id) : k.ic('ppl')}</span>`;
const heroes = D => Object.entries(D.totals.heroes).filter(([id, h]) => HEROES[id] && h.g).map(([id, h]) => ({id, ...h})).sort((a, b) => b.g - a.g || b.w - a.w), myFace = D => D.me.face && HEROES[D.me.face] ? D.me.face : heroes(D)[0]?.id || '', nameOf = D => D.me.nick || (k.own ? '还没取名' : '无名街坊');
let k = null, D = null, view = 'main', size = 8, full = false, tab = 'all', pick = '', sort = 'g', pop = null, from = null;

/* ---------- 主页 ---------- */
const under = () => k.save ? k.save.at() ? `本机存档，上次导出 ${when(k.save.at())}` : '本机存档，还没导出过' : k.line || '';
const top = (t, back, x = '') => `<header class="lf-top"><button class="lf-back" data-go="${back}">${k.ic('back')}<span>${back === 'out' ? k.backT : back === 'main' ? k.own ? '回生涯' : '回主页' : '返回'}</span></button><h1>${t}</h1>${x}</header>`, where = () => k.mode === 'solo' ? '单机版，数据存在本机' : k.own ? '联机版，跟着账号走' : '联机版，你在看别人的主页';
function main() {
  const t = D.totals, H = heroes(D), list = C.list(k.mode), got = list.filter(a => D.achv[a.id]), last = D.games.slice(-10).reverse(), lone = [8, 5].reduce((a, n) => a + (t.roles[n]?.loner?.[1] || 0), 0);
  const recs = [...Object.entries(REC).slice(0, 4).map(([id, [n, f]]) => [n, t.best[id] ? f(t.best[id]) : '—']), ['独行者胜场', lone + ' 场'], ['最快获胜', t.best.fast ? REC.fast[1](t.best.fast) : '—']];
  return top(k.own ? k.mode === 'online' ? '联机生涯' : '我的生涯' : '玩家主页', 'out', `<small class="lf-tag">${where()}</small><span class="lf-acts">${k.save ? '<button data-a="out">导出<i>存档</i></button><button data-a="in">导入<i>存档</i></button>' : ''}${k.side || ''}</span>`) +
  `<section class="lf-card"><i style="background-image:url(${k.ART.src('bg')})"></i><div class="lf-who">${k.own ? `<button data-a="me" aria-label="改名字和头像">${face(myFace(D))}<em>${k.ic('edit')}</em></button>` : face(myFace(D))}<div><b class="${D.me.nick ? [...D.me.nick].length > 7 ? 'long' : '' : 'no'}">${esc(nameOf(D))}${k.no ? `<small>#${k.no}</small>` : ''}</b>${D.title ? `<span class="lf-title">${esc(D.title)}</span>` : k.own ? '<button class="lf-title none" data-go="wall">还没佩戴称号</button>' : ''}<small>${under()}</small></div></div>
    <dl><div><dd>${num(t.n)}</dd><dt>总场次</dt></div><div><dd>${pct(t.w, t.n)}</dd><dt>胜率</dt></div><div><dd class="g">${t.streak}</dd><dt>当前连胜</dt></div><div><dd class="c">${num(D.wallet.coins)}</dd><dt>金币</dt></div></dl></section>
  <div class="lf-grid"><div class="lf-col"><section class="o1">${h2('身份战绩', `<span class="lf-seg" role="group" aria-label="几人局">${[8, 5].map(n => `<button data-n="${n}" aria-pressed="${n === size}">${n === 8 ? '八' : '五'}人局</button>`).join('')}</span>`)}${k.mode === 'online' && t.ai ? `<p class="lf-sub">联机数据，含电脑局 ${num(t.ai)} 场</p>` : ''}${ORDER.map(r => { const [g, w] = t.roles[size]?.[r] || [0, 0]; return `<div class="lf-role" data-r="${r}">${k.mark(r)}<span>${ROLES[r].n}</span>${bar(g ? w / g : 0)}<em>${g} 场，<b>${pct(w, g)}</b></em></div>`; }).join('')}</section>
    <section class="o3">${h2('个人纪录')}<ul class="lf-recs">${recs.map(([n, v]) => `<li><span>${n}</span><b${v === '—' ? ' class="no"' : ''}>${v}</b></li>`).join('')}</ul></section></div>
   <section class="o4 lf-last${full ? ' full' : ''}">${h2('最近 10 局', last.length ? '<small>点一局看结算摘要</small>' : '')}${last.length ? `<div class="lf-gh" aria-hidden="true"><span>时间</span><span>角色</span><span>身份</span><span>胜负</span><span>评分</span><span>备注</span></div><div class="lf-gs">${last.map((r, i) => { const [w, c] = side(r); return `<button data-g="${i}"><span class="d">${when(r.at, true)}</span><span class="h">${HEROES[r.hero]?.n || '离场角色'}</span><span class="r ${r.role}">${ROLES[r.role].n}</span><b class="${c}">${w}</b><span class="s">${r.st.score.toFixed(1)}</span><span class="n">${note(r)}</span></button>`; }).join('')}</div>${last.length > 5 && !full ? `<button class="lf-more" data-a="more">展开全部 ${last.length} 局</button>` : ''}` : `<div class="lf-none">${k.mark('keeper')}<p>${k.own ? '还没有战绩。打完一局就会记在这里，中途离开的不算。' : '还没有战绩。'}</p></div>`}</section>
   <div class="lf-col"><section class="o2">${h2('常用角色', `<button class="lf-link" data-go="heroes">全部</button>`)}${H.length ? `<div class="lf-top3">${H.slice(0, 3).map(h => `<button data-hero="${h.id}">${thumb(h.id)}<span><b>${HEROES[h.id].n}</b><small>${HEROES[h.id].title}，成就 ${mine(h.id).filter(a => D.achv[a.id]).length}/${mine(h.id).length}</small></span><em><b>${pct(h.w, h.g)}</b><small>${h.g} 场</small></em></button>`).join('')}</div>` : '<p class="lf-sub">用过的角色会排在这里。</p>'}<div class="lf-used">${H.slice(3, 7).map(h => `<button data-hero="${h.id}" aria-label="${HEROES[h.id].n}">${face(h.id)}</button>`).join('')}<span>用过 ${H.length} / ${CD.HERO_IDS.length}</span></div></section>
    <section class="o5">${h2('成就', `<button class="lf-link" data-go="wall">成就墙</button>`)}<p class="lf-cnt"><b>${got.length}</b> / ${list.length} 已得</p>${bar(got.length / list.length)}<div class="lf-ach">${(got.length ? recent() : near(4)).slice(0, 4).map(a => `<button data-c="${a.id}" aria-label="${a.n}" title="${a.n}">${badge(a, D.achv[a.id])}</button>`).join('')}</div></section></div></div>`;
}
const mine = id => C.list(k.mode).filter(a => a.hero === id), recent = () => C.list(k.mode).filter(a => D.achv[a.id]).sort((a, b) => D.achv[b.id] - D.achv[a.id]), near = n => C.list(k.mode).filter(a => !D.achv[a.id]).map((a, i) => [a, C.have(D, a) / C.need(a), i]).sort((a, b) => b[1] - a[1] || (a[0].tier ? 1 : 0) - (b[0].tier ? 1 : 0) || a[2] - b[2]).slice(0, n).map(x => x[0]);

/* ---------- 全部角色：用过的按场次或胜率排，没用过的排在后面 ---------- */
function heroPage() {
  const H = heroes(D), on = new Set(H.map(h => h.id)), l = [...H.sort((a, b) => sort === 'g' ? b.g - a.g || b.w - a.w : b.w / b.g - a.w / a.g || b.g - a.g), ...CD.HERO_IDS.filter(id => !on.has(id)).map(id => ({id, g: 0}))];
  return top('角色战绩', 'main', `<small class="lf-tag">用过 ${H.length} / ${CD.HERO_IDS.length}</small><span class="lf-acts"><span class="lf-seg" role="group" aria-label="怎么排">${[['g', '场次'], ['w', '胜率']].map(([v, n]) => `<button data-sort="${v}" aria-pressed="${v === sort}">按${n}</button>`).join('')}</span></span>`) +
    `<div class="lf-heroes">${l.map(h => `<button data-hero="${h.id}"${h.g ? '' : ' class="off"'}>${thumb(h.id)}<b>${HEROES[h.id].n}</b><small>${h.g ? `${h.g} 场，<u>${pct(h.w, h.g)}</u>` : '还没用过'}</small></button>`).join('')}</div>`;
}

/* ---------- 成就墙 ---------- */
const state = a => D.achv[a.id] ? '已得，' + when(D.achv[a.id]) : `${+C.have(D, a).toFixed(1)} / ${C.need(a)}`, prize = a => `${a.coin} 金币${a.title ? ` + 称号「${a.title}」` : ''}`;
/* 一名角色的三档在墙上只占一格，显示正在攒的那一档 */
const tiers = id => [1, 10, 30].map(n => C.by(`w${n}/${id}`)), now = id => tiers(id).find(a => !D.achv[a.id]) || tiers(id)[2];
const tile = a => `<button data-c="${a.id}" class="lf-tile${D.achv[a.id] ? ' got' : ''}" aria-pressed="${a.id === pick}"><span>${badge(a, D.achv[a.id])}<b>${a.n}</b></span><em>${a.hero && !a.tier ? HEROES[a.hero].n + '：' : ''}${a.short}</em><span class="p">${bar(C.have(D, a) / C.need(a))}<small>${state(a)}</small></span></button>`;
function wall() {
  const L = C.list(k.mode), got = l => l.filter(a => D.achv[a.id]).length, T = L.filter(a => a.title && (D.achv[a.id] || !a.tier)).sort((a, b) => !!D.achv[b.id] - !!D.achv[a.id]), rec = recent().slice(0, 4), fav = heroes(D)[0]?.id || 'wenbo';
  if (!C.by(pick)) pick = (near(1)[0] || L[0]).id;
  const group = c => { const l = L.filter(a => a.cat === c), one = l.filter(a => !a.tier), deep = tab === 'hero'; return `<section>${h2(CAT[c], `<small>已得 ${got(l)} / ${l.length}</small>${c === 'hero' && !deep ? `<button class="lf-link" data-t="hero">每名角色的三档</button>` : ''}`)}<div class="lf-tiles">${one.map(tile).join('')}${c === 'hero' && !deep ? tile(now(fav)) : ''}</div></section>${c === 'hero' && deep ? `<section>${h2('每名角色赢 1 / 10 / 30 场', `<small>已得 ${got(l.filter(a => a.tier))} / ${l.filter(a => a.tier).length}</small>`)}<div class="lf-tiers">${CD.HERO_IDS.map((id, i) => [id, D.totals.heroes[id]?.w || 0, i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(([id, w]) => { const a = now(id); return `<button data-c="${a.id}" aria-pressed="${C.by(pick).tier && C.by(pick).hero === id}"${w ? '' : ' class="off"'}>${face(id)}<b>${HEROES[id].n}</b><span class="dots">${tiers(id).map(x => `<i class="${D.achv[x.id] ? 'on' : ''}"></i>`).join('')}</span><small>${w} 场</small></button>`; }).join('')}</div></section>` : ''}`; };
  return top('成就墙', 'main', `<small class="lf-tag">${k.mode === 'solo' ? '单机版' : '联机版'}</small>`) + `<dl class="lf-sum"><div><dt>已得成就</dt><dd><b>${got(L)}</b> / ${L.length}</dd></div><div><dt>成就得到的金币</dt><dd><b>${num(C.coinsOf(D))}</b></dd></div><div><dt>佩戴中的称号</dt><dd>${esc(D.title) || '无'}</dd></div></dl>
  <div class="lf-wall"><div class="lf-main"><nav class="lf-tabs" role="tablist">${[['all', '全部'], ['hero', '角色'], ['in', '局内'], ['out', '局外']].map(([v, n]) => `<button role="tab" data-t="${v}" aria-selected="${v === tab}">${n}</button>`).join('')}<small>亮起的已得，灰色的显示进度</small></nav>${Object.keys(CAT).filter(c => tab === 'all' || c === tab).map(group).join('')}</div>
   <aside><section class="lf-det">${detail(C.by(pick))}</section>${k.own ? `<section>${h2('我的称号')}<p class="lf-sub">${k.mode === 'solo' ? '佩戴后显示在生涯名片上，再点一下取下' : '佩戴后显示在名片和对局座位上，再点一下取下'}</p><div class="lf-titles">${T.map(a => D.achv[a.id] ? `<button data-w="${esc(a.title)}" aria-pressed="${a.title === D.title}">${a.title === D.title ? '佩戴中：' : ''}${a.title}</button>` : `<button data-c="${a.id}" class="off">${a.title}<small>未得</small></button>`).join('')}</div></section>` : ''}
   <section>${h2('离达成最近')}<div class="lf-near">${near(3).map(a => `<button data-c="${a.id}">${badge(a)}<span><b>${a.n}</b><small>${state(a)}</small>${bar(C.have(D, a) / C.need(a), 'g')}</span></button>`).join('')}</div></section>
   ${rec.length ? `<section>${h2('最近获得')}<div class="lf-recent">${rec.map(a => `<button data-c="${a.id}">${badge(a, true)}<span><b>${a.n}</b><small>${when(D.achv[a.id])}</small></span></button>`).join('')}</div></section>` : ''}</aside></div>`;
}
function detail(a) {
  const h = a.hero, got = D.achv[a.id];
  return `<div class="lf-dh">${badge(a, got, 'big')}<div><h3>${a.n}</h3><small>${CAT[a.cat]}</small></div></div><p>${a.cond}</p><dl><div><dt>奖励</dt><dd class="c">${prize(a)}</dd></div><div><dt>状态</dt><dd${got ? ' class="g"' : ''}>${got ? '已得，' + when(got) : '未得'}</dd></div></dl><div class="lf-pg"><span>进度</span><em>${got ? '完成' : `${state(a)} ${a.unit || '次'}`}</em>${bar(C.have(D, a) / C.need(a))}</div>${h ? `<button class="lf-rel" data-hero="${h}">${thumb(h)}<span>相关角色：<b>${HEROES[h].n}</b><small>用${HEROES[h].n}已赢 ${D.totals.heroes[h]?.w || 0} 场</small></span></button>` : ''}`;
}

/* ---------- 弹层：手机上从底下升起来，电脑上在中间 ---------- */
function open(html, x = '', onShut) { shut(); from = document.activeElement; pop = document.createElement('div'); pop.className = 'lf-pop ' + x; pop.innerHTML = `<section role="dialog" aria-modal="true" tabindex="-1"><button class="lf-x" aria-label="关闭">${k.ic('no')}</button>${html}</section>`; pop.onShut = onShut; $('life').append(pop); pop.onclick = e => { if (e.target === pop) shut(); }; pop.querySelector('.lf-x').onclick = shut; wire(pop); pop.firstChild.focus({preventScroll: true}); return pop; }
function shut() { if (!pop) return; const p = pop; pop = null; p.remove(); p.onShut?.(); if (from?.isConnected) from.focus({preventScroll: true}); from = null; }
const fact = l => `<div class="lf-facts">${l.filter(Boolean).map(([n, v, c = '']) => `<span><b class="${c}">${v}</b>${n}</span>`).join('')}</div>`, badges = l => l.length ? `<div class="lf-recent">${l.map(a => `<button data-c="${a.id}">${badge(a, D.achv[a.id])}<span><b>${a.n}</b><small>${D.achv[a.id] ? '+' + a.coin + ' 金币' : state(a)}</small></span></button>`).join('')}</div>` : '';
function gamePop(r) {
  const s = r.st, [w, c] = side(r), h = HEROES[r.hero], got = (r.got || []).map(C.by).filter(Boolean), news = (r.news || []).filter(([x]) => REC[x]);
  open(`<div class="lf-dh">${h ? thumb(r.hero, 'pic') : ''}<div><h3>${h?.n || '离场角色'}<b class="${c}">${w}</b></h3><small>${k.mark(r.role)}${ROLES[r.role].n}，${r.n === 8 ? '八' : '五'}人局，打了 ${r.rounds} 轮</small><small>${when(r.at, true)}${r.mode === 'online' ? `，${r.humans} 名真人` : r.hard ? '，困难电脑' : ''}${r.alive ? '' : '，中途出局'}${r.away ? '，掉线后电脑代打' : ''}</small></div></div>
    ${fact([['评分', s.score.toFixed(1), 'c'], ['伤害', s.hit], ['击倒', s.ko + s.slip], ['救回同伴', s.save], ['给同伴回血', s.heal], ['拿走或弃掉对手的牌', s.ctrl], ['扛下伤害', s.tank], r.coins !== undefined && ['金币', '+' + r.coins, 'c']])}${Object.keys(r.sk || {}).length ? `<p class="lf-sk">${Object.entries(r.sk).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, x]) => `<span>${esc(n)}<b>${x} 次</b></span>`).join('')}</p>` : ''}${news.length ? `<p class="lf-new">${k.ic('mark')}${news.map(([x, v]) => `新纪录：${REC[x][0]} ${REC[x][1](v)}`).join('，')}</p>` : ''}${badges(got)}<div class="lf-mates"></div>`, 'game'); if (r.mode === 'online' && k.mates) mates(r.id, pop);
}
/* 联机：这局同桌的其他玩家，点一下看主页 */
async function mates(id, p) { let l; try { l = await k.mates(id); } catch { return; } const b = p.querySelector('.lf-mates'); if (!l.length || p !== pop) return; b.innerHTML = `<h4>同桌的玩家</h4><div class="lf-recent">${l.map(x => `<button data-no="${x.no}">${face(HEROES[x.hero] ? x.hero : '')}<span><b>${esc(x.nick || '无名街坊')}</b><small>${ROLES[x.role].n}${x.title ? `，${esc(x.title)}` : ''}</small></span></button>`).join('')}</div>`; for (const e of b.querySelectorAll('button')) e.onclick = () => k.seat(+e.dataset.no); }
function heroPop(id) {
  const h = D.totals.heroes[id] || {g: 0, w: 0, s: 0}, H = HEROES[id], l = mine(id);
  open(`<div class="lf-dh">${thumb(id, 'pic')}<div><h3>${H.n}</h3><small>${H.title}，${H.fac}</small>${k.hero ? `<button class="lf-link" data-full="${id}">看角色牌</button>` : ''}</div></div>${fact([['场次', h.g], ['获胜', h.w], ['胜率', pct(h.w, h.g), 'c'], ['平均评分', h.g ? (h.s / h.g).toFixed(1) : '—']])}<h4>${H.n}的成就 ${l.filter(a => D.achv[a.id]).length} / ${l.length}</h4>${badges(l)}`, 'hero');
}
/* 名字和头像 */
function mePop() {
  const H = heroes(D), cur = myFace(D); let f = D.me.face || cur; const p = open(`<h3>名字和头像</h3><label class="lf-in"><span>名字</span><input maxlength="12" value="${esc(D.me.nick)}" placeholder="最多 12 个字" autocomplete="off"></label><h4>头像<small>用过的角色都能当头像</small></h4>${H.length ? `<div class="lf-pick">${H.map(h => `<button data-v="${h.id}" aria-label="${HEROES[h.id].n}" aria-pressed="${h.id === f}">${face(h.id)}</button>`).join('')}</div>` : '<p class="lf-sub">打完第一局就有了。</p>'}<p class="lf-err" role="alert"></p><div class="lf-row"><button data-x>取消</button><button class="ok" data-ok>保存</button></div>`, 'me');
  for (const b of p.querySelectorAll('[data-v]')) b.onclick = () => { f = b.dataset.v; for (const x of p.querySelectorAll('[data-v]')) x.setAttribute('aria-pressed', x === b); };
  const go = () => act(p, () => k.me({nick: C.nick(p.querySelector('input').value), face: f})); p.querySelector('[data-x]').onclick = shut; p.querySelector('[data-ok]').onclick = go; p.querySelector('input').onkeydown = e => { if (e.key === 'Enter') go(); };
}
/* 做一件要存的事：成了就重画，没成把原因写在弹层里 */
async function act(p, f) { const e = p?.querySelector('.lf-err'); try { await f(); if (p && p !== pop) return; shut(); draw(); } catch (x) { if (e) e.textContent = x.message; else tell(x.message); } }
const tell = s => open(`<h3>没有成功</h3><p>${esc(s)}</p>`);

/* ---------- 导出和导入，只有单人版有 ---------- */
function outPop() {
  const p = open(`<h3>导出存档</h3><p>战绩、金币、成就和称号都在里面。换设备或清理浏览器之前先导出一份，以后导入就能接着玩。</p><div class="lf-two"><button class="ok" data-f>${k.ic('save')}存成文件</button><button data-code>${k.ic('hand')}复制导出码</button></div><p class="lf-sub" role="status">${k.save.at() ? `上次导出：${when(k.save.at(), true)}` : '还没导出过。'}文件存不下来的手机，用导出码，贴到备忘录里。</p><textarea readonly rows="4" aria-label="导出码" hidden></textarea>`, 'save'), say = s => { p.querySelector('.lf-sub').textContent = s; };
  p.querySelector('[data-f]').onclick = () => { say(`已存成 ${k.save.file()}，在浏览器的下载里。没有看到文件的话，用导出码。`); refresh(); };
  p.querySelector('[data-code]').onclick = async () => { const s = await k.save.code(), t = p.querySelector('textarea'); t.value = s; t.hidden = false; let ok = true; try { await navigator.clipboard.writeText(s); } catch { ok = false; t.select(); try { ok = document.execCommand('copy'); } catch { /* 让玩家自己复制 */ } } say(ok ? `已复制，共 ${s.length} 个字符，要整段保存。` : '没能自动复制，长按下面这段全选复制。'); refresh(); };
}
const refresh = () => { const s = $('life').querySelector('.lf-who small:last-child'); if (s && view === 'main') s.textContent = under(); };
function inPop(msg = '') {
  const old = k.save.old(), p = open(`<h3>导入存档</h3><p>导入会整份替换现在的战绩，不会合并。替换前自动备份现在这份，导错了能恢复。</p><div class="lf-two"><label class="lf-file">${k.ic('book')}选存档文件<input type="file" accept=".json,application/json,text/plain"></label></div><label class="lf-in"><span>或者贴导出码</span><textarea rows="3" spellcheck="false" autocomplete="off" placeholder="CDY 开头的一长串"></textarea></label><p class="lf-err" role="alert">${msg}</p><div class="lf-row">${old ? `<button data-old>恢复导入前的存档</button>` : ''}<button class="ok" data-go1>读取导出码</button></div>`, 'save'), err = p.querySelector('.lf-err');
  const read = async s => { err.textContent = ''; try { compare(await C.read(s)); } catch (e) { err.textContent = e.message; } };
  p.querySelector('[type=file]').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 8e6) { err.textContent = '这个文件太大，不是潮灯夜的存档'; return; } read(await f.text()); };
  p.querySelector('[data-go1]').onclick = () => read(p.querySelector('textarea').value); if (old) p.querySelector('[data-old]').onclick = () => compare({at: old.at, data: old.data}, true);
}
function compare(x, back) {
  const A = D, B = x.data, N = d => C.list('solo').filter(a => d.achv[a.id]).length, row = (n, f) => `<tr><th>${n}</th><td>${f(A)}</td><td>${f(B)}</td></tr>`, less = B.totals.n < A.totals.n;
  const p = open(`<h3>${back ? '恢复导入前的存档？' : '用这份存档替换？'}</h3><table class="lf-cmp"><thead><tr><th></th><th>现在的</th><th>${back ? '备份' : '要导入的'}</th></tr></thead><tbody>${row('名字', d => esc(d.me.nick) || '没取名')}${row('场次', d => num(d.totals.n))}${row('获胜', d => num(d.totals.w))}${row('金币', d => num(d.wallet.coins))}${row('成就', N)}${row('最近一局', d => d.games.length ? when(d.games[d.games.length - 1].at, true) : '—')}</tbody></table>${less ? '<p class="lf-warn">要换上的这份场次更少，确认没有选错。</p>' : ''}<p class="lf-sub">${x.at ? `这份存于${when(x.at, true)}。` : ''}现在的会自动备份，随时能在“导入”里恢复。</p><p class="lf-err" role="alert"></p><div class="lf-row"><button data-x>取消</button><button class="ok" data-ok>${back ? '恢复' : '替换'}</button></div>`, 'save');
  p.querySelector('[data-x]').onclick = shut; p.querySelector('[data-ok]').onclick = () => act(p, () => k.save.swap(B)).then(() => { if (pop) return; open(`<h3>${back ? '已经恢复' : '已经换好'}</h3><p>现在是 ${num(D.totals.n)} 局、${num(D.wallet.coins)} 金币的这份。换下来的那份留着备份，要换回去，点“导入存档”里的“恢复导入前的存档”。</p><div class="lf-row"><button class="ok" data-x>好</button></div>`); pop.querySelector('[data-x]').onclick = shut; });
}

/* ---------- 画和点 ---------- */
const PAGE = {main, heroes: heroPage, wall};
function draw(keep = true) { const b = $('life'), y = b.scrollTop; shut(); D = k.data(); b.dataset.view = view; b.innerHTML = PAGE[view](); b.scrollTop = keep ? y : 0; wire(b); }
const goTo = v => { if (v === 'out') { stop(); k.back(); return; } view = v; if (v === 'wall') pick = ''; draw(false); $('life').querySelector('.lf-back').focus({preventScroll: true}); }, phone = () => matchMedia('(max-width:900px)').matches;
function wire(b) {
  const on = (s, f) => { for (const e of b.querySelectorAll(`[data-${s}]`)) e.onclick = () => f(e.dataset[s], e); };
  on('go', goTo); on('n', v => { size = +v; draw(); }); on('sort', v => { sort = v; draw(); }); on('t', v => { tab = v; draw(); }); on('hero', heroPop); on('g', v => gamePop(D.games.slice(-10).reverse()[v])); on('full', id => { const x = k.hero; shut(); x(id); });
  on('a', v => ({me: mePop, out: outPop, in: inPop, more: () => { full = true; draw(); }, ...k.acts})[v]?.()); on('w', v => act(null, () => k.wear(v === D.title ? '' : v)));
  on('c', id => { if (view !== 'wall') { view = 'wall'; pick = id; tab = 'all'; draw(false); } else { pick = id; const inPopup = !!pop; draw(); if (!inPopup && !phone()) return; } if (phone() || !$('life').querySelector('.lf-det')) open(detail(C.by(id)), 'det'); });
}
const esc1 = e => { if (e.key !== 'Escape' || $('life').hidden || !$('modal').hidden) return; if (pop) shut(); else goTo(view === 'main' ? 'out' : 'main'); };
function stop() { shut(); document.removeEventListener('keydown', esc1); $('life').innerHTML = ''; }
/* 结算页上的收获：这局得的金币、破的纪录、新成就。b 是 CD.CAREER.add 的返回 */
const gain = b => `<div class="rc-gain"><span class="c">${COIN}<b>+${b.coins}</b><small>${b.lines.map(([w, n]) => `${WHY[w]} ${n}`).join('，')}</small></span>${b.news.filter(([x]) => REC[x]).map(([x, v]) => `<span>新纪录<b>${REC[x][0]} ${REC[x][1](v)}</b></span>`).join('')}${b.got.map(C.by).filter(Boolean).map(a => `<span class="a"><i>${icon(a)}</i><b>${a.n}</b><small>${a.title ? `称号「${a.title}」，` : ''}+${a.coin} 金币</small></span>`).join('')}</div>`;
CD.LIFE = {gain, COIN, icon, badge, note, REC, open(x) { k = x; view = x.view || 'main'; full = false; tab = 'all'; pick = ''; size = [8, 5].map(n => [n, Object.values(x.data().totals.roles[n] || {}).reduce((a, r) => a + r[0], 0)]).sort((a, b) => b[1] - a[1])[0][0]; document.removeEventListener('keydown', esc1); document.addEventListener('keydown', esc1); draw(false); }, pop: open, shut, bare(x) { k = x; $('life').innerHTML = ''; $('life').dataset.view = ''; }, redraw: () => { if (k && !$('life').hidden) draw(); }, stop};
})();
