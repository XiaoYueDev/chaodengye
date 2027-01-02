(function () {
'use strict';
const CD = window.CD, {KINDS, ROLES, HEROES, HERO_IDS, ART, AUDIO: SND, SPEECH: VO, SUITS, num} = CD, $ = id => document.getElementById(id);
const store = {get(k, d) { try { return JSON.parse(localStorage.getItem('cdy-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('cdy-' + k, JSON.stringify(v)); } catch (e) { /* 无痕模式下不保存 */ } }};
const opt = store.get('opt', {n: 8, hard: '', role: '', speed: 1, sound: true}); SND.set(opt.sound); for (const [k, v] of [['music', .7], ['fx', .7], ['voice', .8]]) SND.level(k, opt[k] ?? v);
/* 单人版的生涯存档（js/career.js）。rec 是旧版只记场次的那份，头一回打开时并进来，旧的留着不动。读不懂的存档另存一份，不直接盖掉 */
const CR = CD.CAREER, loadLife = () => { const s = store.get('save', null), D = s && CR.clean(s); if (D) return D; if (s) store.set('save-bad', s); const N = CR.fresh(); CR.adopt(N, store.get('rec', null)); store.set('save', N); return N; };
let life = loadLife(); const keepLife = D => { life = D; store.set('save', D); };
/* 一局打完当场记下，离开得再快也不丢。先重新读一遍存档：别的标签页可能也在玩 */
function book(g) { if (g.booked || g.over.side === 'none') return; life = loadLife(); const r = CR.record(g, me.i, {mode: 'solo', llm: !!g.llm}); g.booked = {...CR.add(life, r), r}; keepLife(life); }
const SPEED = [['慢速', 1.5], ['中速', 1], ['快速', .4]], rate = () => net ? (rush ? .15 : .92) : SPEED[opt.speed][1]; // 联机时大家同速，比服务器略快一点，才不会越落越远
let G = null, me = null, req = null, sel = null, seats = [], auto = false, skipAll = false, guess = {}, tagged = new Set(), net = null, rush = false; /* tagged：已经自动标过“熄”的座位；net：联机时由 online.js 挂上，单人时为空；rush：画面落后了，快进追上 */ const mute = new WeakSet(); /* 点过“这张锦囊不再问”的那几轮拨雾询问 */
const FAC = CD.FAC, natIcon = c => c.nat ? `<em class="nat ${c.nat}">${CD.NAT[c.nat]}</em>` : c.gift ? '<em class="nat G">赠</em>' : '';
const RCOL = {keeper: '#a97a18', guard: '#2f8a69', snuff: '#b23a22', loner: '#6a5796'};
/* 小图标：线条，跟着文字颜色走 */
const IP = {save: 'M12 4v11M7 10.5l5 5 5-5M5 20h14', back: 'M15 5l-7 7 7 7', edit: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4', medal: 'M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8.5 10L5 3h5l2 4 2-4h5l-3.5 7M12 12.5v5', on: 'M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11', off: 'M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5', sun: 'M3 18h18M6 18a6 6 0 0 1 12 0M12 4v4M4.5 8.5l2.5 2.5M19.5 8.5L17 11', moon: 'M19 15A8 8 0 1 1 10 4a6.5 6.5 0 0 0 9 11z', map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', book: 'M12 6c-2-1.6-5-2-9-2v14c4 0 7 .4 9 2 2-1.6 5-2 9-2V4c-4 0-7 .4-9 2zM12 6v14', hp: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', hand: 'M9 4h9a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 7v13h10', range: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 1v6M12 17v6M1 12h6M17 12h6', dist: 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', round: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2', ppl: 'M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5.5a3 3 0 0 1 0 6M18 14.5c2.3.8 3.5 2.7 3.5 5.5', skill: 'M12 3l2.6 5.8 6.4.7-4.8 4.2 1.4 6.3L12 16.8 6.4 20l1.4-6.3L3 9.5l6.4-.7z', mark: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01', sword: 'M20 4L9 15M20 4h-4l-8 8M20 4v4l-8 8M5 12l7 7M8 16l-4 4', out: 'M4 11a8 8 0 1 1 16 0c0 2.6-1.2 4.2-3 5v4H7v-4c-1.8-.8-3-2.4-3-5zM9 10v2M15 10v2M12 17v3', flip: 'M4 9a8 8 0 0 1 14-3l2 2M20 3v5h-5M20 15a8 8 0 0 1-14 3l-2-2M4 21v-5h5', bolt: 'M13 2L5 13h6l-1 9 8-12h-6z', draw: 'M12 3v11M7 9.5l5 5 5-5M4 20h16', play: 'M12 21V9M7 13.5l5-5 5 5M4 4h16', drop: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', tap: 'M6 3l12 10h-6l3 7-3 1-3-7-3 3z', dice: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01', find: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21', key: 'M3 6h18v12H3zM7 10h.01M12 10h.01M17 10h.01M8 14h8', chat: 'M4 5h16v11h-9l-5 4v-4H4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01', ok: 'M4 12l5 6L20 6', no: 'M5 5l14 14M19 5L5 19', replay: 'M4 5v5h5M4.6 10A8.2 8.2 0 1 1 4 14M12 8v4.5l3 2'};
const ic = k => `<svg class="ic i-${k}" viewBox="0 0 24 24" aria-hidden="true"><path d="${IP[k]}"/></svg>`;
const mark = (k, x = '') => `<span class="mk ${x}">${ART.mark(k)}</span>`, 
  facOf = p => p.v?.fac || hd(p).fac, /* 现在的势力，有的角色会变 */ hd = p => p.veil && (p === me || G && G.over) ? p.veil : p.h, /* 隐匿的角色登场前，只有自己看得到真身 */ fc = p => `<span class="fc" style="--f:${FAC[facOf(p)]}">${ART.face(hd(p).id)}</span>`;
/* 势力小印：说明气泡里人人都有；台面头像上只给会换势力的人，换了就弹一下 */
const seal = f => `<i class="fz" style="--f:${FAC[f]}">${f}</i>`, shifts = p => p.alive && p.sk.some(k => k.fac), asleep = (p, k) => k.fac && k.fac !== facOf(p);
/* 身份目标画成图：打叉的是要击倒的，打勾的是要保住的 */
const goal = k => { const g = (r, t, x) => `<span class="g1 ${x}">${r ? mark(r) : `<span class="mk">${ic('ppl')}</span>`}<i>${ic(x)}</i><b>${t}</b></span>`, K = r => ROLES[r].n; return `<div class="goal">${{keeper: g('snuff', K('snuff'), 'no') + g('loner', K('loner'), 'no'), guard: g('keeper', K('keeper'), 'ok'), snuff: g('keeper', K('keeper'), 'no'), loner: g('', '先是其他人', 'no') + '<em>→</em>' + g('keeper', '最后掌灯人', 'no')}[k]}</div>`; };
/* 通用弹窗：左图右文 */
const say = (pic, title, body, row = X) => `<div class="dlg">${mark(pic, 'big')}<div><h2>${title}</h2>${body}</div></div>${row}`;
const stats = l => `<div class="sts">${l.filter(Boolean).map(([k, n, v]) => `<span>${ic(k)}${n}<b>${v}</b></span>`).join('')}</div>`;
const cardHTML = (c, x = '', tag = 'div', at = '') => `<${tag} class="card ${KINDS[c.k].type} ${x}" data-k="${c.k}" ${at}>${c.ghost ? '' : `<span class="c1 s${c.s}"><b>${CD.rank(c.h)}</b><i>${SUITS[c.s]}</i></span>`}${natIcon(c)}${ART.icon(c.k)}<span class="cn">${KINDS[c.k].n}</span></${tag}>`;
/* 角色牌：职业字与体力在左上，称号和名字竖排，下方半透明技能框 */
const GEM = 'M13 6a5 5 0 1 0-6.5 4.8Q5.5 13 2 14.5 11 14 13 6z';
const gems = h => `<span class="gems">${Array.from({length: h.max || h.hp}, (_, i) => `<svg viewBox="0 0 15 16" class="${i < h.hp ? '' : 'off'}"><path d="${GEM}"/></svg>`).join('')}</span>`;
const faceHTML = h => `<span class="fac">${h.fac}</span>${gems(h)}<span class="side"><i>${h.title}</i><b>${h.n}</b></span>`;
/* 技能文字：技能类别和分支名加粗，选项各占一行 */
/* 正在结算的延时锦囊刚放进 p 的判定区。视为使用的没有实体牌，判定区里是一张虚拟牌 */
const laid = p => !!now && p.judge.some(j => now.c && j.c === now.c || j.c.ghost && now.k === CD.jk(j) && now.ts?.includes(p));
const skHTML = d => d.split('\n').map(t => `<p${/^[①②③]/.test(t) ? ' class="op"' : ''}>${t.replace(/^(掌灯技，锁定技|掌灯技|锁定技|限定技|使命技|转换技|隐匿技|觉醒技|宗族技|升级技|[战刺法射辅坦]势力技|蓄力技(（\d\/\d）)?)|成功：|失败：|弦月：|赤月：|^背水：|^平衡：|^[红黑]色：|^[阳阴火水风]：|^[12]级：|^第[一二]张：|^第三张及以后：|^远程：|^近战：|剑为攻：|剑为盾：|万剑归一：|[≥＝]\d(?=：)/g, '<strong>$&</strong>').replace(/^(<strong>升级技<\/strong>，)(1级：)/, '$1<strong>$2</strong>').replace(/([，；])([阳阴]：)/g, '$1<strong>$2</strong>').replace(/^([①②③])((?:[零一两]项|基本牌|锦囊牌|装备牌)：)/, '$1<strong>$2</strong>')}</p>`).join('');
const textLen = h => h.skills.reduce((n, s) => n + s.d.length + 12 + 12 * (s.d.split('\n').length - 1), 0);
/* own：现在有的技能；fac：现在的势力，别的势力的技能变淡 */
const heroCard = (h, own, fac) => `<div class="hcard${textLen(h) > 225 ? ' dense' : ''}${textLen(h) > 330 ? ' packed' : ''}${textLen(h) > 440 ? ' jam' : ''}" style="--f:${FAC[fac || h.fac]}">${ART.full(h.id)}${faceHTML(fac ? {...h, fac} : h)}<div class="txt">${h.skills.map(s => `<div class="sk${own && !own.includes(s) ? s.tag === '掌灯技' ? ' idle' : ' lost' : fac && s.fac && s.fac !== fac ? ' idle' : ''}"><b>${s.n}</b>${skHTML(s.d)}</div>`).join('')}<q>${h.line}</q><hr><footer><span>潮灯夜 · 原创 DIY</span><span>cdy-${h.no}</span></footer></div></div>`;
/* 故事面：和角色牌一样大，下方的技能换成来历。pin 表示地名可以点，去看那个地方 */
const HEART = {keeper: 1, snuff: 1, loner: 1}, heartIc = k => HEART[k] ? mark(k) : '<span class="mk q">?</span>';
/* 故事文字（world.js）会越写越长，首页载完才取。字符串里的 \\n 是分段 */
let PLACES, HEARTS, LORE, TALES, loreP = null;
const lore = () => loreP ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = $('lore').href; s.onload = () => { ({PLACES, HEARTS, LORE, TALES} = CD); ok(); }; s.onerror = () => { loreP = null; no(new Error('故事没取到')); }; document.head.append(s); });
const paras = s => s.split('\n').filter(Boolean).map(x => /^【|｜/.test(x) ? `<p class="v">${x.replace(/｜/g, '<br>')}</p>` : `<p>${x}</p>`).join(''); // ｜是段内换行（分行的诗、卷宗里的条目），这种段落不缩进
/* 卡面上只放得下一小段：长的截断，点“读全文”看完整的 */
const brief = id => { const s = TALES[id].past, long = s.length > 125 || s.includes('\n'); return `<div class="sx${long ? ' cut6' : ''}">${s.replace(/[\n｜]/g, '')}</div>${long ? '<button class="more">读全文</button>' : ''}`; };
const taleRows = (h, pin) => { const T = TALES[h.id], P = PLACES[T.at], [m, say] = HEARTS[T.heart], at = `<img src="${ART.src('w-' + P.art)}" alt=""><span><em>住在</em><b>${P.n}</b></span>`; return `<div class="tr">${pin ? `<button class="at" data-at="${T.at}" aria-label="去看${P.n}">${at}</button>` : `<div class="at">${at}</div>`}<div class="at">${heartIc(m)}<span><em>平时的心思</em><b>${say}</b></span></div></div>`; };
const taleCard = (h, pin) => `<div class="hcard story" style="--f:${FAC[h.fac]}">${ART.full(h.id)}${faceHTML(h)}<div class="txt"><q>${h.line}</q>${brief(h.id)}${taleRows(h, pin)}</div></div>`;
/* 两端对齐：自己断行，挑各行最匀的断法，再把每行的富余摊到字间。各浏览器结果一致，字距不会忽大忽小 */
const HEADNO = /[，。；：、！？）】”〗]/, TAILNO = /[【（“〖]/, ASCII = /[\w+\-/]/;
function justify() {
  for (const p of document.querySelectorAll('.hcard .sk p:not(.set)')) {
    if (!p.offsetWidth) continue; const cs = getComputedStyle(p), em = parseFloat(cs.fontSize), op = p.classList.contains('op'), W = p.clientWidth - parseFloat(cs.paddingLeft), R = document.createRange(), C = []; p.style.whiteSpace = 'nowrap'; // 量字宽时先不换行，否则行尾的字会量错
    for (const n of [...p.childNodes]) { const t = n.nodeType === 3 ? n : n.firstChild; for (let i = 0; i < t.data.length; i++) { R.setStart(t, i); R.setEnd(t, i + 1); C.push([t.data[i], n.nodeName === 'STRONG', R.getBoundingClientRect().width]); } }
    p.style.whiteSpace = ''; const N = C.length, sum = [0], wide = c => c[2] > em * .9;
    for (let i = 0; i < N - 1; i++) { const [a, b] = [C[i], C[i + 1]]; if (wide(a) && wide(b) && (HEADNO.test(a[0]) ? HEADNO.test(b[0]) || TAILNO.test(b[0]) : TAILNO.test(a[0]) && TAILNO.test(b[0]))) a[3] = em / 2; } // 两个标点挨着时收掉半格
    for (const c of C) sum.push(sum[sum.length - 1] + c[2] - (c[3] || 0)); const hl = i => TAILNO.test(C[i][0]) && wide(C[i]) ? em / 2 : 0, hr = i => HEADNO.test(C[i][0]) && wide(C[i]) && !C[i][3] ? em / 2 : 0;
    const cut = i => i === N || !(HEADNO.test(C[i][0]) || TAILNO.test(C[i - 1][0]) || (ASCII.test(C[i][0]) && ASCII.test(C[i - 1][0]))), best = Array(N + 1).fill(null); best[N] = [0, N];
    for (let i = N - 1; i >= 0; i--) for (let j = i + 1; j <= N; j++) { if (!cut(j) || !best[j]) continue; const w = W + (op && !i ? em * 1.1 : 0) - (sum[j] - sum[i] - hl(i) - (j < N ? hr(j - 1) : 0)), k = w / Math.max(1, j - i - 1) / em; if (k < -.045) break; // 每个字最多挤掉半成
      const c = (j < N ? k * k * 1e4 * (k < 0 ? 3 : 1) : j - i < 3 ? 60 : Math.max(0, -k) ** 2 * 3e4) + best[j][0]; if (!best[i] || c < best[i][0]) best[i] = [c, j, j < N ? k : Math.min(0, k)]; }
    if (!best[0]) continue; let h = ''; for (let i = 0; i < N; i = best[i][1]) { const [, j, k] = best[i]; h += `<span style="letter-spacing:${k.toFixed(4)}em${hl(i) ? ';margin-left:-.5em' : ''}">${C.slice(i, j).map(c => { const t = c[3] ? `<i style="letter-spacing:${(k - .5).toFixed(4)}em">${c[0]}</i>` : c[0]; return c[1] ? `<strong>${t}</strong>` : t; }).join('').replace(/<\/strong><strong>/g, '')}</span>`; }
    p.classList.add('set'); p.innerHTML = h;
  }
}
const TUNE = {home: 'main', world: 'main', lobby: 'main', life: 'main', pick: 'heroes'}; // 哪一页放哪首歌；对局里的配乐由 js/battle.js 按局势换
const VERSE = 16.2; // 《同上灯楼》第 18 秒开口唱。选将时间短，跳过前奏，从开口前一小节放起
const show = id => { CD.RECAP?.stop(); CD.GRAND.stop(); CD.SWORD.stop(); CD.PORRIDGE.stop(); CD.SHIELD.stop(); CD.HAT.stop(); CD.DRUM.stop(); CD.PROPS.stop(); CD.ROPE.stop(); SND.song(TUNE[id] || '', id === 'pick' && !all && $('pick').hidden ? VERSE : null); document.body.classList.toggle('play', id !== 'home'); document.body.classList.toggle('tall', id === 'game' || id === 'lobby' || (id === 'pick' && !all)); /* tall：手机要竖着用的页面 */ for (const s of ['home', 'pick', 'world', 'lobby', 'life', 'game']) $(s).hidden = s !== id; };
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- 首页与选角色 ---------- */
$('scene').innerHTML = `<div>${ART.scene()}<i></i><i></i><i></i></div>`;
/* 首页先出来，再在空闲时备好后面要用的图；离开屏幕的角色图滚到才取 */
for (const [id, k] of [['btnRules', 'book'], ['btnWorld', 'map'], ['btnHeroes', 'ppl'], ['btnCards', 'hand'], ['btnLife2', 'medal']]) $(id).insertAdjacentHTML('afterbegin', ic(k));
/* 首页的五张角色牌：每次打开随机五名，职业尽量不同。中间一张是主角，过几秒换下一位；点两边的换到中间，点中间的看完整角色牌 */
let fanAt = 0, fanT = 0;
function fan() {
  const l = HERO_IDS.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; }
  const one = l.filter((x, i) => l.findIndex(y => HEROES[y].fac === HEROES[x].fac) === i), five = [...one, ...l.filter(x => !one.includes(x))].slice(0, 5); // 先每个职业各一名
  $('fan').innerHTML = five.map(id => `<button class="fcard" data-id="${id}" style="--f:${FAC[HEROES[id].fac]}"><img src="${ART.src('h-' + id)}" alt="">${faceHTML(HEROES[id])}<q>${HEROES[id].line}</q></button>`).join('');
  const F = $('fan'), n = five.length; let x0 = null, slid = false;
  [...F.children].forEach((b, i) => { b.onclick = () => { if (slid) { slid = false; return; } if (i !== fanAt) { turn(i); return; } sel1 = b.dataset.id; fac = word = $('find').value = ''; browse(); }; });
  /* 整张立绘比较大，轮到中间才取；下一位的提前取好 */
  const big = b => { if (b.dataset.big) return; b.dataset.big = 1; const m = new Image(); m.alt = ''; m.className = 'big'; m.onload = () => b.firstChild.after(m); m.src = ART.src('f-' + b.dataset.id); };
  const turn = k => { fanAt = (k + n) % n; [...F.children].forEach((b, i) => { const d = (i - fanAt + n + 2) % n - 2, h = HEROES[b.dataset.id]; b.style.setProperty('--i', d); b.style.setProperty('--k', Math.abs(d)); b.classList.toggle('on', !d); b.inert = Math.abs(d) > 1; b.setAttribute('aria-label', d ? `换成${h.n}` : `看${h.n}的角色牌`); }); big(F.children[fanAt]); wait(900).then(() => big(F.children[(fanAt + 1) % n])); clearInterval(fanT); fanT = setInterval(() => { if (!$('home').hidden && !document.hidden && !F.matches(':hover, :focus-within') && !matchMedia('(prefers-reduced-motion:reduce)').matches) turn(fanAt + 1); }, 6000); };
  F.onpointerdown = e => { x0 = e.clientX; slid = false; }; F.onpointercancel = () => { x0 = null; };
  F.onpointerup = e => { const dx = x0 === null ? 0 : e.clientX - x0; x0 = null; if (Math.abs(dx) > 30) { slid = true; turn(fanAt + (dx < 0 ? 1 : -1)); setTimeout(() => { slid = false; }, 60); } };
  turn(0);
}
/* 第一次点按就开始放歌，点哪里都算 */
for (const t of ['pointerup', 'keydown']) document.addEventListener(t, () => { if (opt.sound) SND.init(); }, {once: true, passive: true});
addEventListener('load', () => {
  wait(1200).then(SND.greet);
  wait(1200).then(lore).catch(() => {}); wait(2000).then(SND.load).catch(() => {});
  for (const b of $('optR').children) b.firstChild.innerHTML = b.dataset.v ? ART.mark(b.dataset.v) : ic('dice'); fan();
  ART.load([...HERO_IDS.slice(0, 24).map(id => 'h-' + id), 'cards', 'marks', 'back']);
  if ('serviceWorker' in navigator && location.hostname.endsWith('.github.io')) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(async () => { // 头一回打开时，把已经下载的也存起来
    await wait(4000); const c = await caches.open('cdy'), l = [...new Set(performance.getEntriesByType('resource').map(e => e.name))].filter(u => u.startsWith(location.origin) && u.includes('?v=')); for (const u of l) if (!await c.match(u)) await c.add(u).catch(() => {});
  }).catch(() => {});
});
/* 选身份时，下面一行直接写出这个身份要做什么 */
const aim = r => { $('aim').innerHTML = r ? `<b>${ROLES[r].n}</b>${ROLES[r].goal}` : '<b>随机</b>开局发一个身份，只有掌灯人公开'; };
function home() {
  VO.stop();
  show('home'); sky(0); const {w, n} = life.totals; $('btnLife').innerHTML = `${ic('medal')}<span>生涯</span>${n ? `<small>${n} 局 ${w} 胜</small><b>${life.wallet.coins}</b><small>金币</small>` : ''}`; $('btnRules').classList.toggle('new', !n); setBtns();
  for (const [id, k] of [['optN', 'n'], ['optH', 'hard'], ['optR', 'role']]) for (const b of $(id).children) { const v = k === 'n' ? +b.dataset.v : b.dataset.v; b.className = v === opt[k] ? 'on' : ''; b.setAttribute('aria-pressed', v === opt[k]); b.onclick = () => { opt[k] = v; store.set('opt', opt); home(); };
    if (k === 'role') { b.lastChild.textContent = v ? `${CD.SETUPS[opt.n].filter(x => x === v).length} 名` : '都可能'; b.onpointerenter = e => { if (e.pointerType === 'mouse') aim(v); }; b.onpointerleave = () => aim(opt.role); } }
  aim(opt.role);
}
/* 选将：先发身份，再从候选里选一名（规则在 engine.js 的 CD.draft）。候选排成一排竖条，点谁谁展开成整张角色牌；手机上候选在上、技能在下。
   deals 记着还没开打的发牌，返回再进来还是同一批，不能靠反复进出换候选 */
const deals = {}; let deal = null, sel1 = '', all = false, side = 'card'; // all：正在看全部角色，不是选将
const NUM = ['', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十']; let best = null; // best：这次选将建议的角色（CD.advise）
function draft() {
  const key = opt.n + opt.role, fresh = !deals[key];
  if (fresh) { const roles = CD.SETUPS[opt.n].slice(); for (let i = roles.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [roles[i], roles[j]] = [roles[j], roles[i]]; } if (opt.role) { const i = roles.indexOf(opt.role); [roles[0], roles[i]] = [roles[i], roles[0]]; }
    const d = deals[key] = CD.draft(roles); d.key = key; d.at = d.no(0); if (d.lord) d.auto(0); }
  deal = window.__draft = deals[key]; all = false; pickPage(fresh);
}
function pickPage(fresh) {
  const role = deal.roles[0], n = deal.opts[0].length, K0 = HEROES[deal.heroes[deal.lord]] || (deal.heroes[deal.lord] ? CD.VEIL : null), K = K0 && role !== 'keeper' && K0.skills.some(s => s.tag === '隐匿技') ? CD.VEIL : K0; best = CD.advise(role, deal.at, deal.opts[0], opt.n); sel1 = deal.opts[0].includes(sel1) ? sel1 : best.id;
  show('pick'); $('pick').className = 'screen few' + (role === 'keeper' ? ' chief' : ''); $('pickT').textContent = `从${NUM[n]}名里选一名`; $('setup').textContent = (opt.n === 8 ? '八人局' : '五人局') + (!deal.net && opt.hard ? '，困难' : ''); ART.load(deal.opts[0].map(id => 'f-' + id));
  $('lead').innerHTML = `<div data-ro="${role}">${mark(role)}<p>你是<b>${ROLES[role].n}</b></p></div>` + (K ? `<div data-h="${K.id}"><span class="fc" style="--f:${FAC[K.fac]}">${ART.face(K.id)}</span><p>掌灯人选了<b>${K.n}</b></p></div>` : '') + seatRow(deal.at, opt.n);
  leadAt(); grid(); info(); VO.ready(deal.opts[0]); if (fresh) { reveal(role, n); VO.say(['n/open', 'n/role-' + role]); }
}
/* 选人时，身份不是掌灯人就用不了「掌灯技」，那几行变淡 */
const noUse = k => !all && deal && deal.roles[0] !== 'keeper' && k.tag === '掌灯技' ? ' class="noUse" title="只有掌灯人能用"' : '';
/* 座次：按行动顺序排成一排，头一个是掌灯人，自己那个亮起来。at 是自己的几号位 */
const seatRow = (at, n) => `<div class="no" data-no="${at}"><p>你是<b>${at} 号位</b></p><span class="nos" aria-hidden="true">${Array.from({length: n}, (_, i) => `<i class="${i + 1 === at ? 'on' : ''}">${i ? i + 1 : mark('keeper')}</i>`).join('')}</span></div>`;
function reveal(role, n) {
  const R = ROLES[role], k = role === 'keeper', cnt = {}; for (const r of deal.roles) cnt[r] = (cnt[r] || 0) + 1; const hint = (i, t) => `<p class="hint">${ic(i)}<span>${t}</span></p>`;
  modal(`<div class="rv" style="--c:${RCOL[role]}"><div class="rvp">${mark(role, 'huge')}</div><div class="rvb"><em>你的身份，坐 <b>${deal.at} 号位</b></em><h2>${R.n}</h2><p class="lead">${R.goal}。</p>${goal(role)}${life.totals.n ? '' : hint('ppl', k ? `你先从${NUM[n]}名角色里选一名，其中${NUM[CD.LORDS().length] || CD.LORDS().length}名有掌灯技。选完亮出，其他人再各从五名里选。` : `掌灯人已经选好角色并亮出。轮到你从${NUM[n]}名里选一名。`)}${!life.totals.n && opt.n === 8 ? hint('skill', `${k ? '开局你' : '掌灯人开局'}可以「明察」一名角色：看其是不是熄灯客，所有人都能看到结果。`) : ''}${life.totals.n ? '' : hint('eye', k ? '你的身份公开，由你先行动。其他人的身份要靠猜。' : '其他人的身份你不知道，他们也不知道你的。')}<div class="cnt">${Object.keys(ROLES).map(r => `<span class="${r === role ? 'on' : ''}">${mark(r)}${ROLES[r].n}<b>${cnt[r]}</b></span>`).join('')}</div><div class="row"><button class="ok" id="goo">去选角色</button></div></div></div>`, 'reveal', null);
  $('goo').onclick = close; $('goo').focus({preventScroll: true});
}
/* 全部角色：按职业筛，或搜名字、技能 */
let fac = '', word = '';
const FACS = Object.keys(FAC).filter(f => HERO_IDS.some(id => HEROES[id].fac === f)), hits = () => all ? HERO_IDS.filter(id => { const h = HEROES[id]; return (!fac || h.fac === fac) && (!word || (h.n + h.title + h.skills.map(s => s.n + s.d).join('')).includes(word)); }) : deal.opts[0];
function browse() {
  all = true; show('pick'); $('pick').className = 'screen lib'; if (!HEROES[sel1]) sel1 = HERO_IDS[0]; $('pickT').textContent = '全部角色'; $('setup').innerHTML = `${HERO_IDS.length} 名<button id="btnParade">看展览</button>`; $('btnParade').onclick = parade;
  $('facs').innerHTML = ['', ...FACS].map(f => `<button data-f="${f}" class="${f === fac ? 'on' : ''}" aria-pressed="${f === fac}"${f ? ` style="--f:${FAC[f]}"` : ''}>${f ? `<b>${f}</b>` : '全部'}<em>${f ? HERO_IDS.filter(id => HEROES[id].fac === f).length : HERO_IDS.length}</em></button>`).join('');
  for (const b of $('facs').children) b.onclick = () => { fac = b.dataset.f; browse(); }; grid(); info();
}
/* 人物展览：先放展览，点空白处退出，下面就是角色列表。内容在 show.js，点进来才取 */
let paradeP = null, paradeOff = false;
const soon = h => `<span class="soon" style="background-image:url(${ART.src('w-' + PLACES[h.at].art)})"><b>待加入游戏</b></span>`; // 还没做进游戏的人，立绘的位置
const paraded = () => paradeP ||= Promise.all([lore(), new Promise((ok, no) => { const s = document.createElement('script'); s.src = $('parade-js').href; s.onload = ok; s.onerror = no; document.head.append(s); })]).catch(e => { paradeP = null; throw e; });
addEventListener('load', () => setTimeout(() => paraded().catch(() => {}), 1500)); // 首页载完，趁空闲先取好文字，点进来不用等
function parade() {
  const box = $('parade'); SND.init(); paradeOff = false; box.innerHTML = `<i class="pbg" style="background-image:url(${ART.src('bg')})"></i><div class="pname"><b>同上灯楼</b><span>潮灯夜 · 人物展览</span></div><p class="phint">点击画面空白处退出展览</p>`; /* 内容没取到之前先放片名 */ box.hidden = false; box.onclick = () => { paradeOff = true; box.hidden = true; };
  paraded().then(() => { if (!paradeOff) CD.SHOW.play(box, {HEROES, FAC, ART, SND, PLACES, soon, read: id => tale(id), reading: () => !$('modal').hidden}); }, () => { box.hidden = true; });
}
function grid() {
  $('heroes').className = all ? '' : 'strips'; if (!all) { strips(); return; }
  const l = hits(); $('heroes').innerHTML = (l.map(id => { const h = HEROES[id]; return `<button class="hero ${id === sel1 ? 'on' : ''}" data-id="${id}" aria-label="${h.n}" aria-pressed="${id === sel1}" style="--f:${FAC[h.fac]}">${ART.thumb(id)}${faceHTML(h)}</button>`; }).join('') || '<p class="none">没有符合的角色，换个字试试。</p>'); $('heroes').scrollTop = 0;
  for (const b of $('heroes').querySelectorAll('.hero')) b.onpointerenter = () => ART.load(['f-' + b.dataset.id]), b.onclick = () => { SND.init(); choose(b.dataset.id); SND.play('pick'); VO.enter(b.dataset.id); };
}
/* 身份和座次：电脑上在顶栏，手机上在候选上方 */
const thin = matchMedia('(max-width:820px)'), leadAt = () => { if (thin.matches) $('pick').querySelector('section').prepend($('lead')); else $('pickT').before($('lead')); }; thin.addEventListener('change', leadAt);
/* 选将的竖条。掌灯人那排分两组：带掌灯技的每局都在，另外几名随机 */
function strips() {
  const l = deal.opts[0], k = deal.roles[0] === 'keeper', m = k ? CD.LORDS().length : -1;
  $('heroes').innerHTML = l.map((id, i) => { const h = HEROES[id], gp = i === 0 && k ? '<span class="gp"><b>有掌灯技</b>每局都在</span>' : i === m ? '<span class="gp"><b>随机三名</b>每局不同</span>' : '';
    return `<button class="strip${k && i >= m ? ' rnd' : ''}${i === m ? ' g2' : ''}${id === sel1 ? ' on' : ''}" data-id="${id}" aria-label="${h.n}${id === best.id ? '，建议选' : ''}" style="--f:${FAC[h.fac]};--x:${ART.cx(id)}">${gp}<span class="win">${thin.matches ? '' : heroCard(h, h.skills.filter(s => !noUse(s)))}<img class="th" src="${ART.src('h-' + id)}" alt=""><span class="cov">${faceHTML(h)}<span class="sn">${h.skills.map(s => `<i class="${s.tag === '掌灯技' ? k ? 'lord' : 'off' : ''}">${s.n}</i>`).join('')}</span></span>${id === best.id ? '<em class="top">荐</em>' : ''}</span></button>`; }).join('');
  for (const b of $('heroes').children) b.onclick = () => { SND.init(); choose(b.dataset.id); SND.play('pick'); VO.enter(b.dataset.id); };
  $('heroes').scrollTop = 0; lit();
}
thin.addEventListener('change', () => { if (!all && deal && !$('pick').hidden) { strips(); justify(); } });
const lit = () => { for (const b of $('heroes').children) { const on = b.dataset.id === sel1; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } };
/* 选将时的两句话：建议选谁、为什么；掌灯人的掌灯技帮得上哪个势力 */
const advice = () => { const role = deal.roles[0], g = Math.round(best.gain); return `建议选<b>${HEROES[best.id].n}</b>，${opt.n === 8 && role !== 'keeper' ? `${deal.at} 号位${ROLES[role].n}` : `当${ROLES[role].n}`}胜率${g > 0 ? `比平均高 ${g} 个百分点` : "候选里最高"}`; };
function ally() {
  const K = deal.roles[0] !== 'keeper' && HEROES[deal.heroes[deal.lord]], s = K && !K.skills.some(x => x.tag === '隐匿技') && K.skills.find(x => x.tag === '掌灯技');
  return s ? `掌灯人的「${s.n}」只对<b class="fa" style="--f:${FAC[K.fac]}">${K.fac}</b>势力角色有效` : '';
}
function choose(id) { sel1 = id; if (!all) { lit(); info(); return; } for (const x of $('heroes').querySelectorAll('.hero')) { const on = x.dataset.id === id; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); if (on) { const b = $('heroes'), t = x.offsetTop - b.offsetTop; if (t < b.scrollTop || t + x.offsetHeight > b.scrollTop + b.clientHeight - 20) b.scrollTop = t - (b.clientHeight - x.offsetHeight) / 2; } } info(); }
function info() {
  const h = HEROES[sel1], st = all && side === 'tale'; if (st && !TALES) { lore().then(info, () => { side = 'card'; info(); }); return; }
  $('heroInfo').innerHTML = `${all ? `<div class="wt" id="sideT">${[['card', '角色牌'], ['tale', '故事']].map(([k, n]) => `<button data-t="${k}" aria-pressed="${k === side}">${n}</button>`).join('')}</div>` : ''}${st ? taleCard(h, true) : all ? heroCard(h) : ''}<div class="brief"><header><b>${h.n}</b><em>${h.title}</em>${all ? '' : '<button class="btnTale">故事</button>'}<button id="btnBig">${st ? '读故事' : '看角色牌'}</button></header>${all ? '' : [sel1 === best.id && advice(), ally()].filter(Boolean).map((t, i) => `${i ? '<br>' : '<p class="ptip">'}${t}`).join('') + (sel1 === best.id || ally() ? '</p>' : '')}${st ? `${brief(h.id)}${taleRows(h, true)}` : h.skills.map(s => `<div${noUse(s)}><b>${s.n}</b>${skHTML(s.d)}</div>`).join('')}</div>${all ? '' : `<div class="acts"><div class="say"><b>从${NUM[deal.opts[0].length]}名里选一名</b><div><p>${advice()}</p><p>${ally() || (deal.roles[0] === 'keeper' ? '你先选，选完亮出，其他人再选' : '候选互不重复，别人手里没有这几名')}</p></div></div><button id="btnRand" class="alt">${ic('dice')}随机</button><button class="alt btnTale">${ic('book')}故事</button><button class="go">就选这位</button></div>`}`; justify();
  if (all) for (const b of $('sideT').children) b.onclick = () => { side = b.dataset.t; info(); };
  else $('heroInfo').querySelector('.go').onclick = () => start(sel1), $('btnRand').onclick = () => { const l = hits().filter(id => id !== sel1); if (l.length) choose(l[Math.random() * l.length | 0]); SND.play('pick'); };
  for (const b of $('heroInfo').querySelectorAll('.btnTale, .more')) b.onclick = () => tale(sel1);
  bindAt($('heroInfo')); $('btnBig').onclick = () => { if (st) { tale(sel1); return; } modal(heroCard(h) + X, 'solo'); justify(); };
}
/* 读故事：左边立绘，右边正文，长短都行，正文自己滚动。给了 list 就能前后翻 */
function tale(id, list = [id]) {
  if (!TALES) { lore().then(() => tale(id, list), () => {}); return; }
  const h = HEROES[id] || CD.SHOW.GUESTS[id], T = TALES[id] || h, i = list.indexOf(id), to = d => list[(i + d + list.length) % list.length], many = list.length > 1, P = PLACES[T.at], [m, say] = HEARTS[T.heart], nav = (k, d, s) => `<button id="${k}" class="nv" aria-label="${d < 0 ? '上' : '下'}一名：${HEROES[to(d)].n}">${s}</button>`;
  modal(`<div class="read" tabindex="-1"><div class="pic" style="--f:${FAC[h.fac]}">${HEROES[id] ? ART.full(id) : soon(h)}<span class="fac">${h.fac}</span>${many ? nav('tp', -1, `<i>‹</i>${HEROES[to(-1)].n}`) + nav('tn', 1, `${HEROES[to(1)].n}<i>›</i>`) : ''}</div><article><header><h2>${h.n}</h2><em>${h.title}</em></header><q>${h.line}</q>${paras(T.past)}<footer class="home" style="background-image:url(${ART.src('w-' + P.art)})"><span><em>住在</em><b>${P.n}</b></span><span>${heartIc(m)}<span><em>平时的心思</em><b>${say}</b></span></span></footer></article></div><button data-x class="cls" aria-label="关闭">×</button>`, 'reader');
  if (many) { $('tp').onclick = () => tale(to(-1), list); $('tn').onclick = () => tale(to(1), list); ART.load([to(-1), to(1)].map(x => 'f-' + x)); }
  const el = $('sheet').querySelector(matchMedia('(max-width:820px)').matches ? '.read' : 'article'), more = () => el.classList.toggle('end', el.scrollTop + el.clientHeight > el.scrollHeight - 8); el.onscroll = more; more();
}
const bindAt = el => { for (const b of el.querySelectorAll('[data-at]')) b.onclick = () => { place = b.dataset.at; world('map'); }; };

/* ---------- 世界故事：地图、来龙去脉、牌的来处。文字在 world.js ---------- */
let place = '港', cameFrom = 'home';
const folk = k => HERO_IDS.filter(id => TALES[id].at === k);
function world(tab) {
  if (!TALES) { lore().then(() => world(tab), () => {}); return; }
  if ($('world').hidden) cameFrom = $('pick').hidden ? 'home' : 'pick'; show('world');
  $('wtabs').innerHTML = [['map', '九灯海'], ['past', '来龙去脉'], ['things', '牌的来处']].map(([k, n]) => `<button data-t="${k}" role="tab" aria-selected="${k === tab}">${n}</button>`).join(''); for (const b of $('wtabs').children) b.onclick = () => world(b.dataset.t);
  $('wbody').className = 'w-' + tab; $('wbody').innerHTML = WORLD[tab](); $('wbody').scrollTop = 0;
  $('wbody').onscroll = null; if (tab === 'past') toc();
  if (tab === 'map') { for (const b of $('wmap').querySelectorAll('button')) b.onclick = () => { place = b.dataset.p; placeInfo(); SND.play('pick'); }; placeInfo(); }
}
function placeInfo() {
  const P = PLACES[place], l = folk(place); for (const b of $('wmap').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.p === place);
  $('wside').innerHTML = `<div class="pic"><img src="${ART.src('w-' + P.art)}" width="960" height="640" alt="${P.n}"><h2>${P.n}</h2></div>${paras(P.d)}<dl><dt>靠什么过活</dt><dd>${P.live}</dd><dt>怎么看长灯</dt><dd>${P.view}</dd></dl><div class="lampc"><img src="${ART.src('l-' + P.art)}" width="480" height="480" alt=""><p><b>这里的灯</b>${P.lamp}</p></div><h3>${l.length ? '这里的人' : ''}</h3>${l.length ? `<div class="folk">${l.map(id => `<button data-id="${id}"><span class="fc" style="--f:${FAC[HEROES[id].fac]}">${ART.face(id)}</span>${HEROES[id].n}</button>`).join('')}</div>` : '<p class="none">这里的人还没有登场。</p>'}`; $('wside').scrollTop = 0;
  for (const b of $('wside').querySelectorAll('.folk button')) b.onclick = () => tale(b.dataset.id, l);
}
/* 长灯把水推开的剖面图 */
const cut = () => `<div class="cut"><img src="${ART.src('w-cut')}" width="1200" height="750" alt="剖面图：长灯把潮水推开，港里是干的，水漫过两边低处的村镇"><b style="left:50%;top:59%">长灯港，港里是干的</b><b style="left:2%;top:43%;translate:0 -50%">潮水绕开灯光</b><b style="left:auto;right:2%;bottom:3%;translate:none">低处的村镇，越淹越深</b></div>`;
/* 三条规矩各配一张图解，标注叠在图上 */
const FTPIC = [() => `<div class="cut"><img src="${ART.src('w-lamp')}" width="960" height="640" alt="长明灯的四样东西：灯座、灯油、灯罩、长明火"><b style="left:15.5%;top:71%">灯座</b><b style="left:41.5%;top:71%">灯油</b><b style="left:66%;top:71%">灯罩</b><b style="left:auto;right:1%;top:71%;translate:0 -50%">长明火</b></div>`, cut,
  () => `<div class="cut"><img src="${ART.src('w-thread')}" width="960" height="640" alt="潮灯夜的长灯：灯油见底，火细成一根线" loading="lazy"><b style="left:33%;top:30%">火细成一根线</b><b style="left:50%;top:88%">灯油见底</b></div>`];
/* 旧事第几章就配 w-p几 那张图，没画就不配 */
const chPic = n => { const k = 'w-p' + (LORE.past.findIndex(c => c[0] === n) + 1); return CD.VER[k] ? `<img src="${ART.src(k)}" width="960" height="640" alt="" loading="lazy">` : ''; };
/* 大事年表：每章的图只在头一件事上放一次；只有角色、没写事的，是那个人自己的年份 */
const years = () => { const seen = {}; return `<div class="yrs">${LORE.years.map(([era, l]) => `<section><h4>${era}</h4><ol>${l.map(([w, t, d, c, ids]) => {
  if (!t) { const h = HEROES[ids[0]]; return `<li class="who1"><time>${w}</time><button data-id="${h.id}"><span class="fc" style="--f:${FAC[h.fac]}">${ART.face(h.id)}</span><span><b>${h.n}</b>${d}</span></button></li>`; }
  const p = c && !seen[c] ? chPic(c) : ''; seen[c] = 1; const tx = `<span><b>${t}</b>${d}${c ? ` <em>读「${c}」</em>` : ''}</span>${p}`;
  return `<li><time>${w}</time>${c ? `<button class="ev${p ? ' evp' : ''}" data-ch="${c}">${tx}</button>` : `<div class="ev">${tx}</div>`}${ids.length ? `<div class="wit">${ids.map(id => `<button data-id="${id}"><span class="fc" style="--f:${FAC[HEROES[id].fac]}">${ART.face(id)}</span>${HEROES[id].n}</button>`).join('')}</div>` : ''}</li>`; }).join('')}</ol></section>`).join('')}</div>`; };
const eraOf = n => (LORE.years.find(([, l]) => l.some(x => x[3] === n)) || [''])[0];
/* 旧事很长：目录跟着走，点章名跳过去，读到哪章亮哪章 */
function toc() {
  const box = $('wbody'), nav = $('toc'), bs = [...nav.children], top = b => $(b.dataset.c).getBoundingClientRect().top - box.getBoundingClientRect().top, bar = () => matchMedia('(max-width:820px)').matches ? nav.offsetHeight : 0;
  const mark = () => { let on = bs[0]; for (const b of bs) if (top(b) < bar() + 90) on = b; if (box.scrollTop + box.clientHeight > box.scrollHeight - 4) on = bs[bs.length - 1]; for (const b of bs) if ((b === on) !== (b.getAttribute('aria-current') === 'true')) { b.setAttribute('aria-current', b === on); if (b === on) nav.scrollLeft = b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2; } };
  for (const b of bs) b.onclick = () => { const d = top(b) - bar() - (b.dataset.c > 'c9' ? 18 : 0); box.scrollBy({top: d, behavior: Math.abs(d) > box.clientHeight * 2 || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); };
  for (const b of box.querySelectorAll('[data-ch]')) b.onclick = () => bs.find(x => x.textContent === b.dataset.ch).click();
  const ids = [...new Set(LORE.years.flatMap(([, l]) => l.flatMap(x => x[4])))]; for (const b of box.querySelectorAll('.yrs [data-id]')) b.onclick = () => tale(b.dataset.id, ids);
  box.onscroll = mark; mark();
}
const WORLD = {
  map: () => `<div class="wmapw"><div id="wmap"><img src="${ART.src('w-map')}" width="1200" height="900" alt="九灯海地图：长灯港在正中，八处环绕着它">${Object.entries(PLACES).map(([k, P]) => { const [x, y, w, h] = P.at; return `<button data-p="${k}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;--x:${P.tag || 50}%"><b>${P.n}</b></button>`; }).join('')}</div></div><aside id="wside"></aside>`,
  past: () => `<article class="page"><h2>${LORE.title.map(x => `<span>${x}</span>`).join('')}</h2><div class="lead">${paras(LORE.open)}</div><div class="lore"><nav id="toc" aria-label="目录"><button data-c="cw">长明灯</button><button data-c="cy">${LORE.yearsTitle}</button>${LORE.past.map(([n], i) => `<button data-c="c${i}"${i ? '' : ' class="sep"'}>${n}</button>`).join('')}<button data-c="cn" class="sep">四种心思</button><button data-c="ca">三件事</button></nav><div class="tales"><div id="cw">${LORE.facts.map(([n, d], i) => `<div class="why">${FTPIC[i]()}<div class="ft"><b>${n}</b>${paras(d)}</div></div>`).join('')}</div><h3 id="cy">${LORE.yearsTitle}</h3>${paras(LORE.yearsLead)}${years()}<h3>九盏灯是怎么变成一盏的</h3>${paras(LORE.before)}${LORE.past.map(([n, d], i) => `<section id="c${i}"><h4>${n}<em>${eraOf(n)}</em></h4>${chPic(n)}${paras(d)}</section>`).join('')}<h3 id="cn">潮灯夜当晚：八支签，四种心思</h3>${paras(LORE.night)}<img class="wide" src="${ART.src('s-eight')}" width="1200" height="800" alt="灯楼顶上，长灯在正中，八只小灯笼围成一圈" loading="lazy"><div class="sd">${Object.entries(LORE.sides).map(([k, [a, b, c]]) => `<div style="--c:${RCOL[k]}">${mark(k)}<div><b>${ROLES[k].n}</b><p><em>想要</em>${a}</p><p><em>理由</em>${b}</p><p><em>难处</em>${c}</p></div></div>`).join('')}</div>${paras(LORE.out)}<h3 id="ca">${LORE.askTitle}</h3><ul class="asks">${LORE.asks.map(a => `<li>${a}</li>`).join('')}</ul></div></div></article>`,
  things: () => `<article class="page"><h2>牌和规则，在故事里是什么</h2><div class="thg">${LORE.things.map(t => `<div><span class="pc2">${t.k ? t.k.map(k => ART.icon(k)).join('') : t.r ? mark(t.r) : `<img src="${ART.src('t-' + t.i)}" width="480" height="480" alt="" loading="lazy">`}</span><p><b>${t.n || t.k.map(k => KINDS[k].n).join('、')}</b>${t.d}</p></div>`).join('')}</div></article>`
};
$('btnWorld').onclick = () => world('map'); $('btnOut').onclick = () => { if (cameFrom === 'pick') browse(); else home(); };
$('find').oninput = () => { word = $('find').value.trim(); grid(); };
$('btnLife').onclick = $('btnLife2').onclick = () => career(); $('btnPick').onclick = () => { SND.init(); draft(); }; $('btnHeroes').onclick = () => { browse(); parade(); }; $('btnBack').onclick = home;
$('btnRules').onclick = rules; $('btnHelp').onclick = rules; $('btnCards').onclick = cards;

/* ---------- 弹层 ---------- */
let modalClose = null;
function modal(html, cls = '', onClose) { tipHide(); $('sheet').innerHTML = html; $('sheet').parentNode.className = 'sheet ' + cls; $('sheet').parentNode.scrollTop = 0; $('modal').className = cls === 'tray' ? 'low' : ''; $('modal').style.setProperty('--up', cls === 'tray' && innerWidth <= 820 ? innerHeight - $('handw').getBoundingClientRect().top + 'px' : '0px'); /* 手机上弹层停在手牌上方，挑牌时看得到自己的手牌 */ $('modal').hidden = false; modalClose = onClose === undefined ? close : onClose; for (const x of $('sheet').querySelectorAll('[data-x]')) x.onclick = close; }
function close() { $('modal').hidden = true; modalClose = null; if (req) render(); }
$('modal').onclick = e => { if (e.target === $('modal') && modalClose) modalClose(); };
const X = '<div class="row"><button data-x>关闭</button></div>';
const tabs = (id, list, on) => `<div class="tabs" id="${id}" role="tablist">${list.map(([k, n]) => `<button data-t="${k}" role="tab" aria-selected="${k === on}">${n}</button>`).join('')}</div>`;
const bindTabs = (id, f) => { for (const b of $(id).children) b.onclick = () => { for (const x of $(id).children) x.setAttribute('aria-selected', x === b); f(b.dataset.t); }; };
const head = (t, x = '') => `<header class="shd"><h2>${t}</h2><button data-x class="cls" aria-label="关闭">×</button>${x}</header>`;
/* 回合的六个阶段：代号、短名、全名、图标、说明、在这一阶段发动的技能钩子 */
const PH = [['start', '开始', '回合开始', 'sun', '不少技能在这时发动。先是“回合开始时”的，再是“准备阶段”的。', ['seeTurn', 'turnStart', 'seeStart', 'prep']], ['judge', '判定', '判定', 'flip', '身上有【困雾】【断炊】【滚雷】时，翻一张牌看结果。', []],
  ['draw', '摸牌', '摸牌', 'draw', '从牌堆摸两张牌。', ['drawStart']], ['play', '出牌', '出牌', 'play', '牌可以一直出，但【突袭】每回合只能用一次。', ['seePlay', 'playStart', 'playEnd', 'seePlayEnd']],
  ['drop', '弃牌', '弃牌', 'drop', '手牌最多留到和当前体力一样多，多的弃掉。', ['preDiscard', 'afterDiscard', 'seeDrop']], ['finish', '结束', '回合结束', 'moon', '也有技能在这时发动。先是“结束阶段”的，再是“回合结束时”的。', ['end', 'turnEnd']]];
/* 玩法说明：分页，每页配图 */
function rules() {
  const cnt = {}; for (const n of [8, 5]) for (const r of CD.SETUPS[n]) (cnt[r] ||= {})[n] = (cnt[r][n] || 0) + 1;
  const face = (id, n, d, x = '') => `<div class="${x}"><span class="fc">${ART.face(id)}</span><b>${n}</b><em>${d}</em></div>`, ex = (k, s, h) => cardHTML({k, s, h}), row = (a, t, d) => `<div>${a}<p><b>${t}</b>${d}</p></div>`;
  const arrow = t => `<svg class="to ${t}" viewBox="0 0 26 20"><path d="M1 7h13V1l11 9-11 9v-6H1z"/></svg>`;
  const P = {
    role: `<p class="lead">每人有一个身份，只有<b>掌灯人</b>公开。其他人是谁，要看他们帮谁、打谁。</p><div class="rl">${Object.entries(ROLES).map(([k, r]) => `<div style="--c:${RCOL[k]}"><span class="mkw">${mark(k)}<span class="role ${k}">${r.c}</span></span><div><b>${r.n}</b><p>${r.goal}</p><em>八人局 ${cnt[k][8]} 名，五人局 ${cnt[k][5]} 名</em></div></div>`).join('')}</div><div class="nt"><p>开局先发身份，再选角色。掌灯人从五名里选一名并亮出，其他人再各从三名里选一名。</p><p>掌灯人先行动，体力和上限各多 1 点。</p><p>八人局里，掌灯人开局可以「明察」：查看一名角色是否为熄灯客，所有人都能看到结果。</p><p>击倒熄灯客的人摸三张牌。</p><p>掌灯人击倒护灯使，要弃掉所有手牌和装备。</p></div>`,
    turn: `<p class="lead">从掌灯人开始，按逆时针轮流，你的下家在你右手边。轮到谁，谁就依次走完六个阶段。</p><ol class="stp">${PH.map(([, , n, i, d]) => `<li>${ic(i)}<b>${n}</b><p>${rich(d)}</p></li>`).join('')}</ol><h3>体力归零怎么办</h3><div class="pl">${row(ART.icon('soup'), '暖汤', '自己或别人都能用它救人，回复 1 点体力。')}${row(ART.icon('edge'), '姜酒', '只能救自己。')}</div><p>没人救就出局，并亮出身份。</p><h3>牌堆用完怎么办</h3><p>把弃牌堆洗匀接着用。两堆加起来还不够要拿的张数，这局就算平局。</p>`,
    dist: `<p class="lead">隔几个座位就是几点距离，两边取近的一边。出局的人不算。</p><div class="ds">${face('songxiao', '你', '起点', 'me')}${face('axu', '下家', '距离 1')}${face('wenbo', '隔一位', '距离 2')}${face('guting', '隔两位', '距离 3')}${face('niudun', '正对面', '距离 4')}</div><div class="pl">${row(ART.icon('bow'), '武器：打得更远', '空手的攻击范围是 1。【突袭】只能打到范围以内的人。')}${row(ART.icon('boots'), '快靴：离别人更近', '你到其他角色的距离减 1。')}${row(ART.icon('bell'), '雾铃：让别人更远', '其他角色到你的距离加 1。')}</div><p>轮到你时，每个头像右下角会标出“距几”。</p>`,
    card: `<p class="lead">左上角是点数和花色。<b class="rd">♥ ♦ 是红色</b>，<b>♠ ♣ 是黑色</b>。A 是 1 点，J、Q、K 是 11、12、13 点。</p><div class="cs">${[['hit', 0, 7, '基本牌', '攻击、闪避、回复。用完就弃掉。'], ['tide', 1, 1, '锦囊牌', '效果各不相同，可以被【拨雾】抵消。'], ['fog', 2, 6, '延时锦囊牌', '先放在对方面前，到其判定时才生效。'], ['mirror', 3, 2, '装备牌', '放在自己面前，一直有效，直到被换掉或拆掉。']].map(([k, s, h, n, d]) => `<div>${ex(k, s, h)}<b>${n}</b><p>${rich(d)}</p></div>`).join('')}</div><h3>几个常见说法</h3><dl class="ln"><dt>${ic('flip')}判定</dt><dd>翻开牌堆顶的一张牌，看它的点数、花色或颜色。</dd><dt>${ic('bolt')}火、雷伤害</dt><dd>${rich('被【连缆】横置的角色受到后，会把同样的伤害传给其他横置的角色。')}</dd><dt>${ic('drop')}毒菇</dt><dd>${rich('弃掉、使用、打出或拼点，都算【毒菇】正面朝上离开手牌。被别人拿走、扣着放下不算。')}</dd><dt>${ic('shield')}护盾</dt><dd>比体力先扣，头像上是浅蓝色标记，最多 5 点。</dd></dl>`,
    view: `<div class="lg"><div>${arrow('harm')}<p><b>红色箭头</b>伤害或妨碍</p></div><div>${arrow('help')}<p><b>绿色箭头</b>帮助</p></div><div>${arrow('gold')}<p><b>金色箭头</b>其他效果</p></div><div><i class="bx g"></i><p><b>金框</b>正在行动的人</p></div><div><i class="bx w"></i><p><b>白框</b>可以选的目标</p></div><div><i class="bx r"></i><p><b>红框</b>正被攻击或妨碍</p></div><div><span class="tg bad">困雾</span><p><b>红色标签</b>会影响行动的状态</p></div><div><span class="tg">塔</span><p><b>灰色标签</b>技能留下的标记</p></div><div><span class="role"><i>?</i></span><p><b>圆标</b>身份，问号是还不知道</p></div><div><span class="repic">${ic('replay')}</span><p><b>左上角</b>每张牌、每个技能都能重演</p></div></div>`,
    op: `<dl class="ln"><dt>${ic('play')}出牌</dt><dd>点牌，再点目标，然后按确定。</dd><dt>${ic('eye')}看效果</dt><dd>电脑上，鼠标停在牌、装备、技能或角色头像上，会弹出说明。手机上点一下就弹出，点空白处收起；正要你选的牌和角色、能发动的技能，点一下是选中，长按才看说明。</dd><dt>${ic('ppl')}看完整角色牌</dt><dd>电脑上点角色头像。手机上先点头像，再点说明里的“看完整角色牌”。</dd><dt>${ic('mark')}记身份</dt><dd>点别人头像左上角的问号，可以记下你猜的身份。${TAGS}点右上角的“自动标”可以关掉，手机上在“更多”里。</dd><dt>${ic('no')}不想逐个问拨雾</dt><dd>${rich('一张锦囊有好几个目标时，会逐个问你要不要打出【拨雾】。点“这张锦囊不再问”，直到它结算完都不再问；下一张锦囊照常问。')}</dd><dt>${ic('moon')}结束回合</dt><dd>还有牌能用时，要点两下才结束。</dd><dt>${ic('bolt')}速度、声音、托管</dt><dd>在右上角。手机上点“更多”。</dd>${LLM ? `<dt>${ic('chat')}大模型</dt><dd>填自己的接口地址、Key 和模型名，让大模型替任意座位打牌。在首页右上角或对局顶栏，手机上对局时点“更多”。</dd>` : ''}<dt>${ic('key')}键盘</dt><dd>回车是确定，Esc 是取消。</dd></dl>`
  };
  const L = [['role', '身份'], ['turn', '回合'], ['dist', '距离'], ['card', '牌'], ['view', '看懂画面'], ['op', '操作'], ['snd', '声音']];
  modal(head('玩法说明', tabs('rt', L, 'role')) + '<div id="rp" class="rp"></div>', 'doc'); const go = k => { $('sheet').parentNode.scrollTop = 0; if (k === 'snd') sounds(); else $('rp').innerHTML = P[k]; }; bindTabs('rt', go); go('role');
}
/* 声音：总开关、两条音量，和每一种声音的试听 */
const SPIC = {'hit-none': 'hit', 'hit-heavy': 'axe', 'hit-pole': 'spear', clash: 'duel', 'eq-heavy': 'maul', 'eq-pole': 'sabre', hurt: 'hit', 'hurt-cut': 'blade', 'hurt-blunt': 'maul', 'hurt-arrow': 'bow', 'hurt-wave': 'tide', 'hurt-din': 'din', 'hurt-fire': 'fan', 'hurt-bolt': 'storm', flame: 'fan', spark: 'storm', gift: 'poison', bane: 'poison', heal: 'soup', block: 'wood', miss: 'dodge', shield: 'mirror', shieldhit: 'mirror'},
  SIC = {my: 'sun', turn: 'ppl', round: 'round', draw: 'draw', discard: 'drop', flip: 'flip', ask: 'hand', askhit: 'shield', yes: 'eye', no: 'eye', dying: 'hp', lose: 'hp', big: 'hp', mark: 'mark'};
const volHTML = () => `<div class="vol"><button id="sw"></button>${[['music', '音乐'], ['fx', '音效'], ['voice', '语音']].map(([k, n]) => `<label><span>${n}</span><input type="range" min="0" max="100" value="${Math.round(SND.vol[k] * 100)}" data-v="${k}" aria-label="${n}音量"></label>`).join('')}</div>`;
function bindVol(el) {
  const sw = () => { $('sw').textContent = opt.sound ? '声音开着' : '声音关着'; $('sw').className = opt.sound ? 'ok' : ''; }, turn = v => { opt.sound = v; SND.set(v); store.set('opt', opt); setBtns(); sw(); }; sw(); $('sw').onclick = () => { SND.init(); turn(!opt.sound); };
  for (const x of el.querySelectorAll('[data-v]')) { x.oninput = () => { opt[x.dataset.v] = x.value / 100; SND.level(x.dataset.v, x.value / 100); store.set('opt', opt); }; x.onchange = () => { if (x.dataset.v === 'fx') SND.play('hit-blade'); if (x.dataset.v === 'voice') VO.say('axu/enter'); }; }
  return turn;
}
const SONGS = '<p class="lead">首页和世界故事放的是主题曲《再借一年》，选角色和角色介绍放的是群像曲《同上灯楼》。对局里有六首配乐，跟着局势换。</p>';
async function sounds() {
  const el = $('rp'); el.innerHTML = '<p class="lead">正在取声音…</p>'; await SND.load(); if (!el.isConnected || !$('rt').querySelector('[data-t=snd][aria-selected=true]')) return;
  const {V, SIG} = CD.VOICE, pic = k => { const x = SPIC[k] || k.replace(/^(hit|eq)-/, ''); return KINDS[x] ? ART.icon(x) : ic(SIC[k] || 'play'); }, by = {}; for (const [k, v] of Object.entries(V)) if (!k.startsWith('sk:')) (by[v.g] ||= []).push(`<button data-k="${k}">${pic(k)}<b>${v.n}</b></button>`);
  by['角色技能'] = HERO_IDS.flatMap(id => HEROES[id].skills.map(s => `<button data-k="sk:${id}:${s.n}"><span class="fc" style="--f:${FAC[HEROES[id].fac]}">${ART.face(id)}</span><b>${s.n}<em>${HEROES[id].n}${SIG[id] ? ' · ' + SIG[id][0] : ''}</em></b></button>`));
  el.innerHTML = `${volHTML()}${SONGS}<h3>角色语音</h3><p class="lead">语音由 AI 合成。左右滑动找人，点头像换人，点台词就能听。</p><div class="wh">${[...HERO_IDS.map(id => [id, HEROES[id].n, fc({h: HEROES[id]})]), ['m', '男声', ic('ppl')], ['f', '女声', ic('ppl')], ['n', '旁白', ic('book')]].map(([k, n, p]) => `<button data-w="${k}" aria-pressed="false">${p}<b>${n}</b></button>`).join('')}</div><div id="says" class="snds says"></div><h3>音效</h3><p class="lead">点一下就能听。同一种声音每次会有细小的不同。</p>${Object.entries(by).map(([g, l]) => `<h3>${g}</h3><div class="snds">${l.join('')}</div>`).join('')}`;
  const turn = bindVol(el), hear = async k => { for (const b of el.querySelectorAll('[data-w]')) { const on = b.dataset.w === k; b.setAttribute('aria-pressed', on); if (on) b.scrollIntoView({block: 'nearest', inline: 'nearest'}); } await VO.lines(); const l = CD.LINES && CD.LINES[k], box = $('says'); if (!box) return; box.innerHTML = l ? l.map(x => `<button data-l="${k}/${x[0]}"><b>${x[2]}<em>${x[1]}</em></b></button>`).join('') : '<p>语音没有取到，检查网络后再点一次头像。</p>';
    for (const b of box.querySelectorAll('[data-l]')) b.onclick = () => { SND.init(); if (!opt.sound) turn(true); VO.stop(); VO.say(b.dataset.l); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); }; };
  for (const b of el.querySelectorAll('[data-w]')) b.onclick = () => hear(b.dataset.w); hear(me && HEROES[me.h.id] ? me.h.id : HERO_IDS[0]);
  for (const b of el.querySelectorAll('[data-k]')) b.onclick = () => { if (!opt.sound) turn(true); SND.audition(b.dataset.k); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); };
}
/* 对局记录：第一页是事件回放，左边按轮、回合列出每件事，点一件在右边一步步重演；第二页是走势图（谁打谁、体力怎么变），点一列看那个回合。
   电脑的决策依据（js/why.js 写的 why 条目）默认不显示，点“电脑思路”才出来 */
const LOGF = {all: () => true, who: (l, p) => l.s.includes(p.n), hot: l => /dmg|heal|die/.test(l.cls || '')};
let whyG = null; // 哪一局打开了“电脑思路”；换一局就自动收起
/* 整理成 [{n 轮, turns: [{id, p, no, steps0 回合开始时各人体力, steps: [[条目…]…]}]}]，第 0 轮是开局 */
function story() {
  const R = []; let r = null, t = null, st = null, id = 0; const turn = (p, no, steps0, extra) => { t = {id: id++, p, no, steps0, extra, steps: []}; r.turns.push(t); st = null; }, open = n => { r = {n, turns: []}; R.push(r); turn(null, -1); }; open(G.logs[0]?.round || 0);
  for (const l of G.logs) { if (l.cls === 'round') open(l.round); else if (l.cls === 'end') { r.end = l.s; } else if (l.cls === 'turn') turn(G.ps[l.d.p], l.turn, l.d.hp, l.d.extra); else { if (!st || st.id !== l.step) { st = []; st.id = l.step; t.steps.push(st); } st.push(l); } }
  return R;
}
/* 走势图。一行一个人，一列一个回合，列顶的头像是谁的回合。行里的色块是体力，一格一点，越少越红；
   红箭头从出手的人指向受伤的人，牌子上写掉几点。一列里先后发生的事从左到右排开，foc 是只看某个人 */
function chart(R, foc) {
  const n = G.ps.length, slim = innerWidth <= 820, H = n > 5 ? slim ? 31 : 34 : 40, T = 40, S = slim ? 29 : 32, W0 = 26, F = 20, cy = i => T + i * H + H / 2, nm = i => G.ps[i] === me ? '你' : G.ps[i].n, HID = 99;
  let hp = G.ps.map(p => p.veil ? HID : p.max), x = 0, last = -1; const cols = [], run = G.ps.map(() => []), put = i => { const l = run[i], z = l[l.length - 1]; if (!z || z[1] !== hp[i]) l.push([x, hp[i]]); };
  for (const r of R.slice(-60)) for (const t of r.turns) {
    const m = t.p && t.steps0; if (m) { hp = m.slice(); hp.forEach((_, i) => put(i)); } const sl = []; let s = null;
    const slot = (i, src, kind) => { const o = s && s.on.get(i); if (!s || s.kind !== kind || o && o.out || kind === 'hit' && (s.src !== src || s.on.has(src))) sl.push(s = {on: new Map(), kind, src}); if (!s.on.has(i)) s.on.set(i, {kind, n: 0, ab: 0}); return s.on.get(i); };
    for (const l of t.steps.flat()) { const d = l.d; if (!d) continue; if (l.cls === 'sk' && d.sk === '登场') { hp[d.p] = G.ps[d.p].max; sl.push(s = {on: new Map([[d.p, {kind: 'show', hp: hp[d.p]}]]), src: undefined}); } if (d.to === undefined) continue;
      if (l.cls === 'dmg') { const o = slot(d.to, d.by >= 0 && d.by !== d.to ? d.by : -1, 'hit'); o.n += d.n - (d.ab || 0); o.ab += d.ab || 0; o.hp = d.hp; } else if (l.cls === 'heal') { const o = slot(d.to, -1, 'cure'); o.n += d.n; o.hp = d.hp; } else if (l.cls === 'die') { const o = s && s.on.get(d.to) || slot(d.to, -1, 'hit'); o.out = 1; o.hp = 0; } }
    if (!t.p && !sl.length) continue; const c = {r: r.n, t, x, w: Math.max(W0, sl.length * S + 4), sl}; if (!run[0].length) hp.forEach((_, i) => put(i)); const from = x;
    sl.forEach((s, j) => { s.x = x = from + c.w / 2 + (j - (sl.length - 1) / 2) * S; for (const [i, o] of s.on) { hp[i] = o.hp; put(i); } }); x = from + c.w; cols.push(c);
  }
  if (!cols.length) return ''; const w = x, h = T + n * H + 2, far = (...a) => foc !== null && !a.includes(foc) ? ' far' : ''; let g = '', top = '', html = '';
  const face = (p, X, Y, k = '') => `<span class="fc${k}" style="--f:${FAC[facOf(p)]};left:${X - F / 2}px;top:${Y - F / 2}px">${ART.face(hd(p).id)}</span>`;
  cols.forEach((c, j) => { if (j % 2) g += `<rect class="odd" x="${c.x}" y="${T}" width="${c.w}" height="${h - T}"/>`; });
  run.forEach((l, i) => { const Y = T + i * H + 4, B = H - 8, u = B / G.ps[i].max; let bar = '', cut = ''; l.forEach(([a, v], j) => { const b = l[j + 1] ? l[j + 1][0] : w; if (v <= 0 || b <= a) return; const q = Math.min(1, v / G.ps[i].max), k = v >= HID ? 'hid' : v <= 1 || q <= .3 ? 'lo' : q <= .6 ? 'mid' : 'hi'; bar += `<rect class="trk" x="${a}" y="${Y}" width="${b - a}" height="${B}"/><rect class="b-${k}" x="${a}" y="${Y + B - (k === 'hid' ? B : q * B)}" width="${b - a}" height="${k === 'hid' ? B : q * B}"/>`; if (k !== 'hid') for (let z = 1; z < G.ps[i].max; z++) cut += `M${a} ${Y + B - z * u}H${b}`; });
    g += `<g class="${far(i)}">${bar}<path class="cut" d="${cut}"/>${G.ps[i] === me ? `<path class="meb" d="M0 ${Y - 3}H${w}M0 ${Y + B + 3}H${w}"/>` : ''}</g>`; });
  for (const c of cols) { if (c.r !== last) { g += `<path class="rl" d="M${c.x + .5} 0V${h}"/><text class="rn" x="${c.x + 4}" y="12">${slim ? c.r : `第 ${c.r} 轮`}</text>`; last = c.r; }
    if (c.t.p) html += face(c.t.p, c.x + c.w / 2, T - 13);
    for (const s of c.sl) { if (s.src >= 0) html += face(G.ps[s.src], s.x, cy(s.src), ' by' + far(s.src, ...s.on.keys()));
      for (const [i, o] of s.on) { const Y = cy(i), k = o.kind === 'show' ? 'shw' : o.out ? 'out' : o.kind === 'cure' ? 'cur' : o.n ? 'hit' : 'abs', word = k === 'shw' ? '登场' : k === 'out' ? '出局' : k === 'cur' ? '+' + o.n : k === 'abs' ? '挡' + o.ab : '−' + o.n, W = k === 'out' || k === 'shw' ? S + 1 : S - 4, f = far(i, s.src);
        if (s.src >= 0 && o.kind === 'hit') { const v = i > s.src ? 1 : -1, a = cy(s.src) + v * F / 2, b = Y - v * 9; g += `<g class="arr ${k === 'abs' ? 'weak' : ''}${f}"><path d="M${s.x} ${a}V${b - v * 6}" stroke-width="${2 + Math.min(4, o.n) * .7}"/><path class="tip" d="M${s.x} ${b}l-6 ${-v * 8}h12z"/></g>`; }
        top += `<g class="pl-${k}${f}"><rect x="${s.x - W / 2}" y="${Y - 9}" width="${W}" height="18" rx="9"/><text x="${s.x}" y="${Y + 4.5}">${word}</text></g>`; } } }
  const ats = cols.map(c => `<rect class="at" x="${c.x}" y="0" width="${c.w}" height="${h}" data-id="${c.t.id}"/>`).join('');
  return `<div class="ln0"><div class="lnm" style="padding-top:${T}px">${G.ps.map((p, i) => `<button data-i="${i}" style="height:${H}px" aria-pressed="${foc === i}" class="${p === me ? 'me' : ''}${p.alive ? '' : ' gone'}">${fc(p)}<span>${p === me ? '你' : hd(p).n}<em>${p.alive ? p.veil ? '体力 ?' : `${Math.max(0, p.hp)}/${p.max}${p.shield ? ` 盾${p.shield}` : ''}` : '出局'}</em></span></button>`).join('')}</div><div class="lsc"><div style="width:${w}px"><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="每个回合谁打了谁、各人体力怎么变">${g}${top}${ats}</svg>${html}</div></div></div>${foc === null ? `<p class="lgd"><span><i class="b b1"></i><i class="b b2"></i><i class="b b3"></i>体力，越少越红</span><span><svg width="26" height="12" viewBox="0 0 26 12"><path d="M0 4.5h16V0l10 6-10 6V7.5H0z"/></svg>谁打谁</span><span><i class="p p1">−2</i>掉体力</span><span><i class="p p2">+1</i>回复</span><span><i class="p p3">挡1</i>护盾抵掉</span></p>` : `<p class="lgd one">${tally(R, foc)}</p>`}`;
}
/* 只看一个人时的合计：打了谁几点，被谁打了几点 */
function tally(R, i) {
  const a = new Map(), b = new Map(), add = (m, k, n) => m.set(k, (m.get(k) || 0) + n); for (const r of R) for (const t of r.turns) for (const l of t.steps.flat()) if (l.cls === 'dmg' && l.d && l.d.to !== undefined && l.d.by >= 0 && l.d.by !== l.d.to) { if (l.d.by === i) add(a, l.d.to, l.d.n); if (l.d.to === i) add(b, l.d.by, l.d.n); }
  const nm = k => G.ps[k] === me ? '你' : hd(G.ps[k]).n, say = m => [...m].sort((x, y) => y[1] - x[1]).map(([k, n]) => `${nm(k)} <b>${n}</b>`).join('、') || '没有'; return `<span><b>${nm(i)}</b>打了：${say(a)}</span><span>被打：${say(b)}</span><button id="lall">看全部人</button>`;
}
/* 一条决策依据 */
function whyHTML(l, cur) {
  const d = l.d, p = G.ps[d.p], play = !d.ask, more = Math.max(0, (d.rows || []).length - 10), feel = v => v >= .8 ? 'bad' : v <= -.8 ? 'pal' : '', nm = p === me ? d.mode === 'llm' ? `你（${d.by}）` : '你（托管）' : p.n, about = play ? '' : (d.ask.match(/「[^」]+」/) || d.ask.match(/【[^】]+】/) || [''])[0];
  const rows = (d.rows || []).filter((r, i) => i < 10 || r[2]).map(r => `<tr class="${r[2] ? 'on' : ''}"><td>${r[2] ? ic('ok') : ''}</td><td>${rich(r[0], true)}${r[3] ? `<em>${r[3]}</em>` : ''}</td><td>${r[1]}</td></tr>`).join('');
  const see = (d.see || []).map(([i, a, k]) => `<span class="${feel(a)}">${G.ps[i] === me ? '你' : G.ps[i].n} <b>${CD.feel(a)} ${a}</b>${play ? `<em>想打 ${k}</em>` : ''}</span>`).join('');
  return `<details class="wy"><summary>${p === cur && play ? '' : `<b>${nm}</b>`}<span>${d.mode === 'llm' && p !== me ? `<em>${d.by}</em>` : ''}${about ? `<em>${rich(about, true)}</em>` : ''}${play ? '' : rich(d.pick, true) + (l.s ? '：' : '')}${rich(l.s, true)}</span></summary><div>${d.ask ? `<p class="wq">${rich(d.ask, true)}</p>` : ''}${rows ? `<table>${rows}</table>` : ''}${more ? `<p class="wn">还有 ${more} 个更低的没列出</p>` : ''}
    ${d.skip?.length ? `<p><b>能用但没打算用</b>${rich(d.skip.join('、'), true)}</p>` : ''}${d.hand ? `<p><b>当时手牌</b>${d.hand.length ? rich(d.hand.join('、'), true) : '没有'}</p>` : ''}<p><b>自己</b>${ROLES[d.role].n}，体力 ${d.hp}</p>${see ? `<p class="see"><b>怎么看别人</b>${see}</p>` : ''}
    ${d.judge ? `<p class="wn">这一步由决策模型 ${d.by} 决定。百分数是它对每个选项的把握，它不写理由。</p>` : d.mode === 'llm' ? `<p class="wn">这一步由大模型 ${d.by} 决定，理由是它自己写的。</p>` : d.mode === 'easy' ? '<p class="wn">先后分是给每种牌、每个技能定好的次序，高的先做，不是胜率。</p>' : d.mode === 'hard' ? `<p class="wn">胜率是把看不到的牌和身份随机补上，试打到后面 ${CD.THINK.turns} 个回合估出来的。只试了 8 遍的，是第一轮就淘汰的。${d.late ? '这一步时间不够，没试完。' : ''}</p>` : d.rows?.length && /分$/.test(d.rows[0][1]) ? '<p class="wn">分数是这张牌留在手里的价值。</p>' : ''}</div></details>`;
}
/* 一步：第一条是做了什么，其余是引出的结果。相连的小事并成一行 */
function stepHTML(st, cur, why) {
  const MK = {dmg: '伤', heal: '回', sk: '技', die: '亡'}, l = st.filter(x => x.cls !== 'why'), a = l[0], cut = s => cur && s.startsWith(`〔${cur.n}〕`) ? s.slice(cur.n.length + 2) : s; let out = '', small = [], idle = [];
  const flush = () => { if (small.length) out += `<p>${small.map(s => rich(s, true)).join('；')}</p>`; small = []; }, rest = () => { if (idle.length > 1) out += `<details class="wy"><summary><span>${idle.length} 次没有出【拨雾】</span></summary><div>${idle.map(x => whyHTML(x, cur)).join('')}</div></details>`; else if (idle.length) out += whyHTML(idle[0], cur); idle = []; };
  for (const x of st) { if (x === a) continue; if (x.cls === 'why') { if (!why) continue; flush(); if (x.d.no) idle.push(x); else { rest(); out += whyHTML(x, cur); } } else { rest(); if (MK[x.cls]) { flush(); out += `<p class="l-${x.cls}"><i>${MK[x.cls]}</i>${rich(x.s, true)}</p>`; } else small.push(x.s); } } flush(); rest();
  if (!a) return out ? `<li class="q"><u>${ic(st[0].ph === 'play' ? 'ok' : 'dice')}</u><div>${st[0].d.ask ? '' : '<p class="hdl">不再出牌</p>'}${out}</div></li>` : '';
  const d = a.d || {}, ph = PH.find(x => x[0] === a.ph), low = !a.cls && cur && /^(draw|drop)$/.test(a.ph), use = d.k && KINDS[d.k];
  return `<li class="${low ? 'q' : ''} l-${a.cls || ''}"><u>${use ? ART.icon(d.k) : a.cls === 'sk' ? ic('skill') : a.cls === 'die' ? ic('out') : a.cls === 'dmg' || a.cls === 'heal' ? ic('hp') : ic(cur && ph ? ph[3] : 'mark')}</u><div><p class="hdl">${rich(use ? cut(a.s).replace(/^使用/, '') : cut(a.s), true)}</p>${out}</div></li>`;
}
/* 能重演的一步：一张牌或一个技能一条，结果写在下面 */
const reelHTML = r => { const z = r.steps[r.steps.length - 1], f = r.steps.find(x => x.sk && x.ts.length) || r.steps.find(x => !x.up) || z, dn = ([...r.steps].reverse().find(x => x.done) || {done: outcome(z)}).done, k = f.c ? f.k || f.c.k : f.v; return `<button class="zev" data-r="${r.id}">${k ? ART.icon(k) : KN[f.word] ? ART.icon(KN[f.word]) : fc(f.src)}<span><b>${f.head.replace(/<small>.*<\/small>/, '').replace(/<\/?b>/g, '')}</b>${dn ? `<small>${dn}</small>` : ''}</span>${tri(1)}</button>`; };
const tri = d => `<svg class="tri" viewBox="0 0 10 10" aria-hidden="true"><path d="${d > 0 ? 'M2 0l7 5-7 5z' : 'M8 0L1 5l7 5z'}"/></svg>`;
/* back：关掉时回到哪里；at：先打开哪一段回放 */
function logs(back, at) {
  back = typeof back === 'function' ? back : null; let who = me, tab = 'rep', cur = 'all', foc = null, pick = null; const nm = () => who === me ? '我' : who.n, R = story(), any = G.logs.some(l => l.cls === 'why'), byStep = new Map(), clip = reels.filter(r => r.steps.length && r.steps.some(x => !x.cast)); for (const r of clip) byStep.set(r.step, (byStep.get(r.step) || []).concat(r));
  modal(head('对局记录', `<div class="lt0">${tabs('lt', [['rep', '事件回放'], ['map', '走势']], 'rep')}</div>`).replace('<button data-x', `<button id="lq" aria-pressed="false">${ic('eye')}电脑思路</button>${saved() ? '<button id="lx">导出</button>' : ''}<button data-x`)
    + `<div class="zrb"><div class="zevs"><div class="zflt" id="lf"><button data-f="all">全部</button><button data-f="who">和<u class="pk" title="点这里换角色"><span></span><i>▾</i></u>有关</button><button data-f="hot">伤害与回复</button></div><div id="lw" class="lw" hidden>${G.ps.map((p, i) => `<button data-i="${i}">${fc(p)}${p === me ? '我' : p.n}</button>`).join('')}</div><div id="lr" class="lp"></div></div>
      <div class="zpl"><div class="zhd0"></div><div class="zbx"></div><p class="zsay" aria-live="polite"></p><div class="zctl0"><button id="z0" aria-label="上一步">${tri(-1)}</button><button id="z2" aria-label="下一步">${tri(1)}</button><button class="zpp" id="z1"></button><div class="ztrk"><i></i></div><span id="z3"></span></div></div></div><div id="lp" class="lp" hidden></div>`, 'doc logs zrep');
  const sheet = $('sheet').parentNode, list = $('sheet').querySelector('.zevs'), on = () => whyG === G, bye = () => { halt(); (back || close)(); }; modalClose = bye; for (const x of $('sheet').querySelectorAll('[data-x]')) x.onclick = bye;
  /* 播放器 */
  let clipAt = null, i = 0, going = false, t = 0; const halt = () => { going = false; clearTimeout(t); }, box = $('sheet').querySelector('.zbx');
  const draw = () => { const r = clipAt; if (!r) { box.innerHTML = '<p class="znil">还没有可以重演的事。</p>'; $('sheet').querySelector('.zctl0').hidden = true; return; } const n = r.steps.length, st = r.steps[i], h0 = $('sheet').querySelector('.zhd0');
    box.innerHTML = stageHTML(st, true, i && !calm ? r.steps[i - 1].top : 1e9); h0.innerHTML = ''; const up = box.querySelector('.zup'); if (up) h0.append(up); h0.append(box.querySelector('.hl')); $('sheet').querySelector('.zsay').innerHTML = st.txt.map(x => rich(x, true)).join('；');
    $('z1').textContent = going ? '暂停' : '播放'; $('z1').hidden = i >= n - 1; $('sheet').querySelector('.zctl0').hidden = n < 2; $('z0').disabled = !i; $('z2').disabled = i >= n - 1; $('z3').textContent = `${i + 1} / ${n}`; $('sheet').querySelector('.ztrk i').style.width = (i + 1) / n * 100 + '%'; for (const b of $('lr').querySelectorAll('.zev')) b.setAttribute('aria-pressed', +b.dataset.r === r.id); const z = box.querySelector('.zln.on:not(.ztail)'); if (box.querySelector('.ztail:not(.zfore)')) box.scrollTop = box.scrollHeight; else if (!z && box.querySelector('.zfore') && !r.steps[i].fin) box.scrollTop = 0; else if (z) box.scrollTop = z.offsetTop - box.clientHeight / 2; };
  const play = () => { halt(); going = true; draw(); const f = () => { if (!box.isConnected || $('modal').hidden) return; if (i >= clipAt.steps.length - 1) { halt(); draw(); return; } i++; draw(); t = setTimeout(f, 900); }; t = setTimeout(f, 900); };
  $('z0').onclick = () => { halt(); i = Math.max(0, i - 1); draw(); }; $('z2').onclick = () => { halt(); i = Math.min(clipAt.steps.length - 1, i + 1); draw(); }; $('z1').onclick = () => { if (going) { halt(); draw(); return; } play(); }; // 停在最后一步，不再给“重播”；想回看就点上一步
  list.onclick = e => { const b = e.target.closest('.zev'); if (!b) return; clipAt = clip.find(r => r.id === +b.dataset.r); i = 0; play(); };
  /* 左边的列表 */
  const hit = st => { const l = st.filter(x => x.cls !== 'why'); return cur === 'all' || tab === 'map' ? l.length || on() : l.some(x => LOGF[cur](x, who)); };
  const digest = r => { const l = r.turns.flatMap(t => t.steps.flat()), n = l.reduce((a, x) => a + (x.cls === 'dmg' && x.d ? x.d.n : 0), 0), o = l.filter(x => x.cls === 'die' && x.d).map(x => G.ps[x.d.to] === me ? '你' : G.ps[x.d.to].n); return [n ? `受伤共 ${n} 点` : '', o.length ? o.join('、') + '出局' : ''].filter(Boolean).join('，'); };
  const step = (x, t) => { const l = tab === 'rep' && byStep.get(x.id); if (!l) return stepHTML(x, t.p, on()); const w = on() ? x.filter(y => y.cls === 'why').map(y => whyHTML(y, t.p)).join('') : ''; return `<li class="zli">${l.map(reelHTML).join('')}${w}</li>`; };
  const body = (r, only) => r.turns.map(t => { if (only && t !== only) return ''; const s = t.steps.filter(hit).map(x => step(x, t)).join(''); if (!s && !only && !(t.p && cur === 'all')) return '';
    return `<section class="${t.p === me ? 'mine' : ''}" data-no="${t.no}">${t.p ? `<h4>${fc(t.p)}${t.p === me ? '你' : t.p.n}的${t.extra ? '额外出牌阶段' : '回合'}${s || t.no === G.turnNo && !G.over ? '' : '<em>什么也没发生</em>'}</h4>` : ''}<ul>${s}</ul></section>`; }).join('') + (r.end && (!only || only === r.turns[r.turns.length - 1]) ? `<p class="fin">${r.end}</p>` : '');
  const mark1 = () => { for (const b of $('lr').querySelectorAll('.zev')) b.setAttribute('aria-pressed', !!clipAt && +b.dataset.r === clipAt.id); }, fill = d => { if (!d.dataset.ok) { d.dataset.ok = 1; d.lastChild.innerHTML = body(R[d.dataset.i]); mark1(); } };
  /* 只排打开的那几轮，超长局也不卡 */
  const go = keep => { if (tab === 'map') { if (!keep) map(); else look(); return; } const l = R.map((r, i) => [r, i]).filter(([r]) => r.end || r.turns.some(t => t.steps.some(hit) || (t.p && cur === 'all'))), from = l.length - (cur === 'all' ? 2 : 12), top = list.scrollTop, was = new Set([...$('lr').querySelectorAll('details.rnd[open]')].map(d => +d.dataset.i));
    $('lr').innerHTML = (on() && !G.over ? '<p class="spoil">下面会露出电脑的手牌和身份。</p>' : '') + (l.map(([r, i], j) => `<details class="rnd" data-i="${i}" ${(keep ? was.has(i) : j >= from) ? 'open' : ''}><summary><b>${r.n ? `第 ${r.n} 轮` : '开局'}</b><em>${digest(r)}</em></summary><div></div></details>`).join('') || '<p>还没有记录。</p>');
    for (const d of $('lr').querySelectorAll('details.rnd')) { if (d.open) fill(d); d.ontoggle = () => { if (d.open) fill(d); }; } if (keep) list.scrollTop = top; else { const x = $('lr').querySelector('[aria-pressed=true]'); list.scrollTop = x ? x.offsetTop + x.offsetParent.offsetTop - list.clientHeight / 2 : 1e6; if (x) x.scrollIntoView({block: 'center'}); } };
  const pk = $('lf').querySelector('.pk'), open = v => { $('lw').hidden = !v; pk.classList.toggle('open', v); }, name = () => { pk.firstChild.textContent = nm(); for (const b of $('lw').children) b.setAttribute('aria-pressed', G.ps[b.dataset.i] === who); }, flt = () => { for (const b of $('lf').children) { b.setAttribute('aria-pressed', b.dataset.f === cur); } };
  for (const b of $('lf').children) b.onclick = e => { const again = cur === b.dataset.f; cur = b.dataset.f; flt(); if (!again) go(); open(cur === 'who' && (e.target.closest('.pk') || again) && $('lw').hidden); }; // 点名字，或再点一次这一项，展开角色
  for (const b of $('lw').children) b.onclick = () => { who = G.ps[b.dataset.i]; name(); open(false); go(); };
  bindTabs('lt', k => { tab = k; halt(); $('lp').hidden = k !== 'map'; $('sheet').querySelector('.zrb').hidden = k === 'map'; go(); });
  /* 走势图：点一列看那个回合的经过，点人名只看这个人打了谁、被谁打 */
  const look = () => { const r = R.find(r => r.turns.some(t => t.id === pick)), t = r && r.turns.find(t => t.id === pick); for (const x of $('lp').querySelectorAll('.at')) x.classList.toggle('sel', +x.dataset.id === pick); $('ld').innerHTML = t ? `${on() && !G.over ? '<p class="spoil">下面会露出电脑的手牌和身份。</p>' : ''}<p class="ldh">${r.n ? `第 ${r.n} 轮` : '开局'}<em>点图上的一列，换一个回合看</em></p>${body(r, t)}` : ''; };
  const map = x => { const old = $('lp').querySelector('.lsc'), left = x && old ? old.scrollLeft : 1e6, c = chart(R, foc); $('lp').innerHTML = c ? `<div id="ln">${c}</div><div id="ld"></div>` : '<p>还没有人行动过。</p>'; if (!c) return; const sc = $('lp').querySelector('.lsc'); sc.scrollLeft = left; if (!x) $('lp').scrollTop = 0; if (pick === null) pick = +[...sc.querySelectorAll('.at')].pop().dataset.id; look();
    sc.onclick = e => { const a = e.target.closest('.at'); if (a) { pick = +a.dataset.id; look(); } }; for (const b of $('lp').querySelectorAll('.lnm button')) b.onclick = () => { foc = foc === +b.dataset.i ? null : +b.dataset.i; map(true); }; if ($('lall')) $('lall').onclick = () => { foc = null; map(true); }; };
  const q = $('lq'), qs = () => q.setAttribute('aria-pressed', on()); q.onclick = () => { if (!any) { q.innerHTML = G.notes || G.over ? '还没有电脑的决定' : '打完这局才能看'; return; } whyG = on() ? null : G; qs(); go(true); }; qs(); if ($('lx')) $('lx').onclick = () => save(t => { const o = $('sheet').querySelector('.zsay'); halt(); o.textContent = t; $('lx').textContent = '已导出'; });
  clipAt = clip.includes(at) ? at : clip[clip.length - 1] || null; i = clipAt ? clipAt.steps.length - 1 : 0; name(); flt(); go(); draw();
}
/* 弃牌堆：谁都能看。“全部”按先后排，最晚进来的在最前；后三页按牌名或装备栏分组，挑牌时好找。“移出”是移出游戏的牌，背面朝上的只有扣下它的人看得到 */
const PILE = {all: ['全部', () => true], b: ['基本', K => K.type === 'b', K => K.n], t: ['锦囊', K => K.type === 't' || K.type === 'd', K => TYPE[K.type]], e: ['装备', K => K.type === 'e', K => CD.SLOTS[K.slot]], out: ['移出']}, KORD = Object.keys(KINDS);
let pileBy = 'all'; const pileOpen = () => !$('modal').hidden && $('sheet').parentNode.classList.contains('pile');
function pile() {
  modal(head('<span id="dn"></span>', tabs('dt', Object.entries(PILE).map(([k, [n]]) => [k, `${n}<small></small>`]), pileBy)) + '<div id="dl"></div>', 'doc pile'); bindTabs('dt', k => { pileBy = k; pileDraw(); $('sheet').parentNode.scrollTop = 0; }); pileDraw();
}
function pileDraw() { // 开着的时候有牌进出，跟着更新
  if (!pileOpen()) return; const off = pileBy === 'out', of = k => k === 'out' ? G.out : G.disc.filter(c => PILE[k][1](KINDS[c.k])), l = of(pileBy).slice(), by = PILE[pileBy][2], see = c => !G.darkBy(c) || G.darkBy(c) === me || !!G.over, row = l => `<div class="dcs">${l.map(c => see(c) ? cardHTML(c) : '<div class="card back" role="img" aria-label="背面朝上的牌"></div>').join('')}</div>`, part = (n, g, x = '') => g.length ? `<section><h3>${n}<small>${g.length} 张${x}</small></h3>${row(g)}</section>` : '', gs = new Map();
  put($('dn'), `${off ? '移出游戏' : '弃牌堆'}<small>${off ? G.out.length : G.disc.length} 张</small>`); for (const b of $('dt').children) if (b.dataset.t !== 'all') put(b.lastChild, String(of(b.dataset.t).length)); if (by) for (const c of l.sort((a, b) => KORD.indexOf(a.k) - KORD.indexOf(b.k) || a.s - b.s || a.h - b.h)) { const n = by(KINDS[c.k]); gs.set(n, (gs.get(n) || []).concat(c)); }
  const down = off ? l.filter(c => G.darkBy(c)) : [];
  put($('dl'), !l.length ? `<p class="dnil">${ic('drop')}${off ? '还没有牌移出游戏。' : by && G.disc.length ? `弃牌堆里没有${PILE[pileBy][0]}牌。` : '弃牌堆里还没有牌。'}</p>` : off ? '<p class="dtip">这些牌本局不会再回到牌堆。</p>' + part('正面朝上', l.filter(c => !G.darkBy(c)).reverse()) + part('背面朝上', down.reverse(), !G.over && down.some(see) ? '，你扣的只给你看' : '') : by ? [...gs].map(([n, g]) => part(n, g)).join('') : '<p class="dtip">最晚进来的排在最前。</p>' + row(l.reverse()));
}
$('btnDisc').onclick = pile;
function cards() {
  modal(head('全部牌面', tabs('ct', Object.entries(TYPE), 'b')) + '<div id="cp" class="klist"></div>', 'doc');
  const go = t => { $('cp').innerHTML = Object.entries(KINDS).filter(([, v]) => v.type === t).map(([k, v]) => `<div>${ART.icon(k)}<p><b>${v.n}</b>${v.slot ? `<em>${CD.SLOTS[v.slot]}</em>` : ''}<br>${v.d}</p></div>`).join(''); $('sheet').parentNode.scrollTop = 0; }; bindTabs('ct', go); go('b');
}
/* 别人放在这名角色身上的标记，说法写在 heroes.js 的 mark() 里 */
const marks = p => Object.entries(CD.MARKS).filter(([k]) => Array.isArray(p.m[k]) ? p.m[k].length : p.m[k]);
/* 头像角标：短字和整句说明。自己技能的写在 heroes.js 的 badge、say 里，别人放的写在 mark() 里；扣着的牌只说张数 */
const badges = p => !p.alive ? [] : [...marks(p).filter(([, M]) => M.bad), 0, ...marks(p).filter(([, M]) => !M.bad && M.tag)].flatMap(x => x ? [{t: x[1].tag(p.m[x[0]]), say: x[1].say(p.m[x[0]], p), bad: x[1].bad}] : p.sk.flatMap(k => { const b = k.badge && k.badge(p); return b ? [{t: `${b[0]} ${b[1]}`.trim(), say: k.say(p)}] : []; }));
/* 角标最多占几行：灰色的最多两行，手机上角色牌矮，连红色和“限”“命”一共两行，免得盖住手牌数。灰色的放不下就收成“还有 N 项”，这里返回收起来的 */
const NARROW = matchMedia('(max-width:820px)'), SHORT = matchMedia('(max-width:820px) and (max-height:620px)'); // SHORT：最小的手机，第二行要留给装备
const folded = p => { const l = badges(p), g = l.filter(x => !x.bad), n = NARROW.matches ? Math.max(1, (SHORT.matches ? 1 : 2) - (l.length - g.length) - pacts(p).length) : 2; return g.length > n ? g.slice(n - 1) : []; };
/* 限定技、使命技的状态：头像小签上的短字，和点开后的整句 */
const PACT = {ready: ['未用', '还没用，每局一次'], live: ['生效中', '已用，正在生效'], spent: ['已用', '已经用掉'], doing: ['进行中', '还在进行'], won: ['成功', '已成功'], lost: ['失败', '已失败']};
const pacts = p => p.sk.map(k => [k, CD.skillState(G, p, k)]).filter(x => x[1]);
const pactSay = (k, s) => `${k.once ? '限定技' : '使命技'}「${k.n}」${PACT[s][1]}`;
function status(p) {
  const st = []; if (p.alive && drives(p)) st.push(`这个座位由大模型操纵：${esc(LLM.title(driver(p)))}`); if (p.veil) st.push('隐匿中：没有技能和体力值，自己的回合开始时，或要扣减体力时登场，那次扣减会被防止'); if (p.judge.length) st.push('判定区有' + p.judge.map(j => `【${KINDS[CD.jk(j)].n}】`).join('')); if (p.link) { const l = G.ps.filter(q => q !== p && q.alive && q.link); st.push(`【${KINDS.cable.n}】横置中：受到火焰或雷电伤害后解开，${l.length ? '并把伤害传给' + l.map(q => q === me ? '你' : q.n).join('、') : '再有别人横置，伤害就会传过去'}`); } if (p.h.clan) { const l = G.ps.filter(q => q !== p && q.alive && q.h.clan === p.h.clan); st.push(`${p.h.clan}一族：${l.length ? '同场的同族有' + l.map(q => q === me ? '你' : q.n).join('、') : '场上没有其他同族'}`); } if (p.stun) st.push('翻面中：下个回合跳过，并翻回正面'); if (shifts(p)) { const f = facOf(p), l = p.sk.filter(k => k.fac === f).map(k => `「${k.n}」`).join(''); st.push(`现在是${f}势力${f === hd(p).fac ? '' : `（原来是${hd(p).fac}）`}：${l ? `势力技里只有${l}生效` : '没有势力技生效'}`); } for (const [k, x] of pacts(p)) st.push(pactSay(k, x)); for (const x of badges(p)) st.push(x.say);
  if (p.t.only) st.push('本回合只能对' + p.t.only.map(t => t.n).join('、') + '用牌'); const ban = Object.keys(p.ban).filter(s => p.ban[s] && p.ban[s] !== 'mech').map(s => CD.SLOTS[s]); if (ban.length) st.push('没有' + ban.join('、') + '栏');
  return st;
}
/* 点开的角色详情：左边角色牌，右边和牌一样高，放不下就在右边里面滚。没有关闭按钮，点空白处或按 Esc 关 */
function detail(p) {
  const e = G.eqs(p).map(c => `<div>${ART.icon(c.k)}<p><b>${KINDS[c.k].n}</b><em>${CD.SLOTS[KINDS[c.k].slot]}</em><br>${KINDS[c.k].d}</p></div>`).join('');
  const st = status(p);
  const stash = p.sk.map(s => s.stash && s.stash(p)).filter(x => x && x[1]?.length && (x[2] || p === me));
  const h = hd(p); modal(`<div class="detail">${h === CD.VEIL ? `<div class="hcard" style="--f:${FAC[h.fac]}">${ART.full(h.id)}</div>` : heroCard(h, p.veil ? null : p.sk, facOf(p))}<div class="who"><header><h2>${h.n}</h2><div class="idn">${p.shown || p === me ? `${mark(p.role)}<b>${ROLES[p.role].n}</b>` : `<span class="mk">${ic('eye')}</span><b>身份未知</b>`}</div></header>${seatStats(p)}${e ? `<h3>装备</h3><div class="klist gear">${e}</div>` : ''}${st.length ? `<h3>状态</h3>${chips(st)}` : ''}${stash.map(x => `<h3>${x[0]}</h3><div class="tray"><div class="cards">${x[1].map(c => cardHTML(c)).join('')}</div></div>`).join('')}${TALES && TALES[h.id] ? `<h3>故事</h3><div class="past">${brief(h.id)}</div>${taleRows(h)}` : ''}</div></div>`, 'wide seat1'); justify(); const b = $('sheet').querySelector('.more'); if (b) b.onclick = () => tale(h.id); }
$('btnLog').innerHTML = ic('replay'); $('btnLog').onclick = () => logs();
$('btnQuit').onclick = () => { if (!G || G.over) { quit(); return; } modal(say('leave', '离开这局？', `${G.round ? stats([['round', '已打', G.round + ' 轮'], ['ppl', '在场', `${G.alive().length}/${G.ps.length} 人`]]) : ''}<p>${net ? '你的座位交给电脑接着打，这一局回不来了。只是想歇一下，可以用托管。' : '进度不会保留，也不计入战绩。'}</p>`, `<div class="row"><button data-x>继续玩</button><button class="ok" id="q1">离开</button></div>`)); $('q1').onclick = quit; };
function quit() { tipHide(); if (net) { net.leave(); return; } mull?.ctl.abort(); mull = null; const r = req; if (G) { const g = lastG = G; G = null; g.over = g.over || {side: 'none', why: '离开'}; } req = null; $('modal').hidden = true; modalClose = null; if (r) r.resolve(r.none ?? null); home(); }
const TAGS = '有人攻击掌灯人、对其造成伤害或喂【毒菇】，这人头像上的“？”就自动改成“熄”。群体伤害不算，每人只改一次，「明察」查出不是熄灯客的不改。';
/* 手机顶栏放不下，除了离开都收进“更多” */
function menu() {
  modal(head('更多') + `<div class="mo"><div class="spd">${ic('bolt')}<b>速度</b><div class="seg">${SPEED.map(([n], i) => `<button data-i="${i}">${n}</button>`).join('')}</div></div><div class="tgr">${mark('snuff')}<b>自动标记</b><div class="seg"><button data-v="1">开</button><button data-v="">关</button></div><p>${TAGS}</p></div>${volHTML()}<div class="mb"><button id="m1">${ic('flip')}${auto ? '取消托管' : '托管'}</button><button id="m3">${ic('book')}玩法</button>${LLM ? `<button id="m4">${ic('chat')}大模型</button>` : ''}</div></div>`);
  const sp = [...$('sheet').querySelectorAll('.spd [data-i]')], on = () => sp.forEach((b, i) => { b.className = i === opt.speed ? 'on' : ''; b.setAttribute('aria-pressed', i === opt.speed); }); on(); sp.forEach((b, i) => { b.onclick = () => { opt.speed = i; store.set('opt', opt); setBtns(); on(); }; });
  const tg = [...$('sheet').querySelectorAll('.tgr [data-v]')], tv = () => tg.forEach(b => { const x = !!b.dataset.v === (opt.tag !== false); b.className = x ? 'on' : ''; b.setAttribute('aria-pressed', x); }); tv(); tg.forEach(b => { b.onclick = () => { setTag(!!b.dataset.v); tv(); }; });
  bindVol($('sheet')); $('m1').onclick = () => { close(); $('btnAuto').onclick(); }; $('m3').onclick = rules; if (LLM) $('m4').onclick = llmPanel;
}
$('btnMore').onclick = menu;
const setBtns = () => { $('btnAuto').textContent = auto ? '托管中' : '托管'; $('btnSpeed').textContent = SPEED[opt.speed][0]; $('btnTag').innerHTML = `${mark('snuff')}<i>自动标</i>${opt.tag === false ? '关' : '开'}`; $('btnTag').setAttribute('aria-label', '自动标记'); $('btnTag').setAttribute('aria-pressed', opt.tag !== false); $('btnSound').textContent = opt.sound ? '声音开' : '声音关'; $('btnMute').innerHTML = ic(opt.sound ? 'on' : 'off'); $('btnMute').setAttribute('aria-label', opt.sound ? '关声音' : '开声音'); $('btnAuto').className = auto ? 'on' : ''; $('btnAuto').setAttribute('aria-pressed', auto); if (LLM) { const on = [...Array(G ? G.ps.length : opt.n).keys()].map(modelAt).filter(m => m && LLM.ready(m)), halt = on.some(m => halts.has(m.id)), k = on.length, t = halt ? ' 停' : k ? ' ' + k : ''; $('btnLLM').innerHTML = `${ic('chat')}<span>大模型${t}</span>`; $('btnLLM2').innerHTML = `${ic('chat')}<i>大模型</i>${t}`; for (const b of [$('btnLLM'), $('btnLLM2')]) { b.classList.toggle('on', !!k && !halt); b.classList.toggle('off', !!halt); b.setAttribute('aria-label', halt ? '大模型，已停下' : k ? `大模型，管着 ${k} 个座位` : '接入大模型'); } } };
$('btnSpeed').onclick = () => { opt.speed = (opt.speed + 1) % 3; store.set('opt', opt); setBtns(); };
const setTag = v => { opt.tag = v; store.set('opt', opt); setBtns(); };
$('btnTag').onclick = () => setTag(opt.tag === false);
$('btnMute').onclick = $('btnSound').onclick = () => { opt.sound = !opt.sound; SND.init(); SND.set(opt.sound); store.set('opt', opt); setBtns(); };
/* 鼠标样式：首页右上角和对局顶栏各有一个入口，只在用鼠标的设备上出现 */
const MS = CD.MOUSE, PTR = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 4v21l5.5-5 3.6 8 3.6-1.6-3.6-7.8H25z" fill="#fff" stroke="#14262b" stroke-width="2" stroke-linejoin="round"/></svg>`, ptrArt = k => MS.SETS[k] ? MS.svg(k) : PTR;
const setPtr = () => { const k = opt.ptr ?? 'arrow'; $('btnMouse').innerHTML = $('btnPtr').innerHTML = ptrArt(k); MS.use(k); };
function pointers() {
  modal(head('鼠标样式') + `<div class="ptrs">${[...Object.entries(MS.SETS), ['', ['系统鼠标', 0, '不换图案']]].map(([k, [n, , d]]) => `<button data-v="${k}"><span class="pa">${ptrArt(k)}</span><b>${n}</b><small>${d}</small>${k ? `<span class="ps">${[...'phtn'].map(s => MS.svg(k, s)).join('')}</span>` : ''}</button>`).join('')}</div><div class="tgr">${ic('play')}<b>点击水波</b><div class="seg"><button data-v="1">开</button><button data-v="">关</button></div></div>`);
  const a = [...$('sheet').querySelectorAll('.ptrs button')], w = [...$('sheet').querySelectorAll('.tgr button')], on = () => { for (const b of a) b.setAttribute('aria-pressed', b.dataset.v === (opt.ptr ?? 'arrow')); for (const b of w) { const x = !!b.dataset.v === !!opt.wave; b.className = x ? 'on' : ''; b.setAttribute('aria-pressed', x); } }; on();
  for (const b of a) b.onclick = () => { opt.ptr = b.dataset.v; store.set('opt', opt); setPtr(); on(); }; for (const b of w) b.onclick = () => { opt.wave = !!b.dataset.v; store.set('opt', opt); on(); };
}
$('btnMouse').onclick = $('btnPtr').onclick = pointers; setPtr(); if (MS.mq.addEventListener) MS.mq.addEventListener('change', setPtr);
addEventListener('pointerdown', e => { if (opt.wave && e.pointerType === 'mouse' && e.button === 0) MS.wave(e.clientX, e.clientY); }, true);
$('btnAuto').onclick = () => { if (net) { net.auto(!auto); return; } auto = !auto; setBtns(); unmull(); if (auto && req) answer(req.ai ? req.ai() : req.none ?? null); };

/* ---------- 大模型替座位打牌（js/llm.js） ---------- */
/* 只有单人版开放：联机版的首页有 btnNet，那里不露入口，也不会接管任何座位 */
const LLM = $('btnNet') ? null : CD.LLM, lm = {list: [], wait: 60, keep: true, at: {}, ...store.get('llm', {})}, LMAX = 8;
/* lm.list：存下的几个模型（不带 Key），lm.at：座位 → 模型的 id。Key 另存一份，关掉“记住 Key”就不存 */
if (LLM) {
  if (lm.url || lm.model) { lm.list = [{id: 1, url: lm.url || '', model: lm.model || ''}]; lm.at = Object.fromEntries((lm.seats || []).map(i => [i, 1])); const k = store.get('llm-key', ''); if (k) store.set('llm-keys', {1: k}); } // 头一版只能存一个
  delete lm.url; delete lm.model; delete lm.seats; try { localStorage.removeItem('cdy-llm-key'); } catch (e) { /* 无痕模式 */ }
  const keys = store.get('llm-keys', {}); LLM.cfg.wait = lm.wait; LLM.cfg.list = lm.list.map(m => ({...m, key: keys[m.id] || ''})); if (!LLM.cfg.list.length) LLM.cfg.list.push({id: 1, url: '', key: '', model: ''});
}
/* mull：正在等大模型回答的那次；halts：停下来的模型 → 原因，停下后它的座位由电脑（自己的座位由自己）接着打；misses：各模型连着几次没接通；sent、subs：这一局问了几次、几次换电脑代打 */
let mull = null, halts = new Map(), misses = new Map(), sent = 0, subs = 0, lmOn = 0;
const saveLM = () => { const c = LLM.cfg; lm.wait = c.wait; lm.list = c.list.map(({id, url, model, think, way}) => ({id, url, model, think, way})); store.set('llm', lm); if (lm.keep) store.set('llm-keys', Object.fromEntries(c.list.filter(m => m.key).map(m => [m.id, m.key]))); else try { localStorage.removeItem('cdy-llm-keys'); } catch (e) { /* 无痕模式 */ } };
const esc = t => String(t).replace(/[<>&"]/g, x => `&#${x.charCodeAt(0)};`), modelAt = i => LLM ? LLM.cfg.list.find(m => m.id === lm.at[i]) : null, lmNo = m => LLM.cfg.list.indexOf(m) + 1;
/* 现在管着这个座位的模型；没有、没填好、停下了、托管或快进中都返回空 */
const driver = p => { const m = modelAt(p.i); return m && !halts.has(m.id) && !skipAll && LLM.ready(m) && !(p === me && auto) ? m : null; }, drives = p => !!driver(p);
function pilot(g, p, r) {
  const m = g === G && driver(p); if (!m) return null; if (r.poll && p === me && mute.has(r.poll)) return null;
  return (async () => {
    const ctl = new AbortController(), w = mull = {g, p, m, play: r.t === 'play', open: p === me || g.cur === p, ctl}, back = () => g === G && p.human ? ask(p, r) : r.ai ? r.ai() : r.none ?? null; render(); muse();
    try { const x = await LLM.decide(m, g, p, r, ctl.signal); if (g !== G) return back(); misses.delete(m.id); sent += x.calls; if (x.calls) saveLM(); LLM.note(g, p, r, x); if (p !== me) g.llm = 1; return x.a; }
    catch (e) { const sub = async () => { const a = await (r.ai ? r.ai() : r.none ?? null); LLM.missed(g, p, r, a); return a; };
      if (!(e instanceof LLM.Fail)) console.error(e); if (g !== G || e.k === 'stop') return back(); sent++; subs++; if (e.k !== 'rule') misses.set(m.id, (misses.get(m.id) || 0) + 1); // 答得不合规则只换电脑打这一步；接口不通就停下来说清楚
      if (e.stop || misses.get(m.id) >= 3) { halts.set(m.id, e.message || '出错了。'); stopped(m); return p.human ? back() : sub(); } return sub();
    } finally { if (mull === w) mull = null; muse(); setBtns(); if (g === G) render(); }
  })();
}
/* 把这一局存成文件：大模型每一步看到什么、问了什么、怎么答的。刚打完的那局回首页后也还能导出，开新局就换成新的 */
let lastG = null; const saved = () => { const g = G || lastG; return LLM && g && LLM.kept(g) ? g : null; };
function save(say) {
  const g = saved(); if (!g) { say('这一局还没有大模型的决定'); return; } const t = new Date(), z = n => String(n).padStart(2, '0'), name = `chaodengye-${t.getFullYear()}${z(t.getMonth() + 1)}${z(t.getDate())}-${z(t.getHours())}${z(t.getMinutes())}.json`;
  const text = LLM.dump(g, g.ps.map((p, i) => { const m = modelAt(i); return m ? LLM.title(m) : i ? '电脑' : '玩家'; }), document.querySelector('script[src*="llm.js"]').src.split('v=')[1] || ''), b = new Blob([text], {type: 'application/json'}), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  say(`已存成 ${name}，${LLM.kept(g)} 步，${(b.size / 1048576).toFixed(1)} MB`);
}
function stopped(m) { const g = G; if (!$('modal').hidden) { setTimeout(() => { if (g === G && !g.over && halts.has(m.id)) stopped(m); }, 600); return; } /* 正开着别的弹窗，等它关了再说 */ const mine = modelAt(0) === m; modal(say('lose', '大模型停了', `<p><b>${esc(LLM.title(m))}</b>：${halts.get(m.id)}</p><p>${mine ? '你的座位交还给你，它管的其他座位先由电脑接着打。' : '它管的座位先由电脑接着打。'}改好设置，或点“再试一次”，就会接回去。</p>`, '<div class="row"><button id="lmS">改设置</button><button class="ok" id="lmR">再试一次</button></div>')); $('lmS').onclick = () => { lmOn = m.id; llmPanel(); }; $('lmR').onclick = () => { resume(m); close(); }; }
const resume = m => { halts.delete(m.id); misses.delete(m.id); setBtns(); };
/* 正在等的那次，如果条件已经变了（收回座位、换了模型、托管、快进、改了接口），就不等了 */
const unmull = force => { if (mull && (force || driver(mull.p) !== mull.m)) mull.ctl.abort(); };
/* 等大模型时，台面中间写它在忙什么：几秒换一句。别人是在响应时不说是谁，免得漏出谁手里有什么牌 */
const MUSE = {
  play: ['正在翻箱倒柜', '正在琢磨怎么使坏', '正在挑谁好欺负', '正在掐指一算', '正在跟自己吵架', '正在假装胸有成竹', '正在数大家还剩几张牌', '正在偷看你的表情', '正在把坏主意排个队', '正在憋大招', '正在给自己打气', '突然笑了一下，不太妙'],
  own: ['正在挠头', '正在拿主意', '正在左右为难', '正在心里抛铜钱', '正在反复掂量', '正在嘀嘀咕咕'],
  drop: ['正在忍痛割爱', '正在挑哪张最不心疼', '正在跟手里的牌告别'],
  mine: ['正在替你翻箱倒柜', '正在替你琢磨怎么使坏', '正在替你掐指一算', '正在替你拿主意', '正在替你憋大招', '正在替你左右为难'],
  hush: ['有人在咬嘴唇', '有人在偷偷摸牌', '有人屏住了呼吸', '有人在使眼色', '有人在假装看风景', '空气忽然安静了'],
  long: ['想得茶都凉了', '好像在下一盘大棋', '正在假装没听见催促', '灯油都快烧完了，还在想']};
let mu = null;
function muse() {
  const w = mull && mull.g === G && !G.over ? mull : null; let el = $('muse');
  if (!w) { if (mu) { clearInterval(mu.tick); const old = mu; mu.off ||= setTimeout(() => { if (mu === old) { mu = null; $('muse')?.classList.remove('on'); } }, 260); } return; }
  const who = w.open ? w.p : null, kind = w.p === me ? 'mine' : !who ? 'hush' : w.play ? 'play' : G.ph === 'drop' ? 'drop' : 'own';
  if (mu && mu.g === G && mu.who === who && mu.kind === kind) { clearTimeout(mu.off); mu.off = 0; clearInterval(mu.tick); } else { if (mu) { clearTimeout(mu.off); clearInterval(mu.tick); el?.classList.remove('on'); } mu = {g: G, who, kind, n: 0, said: ''}; }
  mu.t0 = Date.now(); const my = mu;
  if (!el) { el = document.createElement('div'); el.id = 'muse'; el.setAttribute('role', 'status'); $('arena').append(el); }
  const say = () => { const s = (Date.now() - my.t0) / 1000, l = MUSE[s > 14 && my.n % 2 && my.who ? 'long' : my.kind].filter(x => x !== my.said); my.n++; my.said = l[Math.random() * l.length | 0]; const b = el.querySelector('b'); b.innerHTML = `${my.who && my.who !== me ? `<u>${hd(my.who).n}</u>` : ''}<span>${my.said}</span><i></i><i></i><i></i>`; if (!calm) b.animate([{opacity: 0, transform: 'translateY(7px)'}, {opacity: 1, transform: 'none'}], 260); museAt(); };
  const secs = () => { const s = (Date.now() - my.t0) / 1000 | 0; el.querySelector('small').textContent = ['AI 正在思考', my.who ? LLM.title(mull?.m || w.m) : '', s > 4 ? s + ' 秒' : ''].filter(Boolean).join(' · '); };
  const show = () => { if (mu !== my || !mull) return; if (!el.classList.contains('on')) { el.innerHTML = `${my.who ? `<span class="mp">${face(my.who)}</span>` : `<span class="mp">${ic('eye')}</span>`}<b></b><small></small><span class="mz"><i></i><i></i><i></i></span>`; say(); el.classList.add('on'); } secs(); museAt(); };
  let k = 0; if (el.classList.contains('on')) show(); else setTimeout(show, 350);
  my.tick = setInterval(() => { if (!mull || mull.g !== G || G.over) { muse(); return; } if (!el.classList.contains('on')) return; if (++k % 3 === 0) say(); secs(); museAt(); }, 1000);
}
/* 只放在结算链上方：先找标题上面的空处，不够就盖住标题那一行，但不盖牌和结果。台面空着时放正中 */
function museAt() {
  const el = $('muse'); if (!mu || !el) return; const A = box($('arena')), S = box($('stage')), f = $('played').firstElementChild, h = el.offsetHeight, w = el.offsetWidth, mid = (A.left + A.right) / 2, cross = b => b.width && b.left < mid + w / 2 && b.right > mid - w / 2, hl = f && f.querySelector('.hl,.zup'), body = f && f.querySelector('.zbd,.rw');
  const cap = Math.max(A.top, ...[...document.querySelectorAll('#seats .seat'), ...$('cursor').children].map(box).filter(b => cross(b) && b.top < S.top).map(b => b.bottom)) + 4;
  const t = hl && box(hl), top = !t ? (S.top + S.bottom - h) / 2 : t.top - h - 5 >= cap ? t.top - h - 5 : Math.min(cap, body ? box(body).top - h - 3 : cap);
  el.style.top = Math.round(top - A.top) + 'px'; $('arena').classList.toggle('mused', !!t && top + h > t.top);
}
const NTH = ['你', '下家', '第二家', '第三家', '第四家', '第五家', '第六家', '第七家'];
function llmPanel() {
  const C = LLM.cfg, inG = G && !$('game').hidden, n = inG ? G.ps.length : opt.n, name = i => inG ? i ? hd(G.ps[i]).n : '你' : i === n - 1 ? '上家' : NTH[i], all = s => [...$('sheet').querySelectorAll(s)]; let c = C.list.find(m => m.id === lmOn) || C.list[0];
  modal(head('大模型') + `<div class="lm"><p class="lead">填好自己的接口，就能让大模型替任意座位打牌，你自己的也行。可以存几个模型，各管各的座位。</p>
    <div class="lmm"><div class="lmb" id="lmL" role="group" aria-label="存下的模型"></div>
    <div class="lmf"><label><span>接口地址</span><input id="lmU" type="url" inputmode="url" placeholder="https://…/v1" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p id="lmE"></p>
    <label><span>Key</span><input id="lmK" type="password" placeholder="本机的模型可以不填" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label><span>模型名</span><input id="lmM" type="text" placeholder="照服务商写的填" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <div class="lmk"><span>思考</span><div class="seg" id="lmJ" role="group" aria-label="思考强度">${Object.entries(LLM.THINK).map(([k, t]) => `<button data-v="${k}">${t}</button>`).join('')}</div></div><p id="lmI"></p>
    <div class="lmt"><p id="lmO" role="status"></p><div><button id="lmD" class="del">${ic('drop')}<span></span></button><button id="lmT">${ic('bolt')}试一下接口</button></div></div></div></div>
    <h3>哪些座位交给大模型</h3><div class="lmb" id="lmB" role="group" aria-label="交给哪个模型"></div><p class="lmh" id="lmH"></p><div class="lmq" role="group" aria-label="一次选好">${[['o', 'ppl', '其他人'], ['a', 'chat', '所有人'], ['', 'hand', '都不交']].map(([a, i, t]) => `<button data-a="${a}">${ic(i)}${t}</button>`).join('')}</div><div class="lms n${n}">${Array.from({length: n}, (_, i) => `<button data-i="${i}" style="grid-area:${i ? CELL[n - 1][i - 1] : n > 5 ? '2/3' : '2/2/3/4'}">${inG ? fc(G.ps[i]) : ic(i ? 'ppl' : 'sun')}<b>${name(i)}</b><em></em></button>`).join('')}</div>
    <div class="tgr">${ic('round')}<b>最多等</b><div class="seg" id="lmW">${[30, 60, 120].map(x => `<button data-v="${x}">${x}秒</button>`).join('')}</div><p>每一步等这么久还没回答，或答得不合规则，就由电脑代打这一步。</p></div>
    <div class="tgr">${ic('key')}<b>记住 Key</b><div class="seg" id="lmP"><button data-v="1">开</button><button data-v="">关</button></div><p>只存在这台设备的浏览器里，每个 Key 只发给它自己的接口地址。关掉后，刷新网页就要重填。公用电脑请关掉。</p></div>
    <ul class="lmn"><li>${ic('bolt')}用的是你自己的额度。八人局里，一个座位一局大约要问 30 到 40 次。</li><li>${ic('eye')}大模型只看得到它那个座位能看到的东西，不知道别人的手牌和身份。</li><li>${ic('book')}它每一步的理由，在对局记录里点“电脑思路”就能看到。</li></ul>${saved() ? `<div class="tgr">${ic('book')}<b>导出对局</b><button id="lmX">存成文件</button><p role="status">把${G ? '这' : '上一'}局大模型每一步看到的局面、选项和选择存成文件，方便找出它哪里打错。里面有所有人的手牌和身份，没有 Key。</p></div>` : ''}<p id="lmC" class="lmc"></p></div>`, 'llm'); if ($('lmX')) $('lmX').onclick = () => save(t => { $('lmX').parentNode.lastChild.textContent = t; });
  const chip = m => `<button data-id="${m.id}" aria-pressed="${m === c}" class="${halts.has(m.id) ? 'bad' : ''}"><i class="mno m${lmNo(m)}">${lmNo(m)}</i><span>${m.model.trim() ? esc(LLM.title(m)) : '新模型'}</span></button>`;
  const E = () => { const e = LLM.endpoint(c.url, c.model); $('lmE').textContent = !c.url ? '支持 OpenAI、Anthropic 格式的对话接口，也支持 jev 这类决策模型。' : e ? '会请求 ' + e.url : '地址看不懂，应该像 https://…/v1 这样。'; $('lmE').className = c.url && !e ? 'bad' : ''; };
  const J = () => { const t = LLM.level(c), g = !!LLM.endpoint(c.url, c.model)?.judge; $('lmJ').parentNode.hidden = g; if (g) { $('lmI').textContent = '这是决策模型：只从选项里挑，不思考，也不写理由。'; return; } for (const b of $('lmJ').children) { b.className = b.dataset.v === t ? 'on' : ''; b.setAttribute('aria-pressed', b.dataset.v === t); } $('lmI').textContent = t === 'off' ? '直接回答，最快。' : t === 'auto' ? '不带这项设置，由服务商决定，多半会思考。' : '想得越多越慢，一步可能要几十秒。'; };
  const S = () => {
    $('lmL').innerHTML = C.list.map(chip).join('') + (C.list.length < LMAX ? `<button class="add" id="lmA">＋ 添加模型</button>` : ''); $('lmB').innerHTML = C.list.map(chip).join(''); $('lmB').hidden = $('lmH').hidden = $('lmD').hidden = C.list.length < 2;
    for (const b of all('.lmb [data-id]')) b.onclick = () => go(C.list.find(m => m.id === +b.dataset.id)); if ($('lmA')) $('lmA').onclick = () => { const m = {id: Math.max(0, ...C.list.map(m => m.id)) + 1, url: '', key: '', model: ''}; C.list.push(m); saveLM(); go(m); $('lmU').focus(); };
    $('lmH').innerHTML = `点座位，交给<b>${c.model.trim() ? esc(LLM.title(c)) : '新模型'}</b>，再点一下收回。`;
    for (const b of all('.lms button')) { const i = +b.dataset.i, m = modelAt(i); b.setAttribute('aria-pressed', !!m); b.lastChild.innerHTML = m ? `<i class="mno m${lmNo(m)}">${lmNo(m)}</i>${m.model.trim() ? esc(LLM.title(m)) : '大模型'}` : i ? '电脑' : '自己打'; b.title = m ? m.model : ''; }
    const on = [...Array(n).keys()].map(modelAt), k = on.filter(m => m === c).length, now = !on.some(Boolean) ? '' : k === n ? 'a' : k === n - 1 && !on[0] ? 'o' : null; for (const b of all('.lmq button')) b.setAttribute('aria-pressed', b.dataset.a === now);
    const off = C.list.filter(m => halts.has(m.id)), bare = on.filter((m, i) => m && !LLM.ready(m) && on.indexOf(m) === i); $('lmC').innerHTML = [...off.map(m => `${esc(LLM.title(m))} 停下了：${halts.get(m.id)}`), ...bare.map(m => `${lmNo(m)} 号模型有座位了，还差接口地址或模型名。`), inG && sent ? `这一局问了 ${sent} 次${subs ? `，其中 ${subs} 步由电脑代打` : ''}。` : ''].filter(Boolean).join('<br>'); $('lmC').hidden = !$('lmC').innerHTML;
  };
  let T = null, sure = 0; const put1 = (b, t, k = '') => { const o = $('lmO'); o.className = k; o.innerHTML = `<i class="lmv">${k === 'lmtry' ? '' : ic({ok: 'ok', bad: 'no'}[k] || 'bolt')}</i><span><b></b><small></small></span>`; o.querySelector('b').textContent = b; o.querySelector('small').textContent = t; }, trying = on => { $('lmT').innerHTML = on ? '取消' : ic('bolt') + '试一下接口'; $('lmT').classList.toggle('del', on); }, drop = on => { clearTimeout(sure); sure = on ? setTimeout(() => $('lmD') && drop(false), 4000) : 0; $('lmD').lastChild.textContent = on ? '再点一次删除' : '删除'; $('lmD').classList.toggle('arm', on); };
  const halt0 = () => { const t = T; T = null; t?.abort(); trying(false); if (halts.has(c.id)) put1('停下了', halts.get(c.id), 'bad'); else put1('还没试过', '填好后试一下，看通不通。'); };
  /* 换到另一个模型：表单、按钮都跟着换 */
  const go = m => { c = m; lmOn = m.id; $('lmU').value = c.url; $('lmK').value = c.key; $('lmM').value = c.model; drop(false); halt0(); E(); J(); S(); };
  for (const b of $('lmJ').children) b.onclick = () => { c.think = b.dataset.v; saveLM(); resume(c); halt0(); J(); S(); unmull(mull?.m === c); };
  for (const [id, k] of [['lmU', 'url'], ['lmK', 'key'], ['lmM', 'model']]) $(id).oninput = () => { c[k] = $(id).value.trim(); saveLM(); resume(c); halt0(); E(); J(); S(); unmull(mull?.m === c); };
  $('lmD').onclick = () => { if (!sure) { drop(true); return; } const i = C.list.indexOf(c); C.list.splice(i, 1); for (const k in lm.at) if (lm.at[k] === c.id) delete lm.at[k]; resume(c); saveLM(); unmull(); go(C.list[Math.min(i, C.list.length - 1)]); if (G) render(); setBtns(); };
  $('lmT').onclick = async () => { if (T) { halt0(); return; } const t = T = new AbortController(), m = c, t0 = Date.now(), tick = () => { if (T !== t || !$('lmO')) { clearInterval(iv); return; } $('lmO').querySelector('small').textContent = `等它回答，已经 ${Math.round((Date.now() - t0) / 1000)} 秒`; }, iv = setInterval(tick, 1000); trying(true); put1('正在试', '等它回答', 'lmtry'); let s = '', bad = false; try { s = await LLM.test(m, t.signal); } catch (e) { s = e.message; bad = true; } clearInterval(iv); if (T !== t || !$('lmO')) return; T = null; trying(false); if (!bad) { resume(m); saveLM(); } put1(bad ? '没接通' : '接口通了', s.replace(/^通了，/, ''), bad ? 'bad' : 'ok'); E(); J(); S(); };
  const set = f => { f(); saveLM(); S(); setBtns(); unmull(); if (G) render(); };
  for (const b of all('.lms button')) b.onclick = () => set(() => { const i = +b.dataset.i; if (lm.at[i] === c.id) delete lm.at[i]; else { lm.at[i] = c.id; resume(c); halt0(); } });
  for (const b of all('.lmq button')) b.onclick = () => set(() => { lm.at = {}; if (b.dataset.a) resume(c), halt0(); if (b.dataset.a) for (let i = b.dataset.a === 'o' ? 1 : 0; i < n; i++) lm.at[i] = c.id; });
  const seg = (id, get, put) => { const l = [...$(id).children], on = () => l.forEach(b => { const x = b.dataset.v === String(get()); b.className = x ? 'on' : ''; b.setAttribute('aria-pressed', x); }); on(); l.forEach(b => { b.onclick = () => { put(b.dataset.v); saveLM(); on(); }; }); }; seg('lmW', () => C.wait, v => { C.wait = +v; }); seg('lmP', () => lm.keep ? 1 : '', v => { lm.keep = !!v; });
  go(c); modalClose = () => { T?.abort(); clearTimeout(sure); close(); takeOver(); }; $('sheet').querySelector('[data-x]').onclick = modalClose;
}
/* 关掉设置时，如果正轮到自己选、而自己的座位已经交给大模型，就把这次也交过去 */
function takeOver() { if (!G || !req || !drives(me)) return; const r = req; if (r.tray) $('modal').hidden = true, modalClose = null; req = null; sel = null; pilot(G, me, r)?.then(r.resolve); render(); }
if (LLM) $('btnLLM').onclick = $('btnLLM2').onclick = llmPanel; else $('btnLLM').hidden = $('btnLLM2').hidden = true;

/* ---------- 开局 ---------- */
/* 逆时针入座：自己在下方，下家在右手边。CELL 是手机上的行和列 */
const strand = d => `<path class="r1" d="${d}"/><path class="r2" d="${d}"/><path class="r3" d="${d}"/>`; // 一股绳：深色描边、麻色绳身、绳纹
const POS = {7: [[92, 76], [92, 32], [71, 19], [50, 17], [29, 19], [8, 32], [8, 76]], 4: [[91, 56], [67, 19], [33, 19], [9, 56]]};
const CELL = {7: ['2/4', '1/4', '1/3', '1/2', '1/1', '2/1', '2/2'], 4: ['1/4', '1/3', '1/2', '1/1']};
/* 横置：缆绳绕过牌身打结。绳子一直在，靠 .link 绕上、松开 */
const ROPE = `<svg class="rope" viewBox="0 0 140 60" preserveAspectRatio="none" aria-hidden="true">${['M-6 17C40 27 100 21 146 11', 'M-6 38C44 30 96 43 146 47'].map(strand).join('')}</svg><svg class="knot" viewBox="0 0 48 48" aria-hidden="true">${['M20 25C12 32 10 38 12 46', 'M28 25C36 31 39 36 38 44', 'M24 24C8 8 4 26 24 24C44 22 40 40 24 24'].map(strand).join('')}</svg>`;
function start(heroId) {
  SND.init(); if (deal.net) { net.pick(heroId); return; }
  const d = deal, roles = d.roles; d.take(0, heroId); d.auto(); delete deals[d.key]; const heroes = d.heroes;
  ART.load(heroes.map(id => 'h-' + (id !== heroId && HEROES[id].skills.some(s => s.tag === '隐匿技') ? 'veil' : id)));
  const g = new CD.Game({roles, heroes, human: 0, hard: !!opt.hard, why: true, io: {}});
  halts.clear(); misses.clear(); sent = subs = 0; g.io = {pilot: (p, r) => pilot(g, p, r), drives, ask: (p, r) => g === G ? ask(p, r) : (r.none ?? null), ev: e => g === G ? onEv(e) : null};
  table(g, 0); g.run().catch(e => { console.error(e); if (g === G) modal(say('lose', '对局出错了', `<p>${String(e.message).replace(/[<&]/g, '')}</p>`, `<div class="row"><button class="ok" id="eh">回首页</button></div>`), '', null), $('eh').onclick = quit; });
}
/* 摆好桌子：seat 是自己的座位，永远画在下方，其他人按行动顺序排 */
function table(g, seat) {
  const n = g.ps.length; G = g; me = g.ps[seat]; auto = skipAll = false; req = null; guess = {}; tagged.clear(); window.__G = g; ART.load(g.ps.map(p => 'h-' + hd(p).id)); VO.reset(); VO.ready(g.ps.map(p => p === me && p.veil ? p.veil.id : p.h.id)); CD.GRAND.load(g.ps.map(p => p.h)); if (!g.round) VO.enter((me.veil || me.h).id);
  show('game'); SND.begin(n, g.ps.filter(p => p.alive).length); setBtns(); $('played').innerHTML = ''; $('lines').innerHTML = ''; judging = null; heldBy = new Map(); $('hand').innerHTML = ''; now = castBy = lastSk = reel = null; acts = []; reels = []; heard = 0; beat = CD.beat(); arrows = new Map(); cardEl = new Map(); from = null;
  $('seats').innerHTML = ''; $('me').innerHTML = ''; seats = g.ps.map((p, i) => { const at = (i - seat + n) % n, el = document.createElement('div'); el.className = 'seat'; el.dataset.p = i; el.tabIndex = 0; el.setAttribute('role', 'button');
    el.innerHTML = `<div class="fl"><div class="por"></div><div class="bk"></div><div class="wx"><i class="fog"></i><i class="famine"></i><i class="storm"></i></div></div>${ROPE}<div class="jz"></div><button class="role" data-r="${i}" aria-label="身份标记"></button><div class="tags"></div><div class="ai"></div><i class="halo"></i><div class="eqs"></div><div class="nm"><div class="n1"><span class="fzs"></span><b></b><span class="hc"></span></div><div class="n2"><span class="pips"></span><span class="far"></span></div></div>`;
    if (at) { const [x, y] = POS[n - 1][at - 1]; el.style.left = x + '%'; el.style.top = y + '%'; el.style.gridArea = CELL[n - 1][at - 1]; if (x > 70) el.classList.add('r'); $('seats').append(el); } else $('me').append(el);
    el.onclick = () => clickSeat(p); el.onkeydown = e => { if (e.target === el && (e.key === ' ')) { e.preventDefault(); clickSeat(p); } };
    el.querySelector('.role').onclick = e => { e.stopPropagation(); if (p.shown || p === me) { modal(say(p.role, ROLES[p.role].n, `<p>${ROLES[p.role].goal}。</p>${goal(p.role)}`)); return; } const o = ['', 'snuff', 'guard', 'loner']; guess[i] = o[(o.indexOf(guess[i] || '') + 1) % 4]; render(); };
    return el; });
  render();
}
function sky(f) { const r = document.documentElement.style; r.setProperty('--d', Math.max(0, (f - .55) / .45).toFixed(3)); }

/* ---------- 事件动画 ---------- */
/* 颜色只有三种含义：harm 伤害与妨碍，help 帮助，gold 其他。箭头、目标框和结果标签都用同一套。 */
const TONE = {hit: 'harm', duel: 'harm', blaze: 'harm', borrow: 'harm', din: 'harm', tide: 'harm', toss: 'harm', snatch: 'harm', fog: 'harm', famine: 'harm', storm: 'harm', soup: 'help', lantern: 'help', market: 'help', salve: 'help', poison: 'harm'};
const tone = k => TONE[k] || 'gold';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, pace = () => Math.min(1, rate());

/* ---------- 台面 ----------
   一张牌或一个技能是一“幕”：左边是牌，右边每个目标一行，对这个人发生的事依次排在他那一行里。
   幕 = {src 谁, c 牌 | v 视为的牌 | sk 技能（word 技能名）| word 其他, by 牌角上的技能名, ts 目标, tone, head 标题,
         lanes: Map(人 → {n: [一格…], sum 掉了几点, res: [结果文字, 颜色, 不是本人时写是谁], miss 闪开了, off 被拨雾抵消着}), on 轮到谁, wait: [等谁, 等什么], up 引出这一幕的上一步, pre 轮到目标之前发动的技能（爆弹……），人 → 一行，标“结算前”；early 还没轮到目标, say 刚插进来的技能, fin 结算完, done 结果}
   一格 = {p 谁, c 牌 kind 当哪种牌 x 几张 | v 视为的牌 | sk 技能 | eq 装备 | no 没出什么 | hp: [文字, 颜色] | pick 选了什么, eff 箭头上的字, after 接在结果后面}
   now 是正显示的一幕；acts 是没结算完的牌，最里面的在最后，中途插进别的牌或技能，靠它回得来 */
let now = null, acts = [], castBy = null, lastSk = null, reel = null, reels = [], heard = 0, beat = CD.beat(), arrows = new Map(), cardEl = new Map(), from = null; // castBy：正在发动的主动技；lastSk：刚发动的技能，视为使用的牌要标上它；reel、reels：正在记的一段回放和全部回放；heard：回放已经记到第几条记录；from：自己刚打出的牌原来的位置
const who = p => `<b>${p === me ? '你' : p.n}</b>`, many = ts => ts.length > 3 ? `<b>${ts.length} 人</b>` : ts.map(who).join('、'), kn = k => `【${KINDS[k].n}】`, nm = p => p === me ? '你' : p.n;
const box = el => el.getBoundingClientRect(), seatBox = p => box(seats[p.i]);
const base = () => { for (let i = acts.length - 1; i >= 0; i--) if (acts[i].f) return acts[i].f; return null; }; // 正在结算的那张牌
const plain = h => h.replace(/<small>.*<\/small>/, '').replace(/<[^>]+>/g, '');
/* 现在是第几步。联机时没有 G.step，看最近一条记录 */
const stepNo = () => G.step || (G.logs.length ? G.logs[G.logs.length - 1].step : 0);
/* 开一幕。parent 是引出它的那一步，收成顶上一条 */
function open(a, parent) {
  const b = parent || base(), join = b || castBy || led(a.src); a = {lanes: new Map(), on: null, wait: null, up: '', say: '', fin: false, done: '', ph: G.ph, turn: G.turnNo, step: stepNo(), id: (open.n = (open.n || 0) + 1), ...a}; for (const t of a.ts) a.lanes.set(t, lane());
  if (b && b !== a) { const d = outcome(b); a.up = plain(b.head) + (d ? '：' + d : ''); a.upp = b.src; } if (!join || !reel) { reel = {id: a.id, steps: []}; reels.push(reel); if (reels.length > 500) reels.shift(); } now = a; return a;
}
/* 刚发动的技能引出了这个人接下来的牌 */
const led = p => !!(now && now.sk && !now.fin && (now.src === p || now.lanes.has(p)));
const lane = () => ({n: [], sum: 0, res: null, miss: false, off: false});
/* 记下现在的样子，回放用。记录里新写的几句话当作这一步的说明 */
function snap() {
  if (!now || !reel) return; const l = G.logs, txt = []; for (let i = Math.min(heard, l.length); i < l.length; i++) if (l[i].cls !== 'why') txt.push(l[i].s); heard = l.length; const cp = m => new Map([...m].map(([p, x]) => [p, {...x, n: x.n.slice()}])), s = {...now, lanes: cp(now.lanes), pre: now.pre && cp(now.pre), wait: null, txt, top: add.n};
  reel.step = stepNo(); if (reel.steps.length === 1 && reel.steps[0].cast) reel.steps.pop(); reel.steps.push(s);
}
/* 这件事写在谁那一行：正轮到谁就写谁，否则写他自己的，只有一行就写那一行 */
const own1 = (f, p) => { if (!f.lanes.has(p)) f.lanes.set(p, lane()); return f.lanes.get(p); }; /* 整张牌结算完以后（f.main 里是各个目标的行），发动技能的人各开一行，引出的结果跟着最近那一行 */
const row = (f, p) => { if (f.main) return f.lanes.get(p) || [...f.lanes.values()].pop() || own1(f, p); if (f.on && f.lanes.has(f.on)) return f.lanes.get(f.on); if (f.lanes.has(p)) return f.lanes.get(p); if (f.lanes.size === 1) return [...f.lanes.values()][0]; if (!f.lanes.size || f.sk && !f.fin) { f.lanes.set(p, lane()); return f.lanes.get(p); } return null; }; // 技能牵连到不在场上的人，给他补一行，不能丢
/* 牌刚打出、还没轮到目标时发动的技能（踩中“弹”的是用牌的人，不是目标）：单独一行，不混进目标的结算。返回该写的那一行；该照常写进目标那行就返回空 */
function lead(f, p, sk, ts = [], hp) {
  if (!f.early || f.on || f.main) return null; const mine = p === f.src, few = f.lanes.size < 2;
  if (sk) { f.tie = false; if (mine && !f.cur && (few || ts.some(t => f.lanes.has(t)))) { f.tie = true; return null; } if (mine && f.cur) return f.cur; } // tie：用牌的人自己的技能，写在目标那行
  else { if (f.tie) return null; if (f.cur) return f.cur; if (hp ? f.lanes.has(p) || few : mine && few) return null; }
  f.pre ||= new Map(); if (!f.pre.has(p)) f.pre.set(p, lane()); return f.cur = f.pre.get(p);
}
const tack = (l, n) => l.n.push({eff: '', ...n, after: l.n.some(x => x.after) || !!n.after, id: ++add.n});
function add(f, p, n) { const z = lead(f, p, !!n.sk); if (z) { tack(z, {p, ...n, eff: ''}); return; } if (f.main && n.sk) own1(f, p); const l = row(f, p); if (!l) return; const o = {p, eff: '', ...n, id: ++add.n}; if (l.res) o.after = true; l.n.push(o); } add.n = 0;
/* 掉体力、回复、摸牌这类结果：本人有自己的一行就写成那一行的结果，否则接一格小头像 */
/* keep：累计的结果（掉了几点、弃了几张）只改自己原来那格，写那格开头的字；前面已有别的结果就接在后面 */
function gain(f, p, s, tone, keep) {
  const z = lead(f, p, false, [], true); if (z) { const n = keep && z.n.find(n => n.hp && n.p === p && n.hp[0].startsWith(keep)); if (n) n.hp = [s, tone]; else tack(z, {p, hp: [s, tone], after: true}); return; }
  const own = f.lanes.get(p) || (f.lanes.size ? null : row(f, p)); if (own && (!own.res || keep && own.res[0].startsWith(keep) && !own.res[2])) { own.res = [s, tone]; own.fresh = ++add.n; return; }
  if (own && keep) { const n = own.n.find(n => n.hp && n.p === p && n.hp[0].startsWith(keep)); if (n) { n.hp = [s, tone]; return; } } const l = own || row(f, p); if (!l) return;
  if (!own && !l.res && tone === 'harm' && f.src === p && f.lanes.size === 1) { l.res = [s, tone, p]; l.fresh = ++add.n; return; } l.n.push({p, hp: [s, tone], eff: '', after: true, id: ++add.n});
}
/* 轮到下一个人，或整张牌结算完：上一行没有结果的，补上“躲开”“没事”。还没轮到的人不写 */
const settle = f => { for (const [p, l] of f.main || f.lanes) if (!l.res && (f.fin || p !== f.on)) { if (l.miss) l.res = ['躲开', 'gold']; else if (/^(din|tide)$/.test(f.k) && l.been && l.n.length) l.res = ['没事', 'gold']; } };
/* 一句话的结果：骆七、石拱各 −1，其余五人没事 */
const foreSay = f => { const by = new Map(); for (const l of f.pre?.values() || []) for (const n of l.n) if (n.hp) by.set(n.p, (by.get(n.p) || []).concat(n.hp[0])); return [...by].map(([p, l]) => `${nm(p)} ${l.join('、')}`).join('，'); }; // 结算前那几行的结果
const outcome = f => [foreSay(f), result1(f)].filter(Boolean).join('；');
function result1(f) {
  if (f.main) return [result1({...f, lanes: f.main, main: null}), result1({...f, main: null})].filter(Boolean).join('；');
  const by = new Map(), all = f.lanes.size; for (const [p, l] of f.lanes) { const r = l.res || (l.miss ? ['躲开', 'gold'] : null); if (!r) continue; const own = r[2] ? [] : l.n.filter(n => n.hp && n.p === p).map(n => n.hp), k = [r[0], ...own.map(h => h[0])].join('、') + '|' + (own.some(h => h[1] === 'harm') ? 'harm' : r[1]); by.set(k, (by.get(k) || []).concat(r[2] || p)); }
  for (const [p, l] of f.lanes) for (const n of l.n) if (n.hp && (n.p !== p || l.res?.[2]) && (n.hp[1] === 'harm' || all <= 3)) { const k = n.hp.join('|'); by.set(k, (by.get(k) || []).concat(n.p)); }
  if (!by.size) return ''; const say = [], calmly = []; for (const [k, l] of by) { const [s, t] = k.split('|'); if (all > 3 && t !== 'harm') calmly.push(...l); else say.push(`${l.map(nm).join('、')}${l.length > 1 && t === 'harm' ? '各 ' : ' '}${s}`); }
  if (calmly.length) { const same = [...by].filter(([k]) => !k.endsWith('|harm')); say.push(`${say.length ? `其余 ${calmly.length} 人` : calmly.length === all ? '全员' : `${calmly.length} 人`}${same.length === 1 ? same[0][0].split('|')[0] : '没事'}`); } return say.join('，');
}
/* 开市那排牌只写谁拿走了哪张；技能亮出的牌（二天、流影、仆从）后面还有结果，照记 */
const shelf = f => f.pool && !f.sk;
const finish = f => { f.fin = true; f.early = false; f.on = null; f.wait = null; settle(f); f.done = outcome(f); f.say = ''; };
/* 点数后面的字：拨雾一张张互相抵消 */
const CLEAR = ['抵消', '反制', '再抵消', '再反制', '又抵消', '又反制'];

/* 声音从谁那边来：座位在屏幕左边就偏左 */
const from2 = p => { if (!p || p === me) return 0; const b = seatBox(p); return ((b.left + b.right) / innerWidth - 1) * .6; };
/* 自动标记：谁对掌灯人用【突袭】【对峙】【照影】、造成伤害（群体的不算），或把【毒菇】交给掌灯人，就把他的“？”换成“熄”。每人一局只换一次；自己标过的、明察查出不是熄灯客的不动 */
function autoTag(e) {
  const k = e.t === 'gift' ? e.to : e.p, a = e.t === 'gift' ? e.c.k === 'poison' && e.p : e.t === 'at' ? /^(hit|duel|blaze)$/.test(e.k) && e.by : e.t === 'dmg' && !e.lose && !e.wide && e.src;
  if (opt.tag === false || !a || !k || k.role !== 'keeper' || a === k || a === me || a.shown || a.m.safe || guess[a.i] || tagged.has(a.i)) return;
  guess[a.i] = 'snuff'; tagged.add(a.i); if (!calm) seats[a.i].querySelector('.role').animate([{transform: 'scale(1.9)'}, {transform: 'none'}], {duration: 520, easing: 'cubic-bezier(.2,.9,.3,1.2)'});
}
async function onEv(e) {
  if (e.t === 'over') { if (!net) book(G); CD.HAT.stop(); CD.PROPS.stop(); CD.ROPE.stop(); render(); await wait(700); if (G) result(); return; }
  if (e.t === 'die') readyRecap(); autoTag(e); let ms = beat(e); if (skipAll) { CD.SWORD.stop(); CD.PORRIDGE.stop(); CD.SHIELD.stop(); CD.HAT.stop(); CD.DRUM.stop(); CD.PROPS.stop(); CD.ROPE.stop(); return; } stale(); const g = G, was = now;
  if (e.t === 'round') sky(Math.min(.55, g.round / 24));
  SND.ev(e, me, from2(e.from || e.p), opt.speed === 2); VO.ev(e, me, from2(e.from || e.p), opt.speed === 2);
  for (const k of ['SWORD', 'PORRIDGE', 'SHIELD', 'HAT', 'DRUM', 'PROPS', 'ROPE']) CD[k].ev(G, e, p => seats[p.i], rate); const drawn = stage(e); if (e.t === 'turn' && e.p === me) { ms = CD.PACE.mine; banner(`${fc(me)}${e.extra ? '你的额外出牌阶段' : '你的回合'}`); }
  else if (e.t === 'mark') ms = drawn === 'mark' ? ms || CD.PACE[e.over !== undefined ? 'over' : laid(e.p) ? 'put' : 'link'] : 0; else if (e.t === 'shut' && g.cur && (net ? net.name(g.cur.i) : was && was.src === me && g.cur === me)) ms = Math.min(ms, 350); // 自己的牌打完马上能接着出（联机时是任何一个真人，和服务器同步），画面过一会儿才变暗
  render(); ms *= rate(); if (e.big && ms > 500) { if (!pinned) tipHide(); const h = hd(e.p); await CD.GRAND.play({kind: e.big, id: h.id, who: h.n, title: h.title, name: e.n, say: VO.text(), txt: e.txt.replace(/^(觉醒|使命成功|使命失败)，?/, ''), color: FAC[facOf(e.p)], ms}); } else if (ms) await wait(ms); if (!net) await reading(g);
}
/* 把一件事画到台面上 */
const kept = e => /放/.test(e.txt) ? '放上' : '收下'; /* 技能把一张牌放到谁身上，或收到自己这里 */
function stage(e) {
  if (now && !now.fin && !acts.length && !castBy && now.step !== stepNo()) now.fin = true; // 上一步留下的，不再往里写
  const p = e.p, b = base(), top = acts[acts.length - 1], live = now && !now.fin ? now : b, ts = (e.ts || []).filter(t => t !== p), back = () => { if (b) now = b; return b || live; }, old = now; let f = null, out = true;
  if (old) old.say = ''; if (b) b.say = '';
  if (e.t === 'turn') { acts = []; castBy = lastSk = reel = null; heard = G.logs.length; act(null); return; }
  if (e.t === 'open') { acts.push({f: null}); return; }
  if (e.t === 'shut') { const x = acts.pop(); if (!x || !x.f) return; if (!x.same && !(x.f.pool && x.f.sk && !base())) finish(x.f); /* 技能亮出的牌拿完，后面往往还有结果，先不收 */ const o = base(); if (x.same) now = x.f; else if (o) { snap(); now = o; } }
  else if (e.t === 'idle') { castBy = null; if (!now || now.fin || acts.length) return; finish(now); if (!now.done) return; }
  else if (e.t === 'use' && !e.resp || e.t === 'virtual') {
    const k = e.kind || e.k, K = KINDS[k], v = e.t === 'virtual'; let by = e.by || (castBy && castBy.p === p ? castBy.n : ''); if (v && lastSk && lastSk.p === p) by = lastSk.n; const card = v || e.all ? {v: k, by, ...(v ? {tg: '视为使用'} : turned(e))} : {c: e.c, kind: k, by: e.by, ...turned({...e, kind: k})};
    if (live && !v && !(top && !top.f)) { now = live; add(live, p, {...card, eff: p === e.ts[0] ? '自救' : '来救'}); } // 濒死时的暖汤：不另开一幕
    else if (b && ts.length === 1 && b.on === ts[0] && b.src === p && (k === 'hit') === (b.k === 'hit')) { add(b, p, {...card, eff: '指定'}); b.lanes.get(b.on).miss = false; now = b; if (v) acts.push({f: b, same: true}); else Object.assign(top, {f: b, same: true}); } // 追着同一个人再来一张：接在同一行
    else { if (b) add(b, p, {...card, eff: ts.length === 1 ? '对' + nm(ts[0]) : ''}); f = open({src: p, ...(v || e.all ? {v: k, nat: v && e.nat} : {c: e.c}), k, by, ts, tone: tone(k), head: `${who(p)}${ts.length ? ` 对 ${many(ts)}` : ''} ${K.type === 'e' ? '装备' : '使用'}${e.all ? `${e.all} 张牌当` : !v && k !== e.c.k ? `${kn(e.c.k)}当` : ''}${v && e.nat ? CD.NAT[e.nat] : ''}${kn(k)}`}, b || (led(p) && (now.ts.length || [...now.lanes.values()].some(l => l.n.length)) ? now : null)); f.early = true; if (v) acts.push({f}); else if (top && !top.f) top.f = f; }
  }
  else if (e.t === 'use') { f = back(); if (!f) f = open({src: p, c: e.c, by: e.by, ts: [], tone: 'gold', head: `${who(p)} 打出${kn(e.kind)}`}); else { const l = row(f, p), n = {...(e.all ? {v: e.kind} : {c: e.c}), kind: e.kind, by: e.by, ...turned(e, true)}; f.wait = null;
    if (e.kind === 'clear') { const q = f.on || f.ts[0] || f.src; if (l) { const i = l.n.filter(x => x.kind === 'clear').length; l.off = !l.off; n.eff = CLEAR[Math.min(i, 5)]; } if (f.pool) f.say = `${nm(p)}打出${kn('clear')}，${!l || l.off ? '抵消' : '反制'}（${nm(q)}那一份）`; } else n.eff = e.kind === 'dodge' ? '抵消' : /^(duel|din)$/.test(f.k) ? '应对' : '';
    add(f, p, n); } }
  else if (e.t === 'cast' || e.t === 'skill' || e.t === 'note') { // cast：刚点下技能，还在选牌选人；skill：选完了；note：自己起作用的技能
    const say = `${nm(p)}「${e.n}」${e.txt ? '：' + e.txt : ''}`; if (e.t !== 'note') lastSk = {p, n: e.n};
    if (e.t === 'cast') { reel = null; castBy = null; f = open({src: p, word: e.n, sk: true, cast: true, ts: [], tone: 'gold', head: `${who(p)} 发动「${e.n}」`}); castBy = {p, n: e.n}; }
    else if (b && ts.every(t => b.lanes.has(t) || b.main?.has(t) || t === b.src)) { now = b; if (b.main) own1(b, p); const z = lead(b, p, true, ts), l = b.on || z ? null : [p, ...ts].find(t => b.lanes.has(t)); const o = {sk: e.n}; if (z) tack(z, {p, ...o}); else if (l) { const r = b.lanes.get(l); r.n.push({p, eff: '', ...o, after: !!r.res, id: ++add.n}); } else add(b, p, o); if (e.c) add(b, p, {c: e.c, tg: kept(e)}); b.say = say; }
    else if (!b && castBy && e.t === 'note' && live && live.sk && !live.cast && live.src === p && live.word !== e.n) { now = live; add(live, p, {sk: e.n}); } // 主动技做到一半，自己的锁定技起作用：接在后面，不另开一幕
    else if (!b && now && now.sk && !now.fin && now.word === e.n && now.src === p && !now.cast) { for (const t of ts) if (!now.lanes.has(t)) now.lanes.set(t, lane()); now.ts = [...now.lanes.keys()].filter(t => t !== p); if (ts.length === 1) now.on = ts[0]; now.say = e.txt ? say : ''; }
    else { if (b) add(b, p, {sk: e.n}); if (!b && !castBy) reel = null; f = open({src: p, word: e.n, sk: true, c2: e.c, ts, tone: 'gold', head: `${who(p)}${ts.length ? ` 对 ${many(ts)}` : ''} ${e.t === 'note' ? '' : '发动'}「${e.n}」${e.txt ? `<small>${e.txt}</small>` : ''}`}); if (!b && castBy && old && old.sk && !old.cast && !old.fin) f.up = plain(old.head) + (outcome(old) ? '：' + outcome(old) : ''), f.upp = old.src; if (e.c) add(f, p, {c: e.c, tg: kept(e)}); } }
  else if (e.t === 'aim') { if (top && top.f && !top.same) top.f.early = false; return; }
  else if (e.t === 'at') { f = back(); if (!f || f.pool) return; f.early = false; if (!f.lanes.has(p)) { f.lanes.set(p, lane()); f.ts = f.ts.concat(p); } f.lanes.get(p).been = true; if (f.on === p && f.lanes.get(p).n.length) return; f.on = p; settle(f); if (f.lanes.size === 1) return; paint(); return; }
  else if (e.t === 'none') { f = back(); if (!f || f.pool) return; f.wait = null; add(f, p, {no: e.mute ? '不能响应' : `没出${KINDS[e.k].n}`, eff: f.k === 'duel' ? '输了' : '命中'}); }
  else if (e.t === 'gear') { f = back(); if (!f) return; if (e.to && !f.on) { f.lanes.get(e.to)?.n.push({p, eq: e.k, eff: '', id: ++add.n}); } else add(f, p, {eq: e.k, tg: {sabre: '追击', axe: '强中', frost: '改弃牌', maul: '伤害 +1', bow: '弃信物'}[e.k] || ''}); if (f.on && f.lanes.get(f.on).miss && /^(axe|sabre)$/.test(e.k)) f.lanes.get(f.on).miss = false; }
  else if (e.t === 'pick') { f = live; if (!f) return; add(f, p, {pick: e.txt}); f.say = `${nm(p)}选：${e.txt}`; }
  else if (e.t === 'debut') { ART.load(['h-' + p.h.id, 'f-' + p.h.id]); if (live) { add(live, p, {sk: '登场'}); live.say = `${nm(p)}登场`; now = live; } else { reel = null; f = open({src: p, word: '登场', sk: true, ts: [], tone: 'gold', head: `${who(p)} 登场`}); } }
  else if (e.t === 'mark') {
    const turned = e.over !== undefined, tied = !turned && seats[p.i].classList.contains('link') !== p.link, put = !turned && !tied && laid(p); if (!turned && !tied && !put) return; const s = turned ? (e.over ? '翻面' : p === G.cur && !G.ph ? '跳过回合' : '翻回正面') : tied ? (p.link ? '横置' : '重置') : '放进判定区';
    if (!put) float(p, s, 'gold'); if (live) { now = live; gain(live, p, s, put ? 'harm' : 'gold'); paint(); snap(); } return 'mark'; }
  else if (e.t === 'scout') { const s = e.yes ? '是熄灯客' : '不是熄灯客'; if (live) { now = live; gain(live, e.to, s, e.yes ? 'harm' : 'help'); } banner(`<span>${fc(e.to)}${nm(e.to)}</span><span>${e.yes ? '是' : '不是'}${mark('snuff')}${ROLES.snuff.n}</span>`); }
  else if (e.t === 'judge') { judging = e; reel = null; acts = []; f = open({src: p, c: {...e.c, k: e.k}, k: e.k, ts: [], tone: 'gold', head: `${who(p)} 要判定${kn(e.k)}`}); acts.push({f}); f.on = p; f.lanes.set(p, lane()); }
  else if (e.t === 'judged') { const w = VERDICT[e.k], hit = e.r === 'hit', s = e.r === 'off' ? '抵消' : hit ? w[0] : w[1]; f = back(); if (f) { if (e.f) { f.head = `${who(p)} 判定${kn(e.k)}：${SUITS[e.f.s]}${CD.rank(e.f.h)}，${w[2](hit)}`; f.tone = hit ? 'harm' : 'help'; } gain(f, p, s, hit ? 'harm' : 'help'); acts = []; if (e.k !== 'storm' || !hit) f.fin = true; } float(p, s, hit ? 'harm' : 'help'); if (hit && e.k === 'storm') strike(p); judging = null; }
  else if (e.t === 'flip') { f = judging && judging.p === p ? back() : live; if (!f) { reel = null; f = open({src: p, word: e.why, sk: !!(SN[e.why] || KN[e.why]), ts: [], tone: 'gold', head: `${who(p)} 判定「${e.why}」`}); } now = f; const tg = e.swap ? '改判' : '判定'; if (e.why === KINDS.mirror.n) { if (!e.swap) add(f, p, {eq: 'mirror'}); add(f, p, {c: e.c, deck: true, tg, eff: ''}); } else add(f, p, {c: e.c, deck: true, tg}); f.say = `${nm(p)}${tg}「${e.why}」：${SUITS[e.c.s]}${CD.rank(e.c.h)}`; if (judging) f.say = ''; }
  else if (e.t === 'tail') { f = top && top.f; if (!f || top.same || f.main || f.pool || !f.lanes.size || f.lanes.size === 1 && f.lanes.has(p)) return; f.on = null; f.wait = null; settle(f); f.main = f.lanes; f.lanes = new Map(); return; }
  else if (e.t === 'verdict') { f = back(); const n = f && f.lanes.get(p)?.n.filter(n => n.deck).pop(); if (!n) return; n.tg = e.ok ? '判定成功' : '判定失败'; n.tc = e.ok ? 'help' : 'harm'; n.id = ++add.n; }
  else if (e.t === 'as') { f = live; if (!f) return; now = f; add(f, p, {v: e.k, tg: `${e.turn ? '当作' : '视为'}${e.use ? '使用' : '打出'}`, eff: e.k === 'dodge' ? '抵消' : ''}); f.say = `${nm(p)}${e.turn ? '两张手牌当' : '视为'}${e.turn ? kn(e.k) + '打出' : (e.use ? '使用' : '打出') + kn(e.k)}`; }
  else if (e.t === 'gift') { if (!live) reel = null; f = open({src: p, c: e.c, ts: [e.to], tone: 'harm', head: `${who(p)} 把${kn(e.c.k)}交给 ${who(e.to)}`}, live && live.sk && live.src === p ? live : null); gain(f, e.to, '得 1 张', 'gold'); }
  else if (e.t === 'bane') { if (live) { now = live; add(live, p, {c: e.c, tg: '发作'}); live.say = `${nm(p)}的${kn(e.c.k)}发作`; } else { reel = null; f = open({src: p, c: e.c, ts: [], tone: 'harm', head: `${who(p)} 的${kn(e.c.k)}发作`}); } }
  else if (e.t === 'show') { if (live) { now = live; add(live, p, {c: e.c, tg: '亮出'}); } else f = open({src: p, c: e.c, ts: [], tone: 'gold', head: `${who(p)} 亮出一张手牌`}); }
  else if (e.t === 'contest') { f = live || open({src: p, word: '拼点', ts: [e.q], tone: 'gold', head: ''}); now = f; f.head = `${who(p)} 与 ${who(e.q)} 拼点`; add(f, e.q, {p, c: e.a, tg: '拼点', eff: '比大小'}); add(f, e.q, {p: e.q, c: e.b, tg: '拼点'}); const l = row(f, e.q); if (l && !l.res) { l.res = [e.r ? '赢' : '平', e.r ? 'help' : 'gold', e.r > 0 ? p : e.q]; l.fresh = ++add.n; } }
  else if (e.t === 'dmg') {
    f = e.card && b && b.lanes.size ? back() : live; if (!f) { const s = e.src && e.src !== p ? e.src : null; reel = null; f = open({src: s || p, ts: s ? [p] : [], tone: 'harm', word: '伤害', head: s ? `${who(s)} 对 ${who(p)} 造成伤害` : `${who(p)} ${e.lose ? '失去体力' : '受到伤害'}`}); } now = f;
    const own = lead(f, p, false, [], true) ? null : f.lanes.get(p) || (f.lanes.size ? null : row(f, p)); if (e.via && !own) add(f, p, {eq: 'cable', eff: ''}); if (own) { own.sum += e.n; gain(f, p, '−' + own.sum, 'harm', '−'); } else gain(f, p, '−' + e.n, 'harm'); if (e.via) f.say = `伤害沿${kn('cable')}传到${nm(p)}`; hurt(p); float(p, '−' + e.n, 'harm'); }
  else if (e.t === 'heal' || e.t === 'shield') { const s = (e.t === 'heal' ? '+' : '护盾 +') + e.n; float(p, s, 'help'); if (live && !shelf(live)) { now = live; gain(live, p, s, 'help'); } }
  else if (e.t === 'block') { float(p, '无效', 'gold'); f = back(); if (f && !f.pool) { if (KINDS[e.k] && e.k !== 'clear') add(f, p, {eq: e.k, eff: '无效'}); gain(f, p, '无效', e.k === 'clear' ? 'help' : 'gold'); } }
  else if (e.t === 'miss') { float(p, '闪开', 'gold'); f = back(); const l = f && row(f, p); if (l) { l.miss = true; l.fresh = ++add.n; } }
  else if (e.t === 'pool') { const mk = () => open({src: p, word: e.n, sk: true, ts: [], tone: 'gold', head: `${who(p)} 发动「${e.n}」`}); f = !e.n ? back() : top && !top.f ? top.f = mk() /* 夹在别的牌中间亮的，单开一幕，亮完回得去 */ : (now = live) || mk(); if (!f) return; f.pool = e.cs.map(c => ({c, p: null})); f.head = e.n ? `${who(p)}「${e.n}」亮出 ${e.cs.length} 张牌` : `${who(f.src)} 使用${kn('market')}，每人拿一张`; paint(); for (const x of $('played').querySelectorAll('.pc .card')) enter(x, box($('clock'))); snap(); return; }
  else if (e.t === 'take') { f = back(); const i = f && f.pool ? f.pool.findIndex(x => x.c === e.c) : -1; if (i < 0) return; f.pool = f.pool.map((x, j) => j === i ? {c: x.c, p} : x); paint(); fly(cardHTML(e.c), box($('played').querySelectorAll('.pc')[i]), seatBox(p)); snap(); return; }
  else if (e.t === 'did') { if (!live) return; now = live; gain(live, p, e.s, e.tone); }
  else if (e.t === 'draw') { const a = box($('clock')); for (let i = 0; i < Math.min(3, e.n); i++) fly('<div class="card back"></div>', a, seatBox(p), i * 70); if (live && !shelf(live)) { now = live; gain(live, p, `${e.verb || '摸'} ${e.n} 张`, 'help'); } else return; }
  else if (e.t === 'move') { for (let i = 0; i < Math.min(3, e.n); i++) fly('<div class="card back"></div>', seatBox(e.from), seatBox(e.to), i * 70); if (!live) return; now = live; const had = e.from !== e.to && live.lanes.has(e.from); if (had) gain(live, e.from, `${e.from === live.src ? '交出' : '被拿'} ${e.n} 张`, 'harm'); if (!had || e.to !== live.src) gain(live, e.to, `得 ${e.n} 张`, 'help'); }
  else if (e.t === 'discard') { const a = p === me ? box($('hand')) : seatBox(p); e.cs.slice(0, 4).forEach((c, i) => fly(cardHTML(c), a, box($('played').querySelector('.hl') || $('stage')), i * 60, i * 26 - 13 * Math.min(3, e.cs.length - 1))); if (!live || shelf(live) || e.ph === 'drop' && !b) return; now = live; add(live, p, {c: e.cs[0], x: e.cs.length, drop: true, eff: '弃掉'}); const l = live.lanes.get(p); if (l && live.on === p && (live.k === 'toss' || l.n.some(n => n.eq === 'frost'))) { l.cut = (l.cut || 0) + e.cs.length; gain(live, p, `弃 ${l.cut} 张`, 'harm', '弃'); } }
  else if (e.t === 'fac') { float(p, `变成${e.f}`, 'gold'); if (!live) return; now = live; gain(live, p, `变成${e.f}势力`, 'gold'); }
  else if (e.t === 'dying') { if (!live) return; now = live; live.say = `${nm(p)}濒死，等${kn('soup')}`; }
  else if (e.t === 'die') { if (live) { now = live; const l = live.lanes.get(p); if (l) gain(live, p, (l.sum ? `−${l.sum} ` : '') + '出局', 'harm', l.sum ? '−' : '出局'); else gain(live, p, '出局', 'harm'); } banner(`<span>${fc(p)}${nm(p)}出局，</span><span>身份是${mark(p.role)}${ROLES[p.role].n}</span>`); }
  else out = false;
  if (!out || !now) return; paint(); snap(); return true;
}
/* 换了阶段，台面上的旧内容就收起 */
function stale() { if (now && (now.ph !== G.ph || now.turn !== G.turnNo)) { act(null); acts = []; reel = null; } }
function act(a) { now = a; paint(); }

/* ---------- 台面的画法，对局和回放共用 ---------- */
const face = (p, x = '') => `<span class="fc ${x}" style="--f:${FAC[facOf(p)]}">${ART.face(hd(p).id)}</span>`;
/* 开市：亮出的牌排成一行，谁拿走就在牌下标出谁 */
const pcell = x => `<span class="pc${x.p ? ' got' : ''}${x.p === me ? ' mine' : ''}">${cardHTML(x.c)}${x.p ? `<em>${fc(x.p)}${nm(x.p)}</em>` : '<em></em>'}</span>`;
/* 技能牌：立绘、技能名，装备给的技能换成那件装备 */
const skCard = a => { const k = KN[a.word], s = SN[a.word] || SN[a.word.split('·')[0]]; return `<span class="av skc${a.word.length > 3 ? ' ln' : ''}" data-i="${a.src.i}"${k ? ` data-k="${k}"` : s ? ` data-s="${s}"` : ''} style="--f:${FAC[facOf(a.src)]}"><span class="sp">${k ? ART.icon(k) : ART.portrait(hd(a.src).id)}</span><b>${a.word}</b></span>`; };
/* 视为使用的牌：没有花色点数 */
const vCard = (v, x = '') => { const nat = /^hit[FT]$/.test(v) ? v[3] : '', k = nat ? 'hit' : v; return `<div class="card vt ${KINDS[k].type}" data-k="${k}"${x}><span class="c1">视为</span>${ART.icon(k)}<span class="cn">${KINDS[k].n}</span>${natIcon({nat})}</div>`; }; // hitF、hitT：火突袭、雷突袭
const byTag = n => n ? `<span class="by">${n}</span>` : '';
const srcCard = a => a.c ? cardHTML(a.c).replace(/<\/div>$/, byTag(a.by) + '</div>') : a.v ? vCard(a.v + (a.nat || '')).replace(/<\/div>$/, byTag(a.by) + '</div>') : a.sk ? skCard(a) : `<span class="plq" style="--f:${FAC[facOf(a.src)]}">${a.word}</span>`;
/* 牌身上的小条：这张牌不是使用出来的，写明它是做什么的。箭头上的字放不下会省掉，这里的一直在 */
const why = n => n.tg ? `<i class="ztm${n.tc ? ' ' + n.tc : ''}${n.eq ? ' zgr' : ''}">${n.tg.slice(0, 2)}<s>${n.tg.slice(2)}</s></i>` : '', wide4 = n => n.tg && n.tg.length > 3 ? ' zwd' : '';
/* 几张牌合成一张、或一张牌变成另一张用的，是“当作”；手里没有这张牌、凭空算一张的，是“视为” */
const turned = (e, resp) => e.all || e.kind !== e.c.k ? {tg: '当作' + (resp && e.kind !== 'clear' ? '打出' : '使用')} : {};
/* 一格：谁做了什么 */
function node(n, last, own) { // own：这一行是谁的，写他自己的结果时不用再画头像
  const w = face(n.p, 'zw'), nw = n.id > last ? ' znw' : '', at = `data-n="${n.id}"`; if (n.no) return `<span class="znd zno${nw}" ${at}><span>${n.no}</span>${w}</span>`; if (n.pick) return `<span class="znd zpk${nw}" ${at}><strong>选</strong>${n.pick.length > 5 ? n.pick.slice(0, 4) + '…' : n.pick}${w}</span>`; if (n.hp) return `<span class="znd zhp ${n.hp[1]}${nw}${n.p === own ? ' zown' : ''}" ${at}><b>${n.hp[0]}</b>${n.p === own ? '' : face(n.p)}</span>`;
  const eq = n.eq || n.sk && KN[n.sk]; if (eq) return `<span class="znd zeq${wide4(n)}${nw}" ${at} data-k="${eq}">${ART.icon(eq)}${why(n)}<b>${KINDS[eq].n}</b>${w}</span>`; if (n.sk) { const s = SN[n.sk] || SN[n.sk.split('·')[0]]; return `<span class="znd zskn${nw}" ${at}${s ? ` data-s="${s}"` : ''} style="--f:${FAC[facOf(n.p)]}">${ART.portrait(hd(n.p).id)}<b>${n.sk}</b></span>`; }
  const k = n.v || n.kind || n.c.k; return `<span class="znd ${KINDS[k].type}${n.v ? ' zvt' : ''}${wide4(n)}${n.drop ? ' zdp' : ''}${nw}" ${at} data-k="${k}">${n.v || n.c.ghost ? '' : `<span class="zs s${n.c.s}">${SUITS[n.c.s]}${CD.rank(n.c.h)}</span>`}${ART.icon(k)}${why(n)}<b>${n.x > 1 ? `弃 ${n.x} 张` : KINDS[k].n}</b>${w}</span>`;
}
const laneRes = (l, w) => l.res || (l.miss && !w ? ['躲开', 'gold'] : null) /* w：还在等人选，躲没躲开没定 */, asks = (st, p) => st.on === p && !!st.wait, wide = (st, p) => st.lanes.get(p).n.length + (asks(st, p) ? 1 + !!st.lanes.get(p).res : 0) > 1 /* 小格里放不下，要展开成一行 */, rez = (l, last, w) => { const r = laneRes(l, w); return r ? `<span class="zrz ${r[1]}${/张/.test(r[0]) ? ' ztx' : ''}${l.fresh > last ? ' znw' : ''}">${r[2] ? face(r[2]) : ''}${r[0]}</span>` : ''; };
const waiting = st => `<span class="znd zwt"><span>${st.wait[1]}</span>${face(st.wait[0], 'zw')}</span>`, face2 = p => `<span class="ztg" data-i="${p.i}">${fc(p)}<em>${nm(p)}</em></span>`, harmful = /命中|输了|发作/;
function chain(st, p, last) {
  const l = st.lanes.get(p), w = asks(st, p), main = l.n.filter(n => !n.after), more = l.n.filter(n => n.after), arr = n => `<span class="zcn0 ${harmful.test(n.eff) ? 'harm' : ''}">${n.eff}</span>`;
  return main.map((n, i) => node(n, last) + (i < main.length - 1 || w || laneRes(l) ? arr(n) : '')).join('') + (w && !l.res ? waiting(st) : '') + rez(l, last, w) + more.map((n, i) => (i || main.length || laneRes(l, w) ? arr({eff: ''}) : '') + node(n, last, p)).join('') + (w && l.res ? arr({eff: ''}) + waiting(st) : ''); // 已经有结果了才来问的，排在最后
}
/* list 为真是回放：不收小格，每人一行，放不下就换行。last：编号比它大的是这一步新添的 */
function stageHTML(st, list, last = 1e9, fresh = false) {
  const show = st.pre && (list || st.early), heads = show ? [...st.pre].map(([p, l]) => `<div class="zln on ztail zfore">${face2(p)}<em class="zaf">结算前</em><div class="zch">${chain({...st, lanes: st.pre, on: null, wait: null}, p, last)}</div></div>`).join('') : '', folded = st.pre && !show && !st.done ? foreSay(st) : ''; // 台面上轮到目标以后，结算前那几行收成顶上一条
  const tails = st.main && st.lanes.size ? [...st.lanes].map(([p]) => `<div class="zln on ztail">${face2(p)}<em class="zaf">结算后</em><div class="zch">${chain(st, p, last)}</div></div>`).join('') : ''; if (st.main) st = {...st, lanes: st.main, on: null, wait: null};
  const ps = [...st.lanes.keys()], big = ps.length > 3 && !list, solo = ps.length === 1 && !list && !tails && !heads, L = p => st.lanes.get(p), cls = p => `${st.on === p ? ' on' : ''}${laneRes(L(p)) && st.on !== p ? ' zold2' : ''}`, on = st.on && st.lanes.has(st.on) ? st.on : null;
  const opened = big && on && wide(st, on), up = st.say || (folded ? `${[...st.pre].map(([p, l]) => l.n.filter(n => n.sk).map(n => `${nm(p)}「${n.sk}」`).join('')).join('')}：${folded}` : st.up), bare = !ps.length && !heads || st.pool, lone = ps.length === 1 && ps[0] === st.src;
  const head = st.done ? `${st.done}` : st.head, body = st.pool ? `<div class="rw pool">${list ? '' : srcCard(st)}<span class="pcs">${st.pool.map(pcell).join('')}</span></div>${heads ? `<div class="zlns">${heads}</div>` : ''}${list && st.sk && ps.length ? `<div class="zlns">${ps.map(p => `<div class="zln">${face2(p)}<div class="zch">${chain(st, p, last)}</div></div>`).join('')}</div>` : ''}` : `<div class="zbd${bare ? ' zbare' : ''}"><svg class="zfan" preserveAspectRatio="none" aria-hidden="true"></svg><div class="zsr"><span class="av" data-i="${st.src.i}">${fc(st.src)}<em>${nm(st.src)}</em></span><span class="zsc">${st.sk ? '' : face(st.src, 'zsrc0')}${srcCard(st)}</span></div>${bare ? '' : big ? `<div class="zmw${opened ? ' zopen' : ''}${opened && fresh === 2 ? ' zopnew' : ''}">${heads}<div class="ztl" style="--n:${ps.length}">${ps.map(p => { const l = L(p), n = l.n.length; return `<div class="zti${cls(p)}">${face2(p)}${opened ? '' : `<span class="zst">${n ? node(l.n[n - 1], last, p) : ''}${n > 1 ? `<u class="zct">${n} 步</u>` : ''}${st.on === p && st.wait ? waiting(st) : ''}</span>`}${opened && p === on && !laneRes(l, asks(st, p)) ? `<span class="zrz zsta">${l.n[n - 1].eff || '…'}</span>` : rez(l, last, asks(st, p))}</div>`; }).join('')}</div>${opened ? `<div class="zln on" style="--at:${(ps.indexOf(on) + .5) / ps.length * 100}%">${face2(on)}<div class="zch">${chain(st, on, last)}</div></div>` : ''}${tails}</div>`
    : `<div class="zlns">${heads}${ps.map(p => `<div class="zln${cls(p)}">${lone && !list ? '' : face2(p)}<div class="zch">${chain(st, p, last)}</div></div>`).join('')}${tails}</div>`}</div>`;
  return `<div class="play2 ${st.tone}0${big ? ' zmany' : ''}${solo ? ' zsolo' : ''}${fresh === true ? ' zfresh' : ''}${st.done ? ' zend' : ''}">${up ? `<div class="zup">${st.say ? '' : face(folded ? [...st.pre.keys()][0] : st.upp || st.src)}<span>${up}</span></div>` : ''}<p class="hl ${st.done ? 'res0' : st.tone}">${head}</p>${body}</div>`;
}
/* 从牌分到各行的线；四人以上只画一个箭头 */
function fork(root) {
  const s = root.querySelector('.zfan'), bd = root.querySelector('.zbd'); if (!s) return; const R = box(bd); if (!R.width) return; const a = box(root.querySelector('.zsc')), x0 = a.right - R.left + 4, y0 = (a.top + a.bottom) / 2 - R.top, rows = [...root.querySelectorAll('.zlns .zln:not(.ztail)')], tl = root.querySelector('.zmw'); s.setAttribute('viewBox', `0 0 ${R.width} ${R.height}`);
  s.innerHTML = (tl ? [tl] : rows).map(el => { const b = box(el), x = b.left - R.left - 4, y = (b.top + b.bottom) / 2 - R.top, on = tl || el.classList.contains('on') || rows.length === 1 ? 'on' : '', m = (x0 + x) / 2; return `<path class="${on}" pathLength="1" d="M${x0} ${y0}C${m} ${y0} ${m} ${y} ${x - 8} ${y}"/><path class="tip ${on}" d="M${x} ${y}l-11-7v14z"/>`; }).join('');
}
/* 一行放不下：先把箭头收短、去掉箭头上的字，再把最早的几张收成 +N，最新的一直看得到。+N 放在最后收起的那一步的位置，前面留着的结果先后不乱 */
function squeeze(root) {
  root.classList.add('zms');
  for (const c of root.querySelectorAll('.zch')) { const over = () => c.scrollWidth > c.clientWidth + 1; if (over()) c.classList.add('ztight'); let n = 0, mo = null;
    for (let l; over() && (l = c.querySelectorAll('.znd')).length > 1;) { if (!mo) { mo = document.createElement('button'); mo.className = 'zmo'; mo.setAttribute('aria-label', '看全部'); mo.onclick = () => logs(null, reel); } const x = l[0], a = x.nextElementSibling, z = a?.classList.contains('zcn0') ? a : x.previousElementSibling; if (z?.classList.contains('zcn0')) z.remove(); x.replaceWith(mo); mo.textContent = '+' + ++n; } }
  root.classList.remove('zms');
}
/* 竖排小格里的结果宽过小格时（−1 出局、不能响应突袭）：先收紧留白、缩小字号；缩到看不清还放不下，就折行 */
function snug(root) {
  const m = innerWidth <= 820, low = m ? 10 : 13;
  for (const r of root.querySelectorAll('.zti .zrz,.zti .znd.zhp')) {
    const W = r.closest('.zti').clientWidth - (m ? 2 : 10), t = r.matches('.zrz') ? r : r.querySelector('b'), over = () => r.offsetWidth > W; r.classList.remove('zsnug', 'ztwo'); r.style.maxWidth = t.style.fontSize = ''; if (!over()) continue;
    r.classList.add('zsnug'); const f0 = parseFloat(getComputedStyle(t).fontSize); let f = f0;
    const shrink = min => { while (over() && f > min) t.style.fontSize = (f = Math.max(min, f - .5)) + 'px'; };
    shrink(low); if (over()) { r.classList.add('ztwo'); t.lastChild.data = t.lastChild.data.replace(/(\d) (?=[张枚点级])/g, '$1\u00a0'); r.style.maxWidth = W + 'px'; t.style.fontSize = (f = Math.min(f0, m ? 11 : 15)) + 'px'; while (t.scrollWidth > t.clientWidth + 1 && f > 9) t.style.fontSize = (f -= .5) + 'px'; }
  }
}
/* 画出现在这一幕。头一回画时，牌从出牌的人那里飞过来 */
let drawn = 0, fitKey = '';
function paint() {
  const el = $('played'); if (mu?.off) $('muse')?.classList.remove('on'); else if (mu) requestAnimationFrame(museAt); if (!now) { el.innerHTML = ''; return; } const fresh = !now.shown && !calm, last = calm ? 1e9 : drawn, mine = r => { const x = from; from = null; return x || r; }; const spread = now.on && now.lanes.has(now.on) && wide(now, now.on) ? now.on : null, opens = spread && spread !== now.spread && !calm; now.spread = spread; now.shown = true; drawn = add.n; el.innerHTML = stageHTML(now, false, last, fresh || (opens ? 2 : false)); size();
  if (fresh && !now.pool) { const c = el.querySelector('.zsc>.card'); if (c) enter(c, now.src === me ? mine(seatBox(me)) : seatBox(now.src)); }
  for (const l of now.lanes.values()) for (const n of l.n) if (n.id > last && n.c) { const x = el.querySelector(`[data-n="${n.id}"]`); if (x) { x.classList.remove('znw'); enter(x, n.deck ? box($('clock')) : n.p === me ? mine(seatBox(me)) : seatBox(n.p)); } }
}
/* 台面剩的高度放不下，就整块缩小，不让操作区切掉；再把一行里放不下的收起来 */
function size() { const w = $('played').firstElementChild, S = $('stage'); fitKey = `${S.clientWidth},${S.clientHeight}`; if (!w) return; w.style.zoom = ''; snug(w); const k = (S.clientHeight - (innerWidth > 820 ? 0 : 7)) / w.offsetHeight; if (k < 1) { w.style.zoom = Math.max(.5, k).toFixed(3); snug(w); /* 整块缩小后小格变宽，重排一次 */ } squeeze($('played')); fork($('played')); }
/* 操作区变高变矮、窗口变大变小时重排 */
function fit() { const S = $('stage'); if (!now || fitKey === `${S.clientWidth},${S.clientHeight}`) return; if (!now.pool) $('played').innerHTML = stageHTML(now); size(); }
function float(p, s, c) { const d = document.createElement('div'); d.className = 'pop ' + c + (c === 'harm' && s.length > 2 && s[0] !== '−' ? ' wd' : ''); d.textContent = s; seats[p.i].append(d); setTimeout(() => d.remove(), 1100); }
function hurt(p) { const e = seats[p.i]; e.classList.remove('hurt'); void e.offsetWidth; e.classList.add('hurt'); }
function banner(s) { const b = $('banner'); b.hidden = true; void b.offsetWidth; const t = 1500 * Math.max(.65, pace()); b.style.animationDuration = t + 'ms'; b.innerHTML = s; b.hidden = false; clearTimeout(banner.t); banner.t = setTimeout(() => { b.hidden = true; }, t); }
/* 牌从 r 的位置飞到自己的位置 */
function enter(el, r) { if (calm) return; const b = box(el); if (!b.width) return; el.animate([{transform: `translate(${r.left + r.width / 2 - b.left - b.width / 2}px,${r.top + r.height / 2 - b.top - b.height / 2}px) scale(.5)`, opacity: .2}, {opacity: 1, offset: .4}, {transform: 'none'}], {duration: 380 * pace(), easing: 'cubic-bezier(.2,.8,.3,1)'}); }
function fly(h, a, b, delay = 0, dx = 0) {
  if (calm || document.querySelectorAll('.fly').length > 10) return; const d = document.createElement('div'); d.className = 'fly'; d.innerHTML = h; document.body.append(d);
  const at = (r, x) => `translate(${r.left + r.width / 2 + x}px,${r.top + r.height / 2}px) translate(-50%,-50%)`;
  d.animate([{transform: at(a, 0) + ' scale(.35)', opacity: 0}, {opacity: 1, offset: .25}, {opacity: 1, offset: .75}, {transform: at(b, dx) + ' scale(.45)', opacity: 0}], {duration: 520 * pace(), delay: delay * pace(), easing: 'ease-in-out', fill: 'both'}).onfinish = () => d.remove();
}
/* 箭头：只在选目标时画。牌打出后，对谁、结果如何都写在台面上 */
function aims() {
  if (!req || !sel || !sel.targets.length) return []; const t = req.t === 'play' && !sel.skill && sel.cards[0] ? tone(G.kind(me, sel.cards[0])) : 'gold'; return sel.targets.filter(p => p !== me).map(p => [me, p, t, 'aim']);
}
/* 一名角色占的地方：自己算整块操作区的上沿；正在行动的人连同牌下的小标签一起算 */
function spot(p, R) {
  const r = seatBox(p), q = {l: r.left - R.left, t: r.top - R.top, r: r.right - R.left, b: r.bottom - R.top};
  if (p === me) { q.t = box($('mine')).top - R.top; q.b = R.height; } else if (p === G.cur && innerWidth > 820) q.b += 24; return q;
}
/* 电脑版画法：试遍两张牌各边的出入口和弯度，挑一条短、不穿过别人的牌、也不和已有的线挤在一起的 */
function curve(A, B, toMe, fromMe, walls, R, used, card) {
  const ports = (q, own) => own ? [.2, .46, .72, .98, 1.16, 1.34].map(k => [q.l + (q.r - q.l) * k, q.t - 5, 0, -1]) : [.24, .5, .76].flatMap(k => { const x = q.l + (q.r - q.l) * k, y = q.t + (q.b - q.t) * k; return [[q.l - 5, y, -1, 0], [q.r + 5, y, 1, 0], [x, q.b + 5, 0, 1], ...(k < .5 ? [] : [[x, q.t - 5, 0, -1]])]; });
  const inn = (q, x, y, m) => x > q.l - m && x < q.r + m && y > q.t - m && y < q.b + m; let best = null, low = 1e9; const tight = (q, own, o) => ports(q, own).filter(p => p[3] !== 1 || o.t - q.b > 46); // 自己和正上方那张牌只隔一条窄缝时，改从牌的侧面进出
  for (const [ax, ay, au, av] of toMe ? tight(A, false, B) : ports(A, fromMe)) for (const [bx, by, bu, bv] of fromMe ? tight(B, false, A) : ports(B, toMe)) { const D = Math.hypot(bx - ax, by - ay);
    let base = 0; for (const u of used) { if (Math.hypot(u[0][0] - ax, u[0][1] - ay) < 22) base += 160; }
    for (const h of [.2, .45, .8]) for (const k of [.2, .45, .8]) { if (D + base >= low) continue; const x1 = ax + au * Math.max(10, D * h), y1 = ay + av * Math.max(10, D * h), x2 = bx + bu * Math.max(10, D * k), y2 = by + bv * Math.max(10, D * k), pt = []; let c = base, len = 0, turn = 0, was = null;
      for (let i = 0; i <= 28 && c + len < low; i++) { const v = i / 28, u = 1 - v, x = u * u * u * ax + 3 * u * u * v * x1 + 3 * u * v * v * x2 + v * v * v * bx, y = u * u * u * ay + 3 * u * u * v * y1 + 3 * u * v * v * y2 + v * v * v * by, o = pt[i - 1]; pt.push([x, y]);
        if (o) { len += Math.hypot(x - o[0], y - o[1]); const an = Math.atan2(y - o[1], x - o[0]); if (was !== null) turn += Math.abs(Math.atan2(Math.sin(an - was), Math.cos(an - was))); was = an; }
        if (walls.some(q => inn(q, x, y, 11)) || inn(A, x, y, 1) || inn(B, x, y, 1)) c += 500; if (x < 10 || x > R.width - 10 || y < 46) c += 300; if (i > 5) for (const w of used) if (w.some(z => Math.abs(z[0] - x) < 11 && Math.abs(z[1] - y) < 11)) c += 30; if (inn(card, x, y, 0)) c += 9; }
      c += len + turn * turn * 36 + Math.max(0, 34 - len) * 14; if (c < low) { low = c; best = pt; } } }
  return best;
}
/* 手机画法：座位挨得很紧，绕着走反而乱，直接从牌的正中心连到牌的正中心 */
function straight(a, b, R) {
  const [p, q] = [a, b].map(x => { const r = seatBox(x); return [(r.left + r.right) / 2 - R.left, (r.top + r.bottom) / 2 - R.top]; }), n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3) + 2;
  return Array.from({length: n + 1}, (_, i) => [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n]);
}
let meTop = 0;
function drawArrows(list, still) {
  const s = $('lines'), R = box($('game')), small = innerWidth <= 820, keep = new Set(list.map(([a, b, t, id]) => `${id}-${a.i}-${b.i}-${t}`)); s.setAttribute('viewBox', `0 0 ${R.width} ${R.height}`);
  for (const [k, g] of arrows) if (still || !keep.has(k)) { arrows.delete(k); if (still) g.remove(); else { g.classList.add('out'); setTimeout(() => g.remove(), 240); } }
  const at = new Map(G.ps.map(p => [p, spot(p, R)])), C = box($('played')), M = box($('mine')), mine = {l: M.left - R.left, r: M.right - R.left, t: M.top - R.top + 8, b: R.height};
  for (const [a, b, t, id] of list) {
    const key = `${id}-${a.i}-${b.i}-${t}`; if (arrows.has(key)) continue; const A = at.get(a), B = at.get(b);
    const pt = small ? straight(a, b, R) : curve(A, B, b === me, a === me, G.ps.filter(p => p !== a && p !== b && p !== me).map(p => at.get(p)).concat(mine), R, [...arrows.values()].map(g => g.pts), {l: C.left - R.left, r: C.right - R.left, t: C.top - R.top, b: C.bottom - R.top});
    const len = pt.reduce((n, q, i) => i ? n + Math.hypot(q[0] - pt[i - 1][0], q[1] - pt[i - 1][1]) : 0, 0), k = Math.min(small ? .72 : 1, Math.max(.55, len / 46)), [x, y] = pt[pt.length - 1]; let j = pt.length - 2; while (j > 1 && Math.hypot(pt[j][0] - x, pt[j][1] - y) < 15 * k) j--;
    const an = Math.atan2(y - pt[j][1], x - pt[j][0]) * 180 / Math.PI, d = 'M' + pt.slice(0, j + 1).map(q => q.map(n => n.toFixed(1)).join(' ')).join('L');
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', `ar ${t}${still ? ' still' : ''}`); g.innerHTML = `<path class="u" pathLength="1" d="${d}"/><path class="l" pathLength="1" d="${d}"/><path class="h" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${an.toFixed(1)}) scale(${k.toFixed(2)})" d="M1 0L-19-11l4 11-4 11z"/>`; g.pts = pt; s.append(g); arrows.set(key, g);
  }
}
/* 正要用属性伤害打一名横置的人，或正看着其中一人：把会一起受伤的人标出来 */
function caught() {
  if (!G) return; const c = req && req.t === 'play' && sel && !sel.skill && sel.cards[0], k = c && G.kind(me, c), hit = c && (k === 'blaze' || (k === 'hit' && c.nat)) && sel.targets.find(p => p.link), at = hit || (tipEl && tipEl.dataset.p && G.ps[tipEl.dataset.p]), on = !!(at && at.link && at.alive);
  G.ps.forEach((p, i) => seats[i].classList.toggle('tied', on && p !== at && p.link && p.alive));
}
addEventListener('resize', () => { if (G && !$('game').hidden) { render(); drawArrows(aims(), true); } });

/* ---------- 询问玩家 ---------- */
const only = r => !r.bare && (r.t === 'give' ? r.list.length === r.n : r.t === 'cards' && r.list.length === 1 && r.min <= 1 && r.max >= 1); // 能选的牌刚好够数：先替玩家选上。r.bare 是规则那边说了别替玩家选
let askAt = 0, endArm = false, endT = 0; // askAt：这次询问出现的时刻；endArm：还有牌能用时，“结束回合”已经点过一下
const early = () => only(req) && (req.t !== 'give' || req.to.length === 1) && performance.now() - askAt < 350; // 刚弹出就点到的“确定”多半是上一步的连点，不算
function arm() { endArm = true; clearTimeout(endT); endT = setTimeout(() => { if (endArm) { endArm = false; if (req) render(); } }, 4000); SND.play('nope'); render(); }
function ask(p, r) {
  if (r.poll && mute.has(r.poll)) return Promise.resolve(r.none);
  if (!net && (auto || skipAll)) return wait(auto && !skipAll ? 200 * SPEED[opt.speed][1] : 0).then(() => r.ai ? r.ai() : r.none ?? null);
  if (r.t === 'cards' && G.ph === 'drop' && G.cur === me) VO.say('n/drop');
  if (pileOpen() && document.body.classList.contains('net')) close(); // 联机不停，轮到自己选时让出画面
  return new Promise(resolve => { req = {...r, resolve}; sel = {cards: only(r) ? r.list.slice() : [], targets: r.t === 'give' && r.to.length === 1 ? r.to.slice() : [], skill: null}; endArm = false; askAt = performance.now(); stale(); if (r.t !== 'play') { const b = base(); SND.play(b && b.tone === 'harm' && b.lanes.has(me) && r.t === 'cards' ? 'askhit' : 'ask'); if (b && b.lanes.has(me) && !(now && now.lanes.has(me))) now = b; if (now && !now.fin && !now.pool) { now.on ||= now.lanes.size === 1 ? [...now.lanes.keys()][0] : null; now.wait = [me, /打出【闪身】/.test(r.title) ? '出闪身？' : /【拨雾】/.test(r.title) ? '出拨雾？' : /打出【突袭】|再使用一张【突袭】/.test(r.title) ? '出突袭？' : '等你选']; paint(); } }
    const pool = base()?.pool; if (innerWidth > 820 && r.t === 'cards' && pool && r.list.every(c => pool.some(x => x.c === c))) { now = base(); req.pool = true; }
    else if (r.kinds) kinds(); else if (r.t === 'pick' || (r.t === 'cards' && (r.reorder || !r.list.every(c => me.hand.includes(c))))) tray(); render(); seek(); });
}
function answer(v) { if (!pinned) tipHide(); const r = req; if (!r) return; req = null; sel = null; if (now && now.wait) { now.wait = null; paint(); } if (r.tray) $('modal').hidden = true, modalClose = null; render(); r.resolve(v); }
/* 同类只能选一张时（r.kin），点了同类的另一张，就把原来那张换下来 */
const rival = (r, l, c) => r.kin && l.find(x => x !== c && r.kin[r.list.indexOf(x)] === r.kin[r.list.indexOf(c)]);
/* 弹层里的牌按现在在哪分组，每组一个底色：手牌、装备区、判定区；别处的牌（弃牌堆、角色牌上的）不标 */
const ZONES = [['hand', '手牌'], ['gear', '装备区'], ['judge', '判定区'], ['', '']];
const zoneOf = c => G.ps.some(p => p.hand.includes(c)) ? 0 : G.ps.some(p => G.eqs(p).includes(c)) ? 1 : G.ps.some(p => p.judge.some(j => j.c === c) || G.mech(p, 'j').some(x => x.c === c)) ? 2 : G.ps.some(p => G.mech(p).some(x => CD.SLOTS[x.at] && x.c === c)) ? 1 : 3;
function tray() { // 不在手牌里的牌，用弹层挑；要选几张都在这一个弹层里选完
  const r = req; r.tray = true; const pick = r.t === 'pick', one = pick && !r.n, min = pick ? r.n || 1 : r.min, max = pick ? r.n || 1 : r.max, backs = pick ? Array.from({length: r.hand}, () => ({})) : [], zs = new Map([...backs.map(c => [c, 0]), ...(pick ? r.eq : r.show || r.list).map(c => [c, zoneOf(c)])]), all = [...zs.keys()].sort((a, b) => zs.get(a) - zs.get(b)); let S = only(r) ? r.list.slice() : [];
  const face = c => { const i = all.indexOf(c), h = backs.includes(c) ? `<button class="card back" data-i="${i}" aria-label="一张手牌"></button>` : cardHTML(c, r.show && !r.list.includes(c) ? 'no' : '', 'button', `data-i="${i}"${r.show && !r.list.includes(c) ? ' disabled' : ''}`); return r.by ? `<span class="own">${h}<em>${r.by[r.list.indexOf(c)]}</em></span>` : h; };
  modal(`<h2 class="q">${pict(r.title)}</h2><div class="zones">${ZONES.map(([k, n], z) => { const l = all.filter(c => zs.get(c) === z); return l.length ? `<section class="zone"${k ? ` data-z="${k}" aria-label="${n}"` : ''}>${k ? `<h3>${n}<small>${l.length} 张</small></h3>` : ''}<div class="cards">${l.map(face).join('')}</div></section>` : ''; }).join('')}</div>${one ? '' : `<div class="row">${max > 1 ? '<span class="sofar" id="tc" aria-live="polite"></span>' : ''}${r.opt ? `<button id="tn">${r.reorder ? '顺序不变' : '不选'}</button>` : ''}<button class="ok" id="ty">确定</button></div>`}`, 'tray', null);
  const bs = [...$('sheet').querySelectorAll('.card')], draw = () => { bs.forEach((b, i) => { const on = S.includes(all[i]); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); if (r.order && on) b.dataset.n = S.indexOf(all[i]) + 1; else delete b.dataset.n; }); if (one) return; $('ty').disabled = S.length < min || S.length > max; if (max > 1) $('tc').textContent = `已选 ${S.length} 张，${min === max ? `要选 ${max} 张` : `最多 ${max} 张`}`; };
  bs.forEach((b, i) => b.onclick = () => { const c = all[i]; if (one) { SND.play('pick'); answer(backs.includes(c) ? 'hand' : c); return; } const x = rival(r, S, c); if (S.includes(c)) S = S.filter(y => y !== c); else if (x) S[S.indexOf(x)] = c; else if (max === 1) S = [c]; else if (S.length < max) S.push(c); else { SND.play('nope'); return; } SND.play('pick'); draw(); });
  if (!one) { $('ty').onclick = () => { if (!early()) answer(pick ? S.map(c => backs.includes(c) ? 'hand' : c) : S); }; if (r.opt) $('tn').onclick = () => answer([]); } draw();
}
/* 选一种牌名：摆出牌面来挑 */
function kinds() {
  const r = req; r.tray = true; modal(`<h2 class="q">${pict(r.title)}</h2><div class="cards kinds">${r.opts.map(([k, n], i) => vCard(k, ` data-i="${i}" aria-label="${n}"`).replace('<div', '<button').replace(/div>$/, 'button>')).join('')}</div>${r.opt ? '<div class="row"><button id="tn">不发动</button></div>' : ''}`, 'tray', null);
  $('sheet').querySelectorAll('.kinds .card').forEach(b => { b.onclick = () => { SND.play('pick'); answer(r.opts[b.dataset.i][0]); }; }); if (r.opt) $('tn').onclick = () => answer(null);
}
const span = (a, b) => a === b ? a : b > 9 ? `至少 ${a}` : `${a}–${b}`;
/* 当前可选的牌、目标与是否可以确定 */
function state() {
  const o = {cards: [], targets: [], ok: false, title: '', sub: ''}; if (!req) return o; const r = req;
  if (r.t === 'yes') return {...o, title: r.title, ok: true};
  if (r.t === 'cards') return {...o, cards: r.list, title: r.title, sub: r.pool ? '点台面上亮着的牌。' : '', ok: sel.cards.length >= r.min && sel.cards.length <= r.max, max: r.max};
  if (r.t === 'option') return {...o, title: r.title};
  if (r.t === 'targets') return {...o, targets: r.list, title: r.title, ok: sel.targets.length >= r.min && !(r.sole && G.sole(sel.targets)), tmax: r.max};
  if (r.t === 'give') { const cs = sel.cards, [q] = sel.targets, left = r.n - cs.length; return {...o, cards: r.list, targets: r.to, max: r.n, tmax: 1, title: r.title, ok: !left && !!q, sub: !left && q ? (r.say || '把#交给@。').replace('#', cs.map(c => kn(c.k)).join('')).replace('@', q.n) : left ? `${cs.length || q ? '再选' : '选'} ${left} 张手牌${q ? '' : '和一名角色'}。` : '再选一名角色。'}; }
  if (r.t !== 'play') return o;
  if (sel.skill) { const s = sel.skill, a = s.act, c = a.cards, t = a.targets, cmin = c ? num(c.min, G, me) : 0, cmax = c ? num(c.max, G, me) : 0, tmin = t ? num(t.min, G, me, sel.cards) : 0, tmax = t ? num(t.max, G, me, sel.cards) : 0; o.max = c ? cmax : 0; o.tmax = tmax; o.title = `「${s.n}」`; o.sub = ([cmax ? `选 ${span(cmin, cmax)} 张牌` : '', t && (tmax || !cmin) ? `选 ${span(tmin, tmax)} 名角色` : ''].filter(Boolean).join('，再') || '按确定发动') + '。' + (TOUCH ? '点上面的' : '指着') + '技能名看说明。';
    if (c) o.cards = me.hand.filter(x => c.f(G, me, x)); if (t && tmax && sel.cards.length >= cmin) o.targets = G.alive().filter(q => t.f(G, me, q, sel.cards)); o.ok = sel.cards.length >= cmin && sel.targets.length >= tmin && sel.targets.length <= tmax && !(a.hit && G.sole(sel.targets)) && (!a.valid || a.valid(G, me, sel.cards, sel.targets)); if (!o.ok && a.bad && (sel.targets.length > 1 || !a.targets && sel.cards.length > 1)) o.sub = a.bad + '。'; return o; }
  o.cards = me.hand.filter(c => G.usable(me, c)); o.max = 1; const c = sel.cards[0];
  if (sel.peek && !c) return {...o, title: `${kn(sel.peek.k)}现在不能用`, sub: G.why(me, sel.peek) + '。'};
  if (sel.why && !c) return {...o, title: `「${sel.why.n}」${sel.why.act ? '现在不能用' : '不用点'}`, sub: G.whySkill(me, sel.why) + '。'};
  if (endArm && !c) return {...o, title: '还有牌能用，真的结束？', sub: `再点一次就结束${me.t.extra ? '这个阶段' : '回合'}，点牌可以接着出。`};
  if (!c) return {...o, title: '轮到你出牌', sub: o.cards.length ? '选一张亮着的牌，或点金色的技能。' : `没有能用的牌了，可以结束${me.t.extra ? '这个阶段' : '回合'}。`};
  const k = G.kind(me, c), sp = G.spec(me, c, k); o.title = `【${KINDS[k].n}】`; o.sub = KINDS[k].d; if (sp.auto) o.ok = true; else { o.targets = sp.list; o.tmax = sp.max; o.ok = sel.targets.length >= sp.min && sel.targets.length <= sp.max && !G.sole(sel.targets); if (G.sole(sel.targets)) o.sub = `${sel.targets[0].n}翻面时不能是唯一目标，再选一名。`; } return o;
}
function autoTarget() { const s = state(); if (req && req.t === 'play' && !sel.targets.length && s.targets.length === 1 && s.tmax >= 1) sel.targets = s.targets.slice(); }
function clickCard(c) { if (!req || !sel || req.tray) return; endArm = false; const s = state(); let snd = 'pick'; if (sel.cards.includes(c)) { sel.cards = sel.cards.filter(x => x !== c); snd = 'drop'; } else if (s.cards.includes(c)) { const x = rival(req, sel.cards, c); if (x) sel.cards[sel.cards.indexOf(x)] = c; else if (s.max === 1) sel.cards = [c]; else if (sel.cards.length < s.max) sel.cards.push(c); else return; } else { if (req.t === 'play' && !sel.skill) { sel = {cards: [], targets: [], skill: null, peek: c}; SND.play('nope'); render(); } return; } sel.peek = sel.why = null; SND.play(snd); if (req.t === 'play' && !(sel.skill && sel.skill.act.valid)) sel.targets = []; autoTarget(); render(); }
function clickSeat(p) { const s = req && sel ? state() : null; if (s && s.targets.includes(p)) { if (sel.targets.includes(p)) sel.targets = sel.targets.filter(x => x !== p); else { if (s.tmax === 1) sel.targets = [p]; else if (sel.targets.length < s.tmax) sel.targets.push(p); } SND.play('aim'); render(); } else if (G) detail(p); }
function confirm() { const s = state(); if (!req || !s.ok || early()) return; SND.play('ok'); const r = req, pe = cardEl.get(sel.cards[0]); from = pe ? box(pe) : null; if (r.t === 'yes') answer(true); else if (r.t === 'cards') answer(sel.cards); else if (r.t === 'targets') answer(sel.targets); else if (r.t === 'give') answer({cards: sel.cards, targets: sel.targets}); else if (r.t === 'play') answer(sel.skill ? {skill: sel.skill.id, cards: sel.cards, targets: sel.targets} : {card: sel.cards[0], targets: sel.targets}); }
function cancel() { if (!req || req.tray) return; SND.play('cancel'); endArm = false; const r = req; if (r.t === 'play') { sel = {cards: [], targets: [], skill: null}; render(); } else if (r.t === 'yes') answer(false); else if (r.t === 'option') { if (r.opt) answer(null); } else if (r.opt) answer(r.t === 'give' ? null : []); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && pinned) { tipHide(); return; } if (!$('modal').hidden) { if (e.key === 'Escape' && modalClose) modalClose(); return; } if ($('game').hidden || !$('life').hidden) return; if (e.key === 'Enter' && document.activeElement.tagName !== 'BUTTON') confirm(); else if (e.key === 'Escape') cancel(); });

/* ---------- 说明气泡：牌、装备、技能、角色。电脑上悬停弹出，停满 2 秒固定；手机上点一下就固定，点别处收起 ---------- */
const TOUCH = matchMedia('(hover: none)').matches, KN = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [v.n, k])), SK = {}; for (const h of Object.values(HEROES)) for (const k of h.skills) SK[k.id] = k; SK.scout = CD.SCOUT;
const SN = Object.fromEntries(Object.values(SK).map(k => [k.n, k.id])), TYPE = {b: '基本牌', t: '锦囊牌', d: '延时锦囊牌', e: '装备牌'};
/* 文字里的牌名、技能名可以指着看说明；记录里再标出人名和花色 */
function rich(t, log) {
  t = t.replace(/【([^】·]+)(·.)?】([♠♥♦♣])?(10|[2-9AJQK])?/g, (m, n, x = '', u, r = '') => `<span class="kw"${KN[n] ? ` data-k="${KN[n]}"` : ''}>${log ? n + x : `【${n}${x}】`}${u ? `<b class="${/[♥♦]/.test(u) ? 'rd' : ''}">${u}${r}</b>` : ''}</span>${u ? '' : r}`).replace(/「([^」]+)」/g, (m, n) => { const sk = SN[n] || SN[n.split('·')[0]]; return sk || KN[n] ? `<span class="kw sk1" data-${sk ? 's' : 'k'}="${sk || KN[n]}">${log ? n : m}</span>` : m; });
  return log && G ? G.ps.reduce((a, p) => a.replace(new RegExp(`〔${p.n}〕|${p.n}(?![^<]*>)`, 'g'), `<b class="pn${p === me ? ' me' : ''}">${p === me ? '你' : p.n}</b>`), t).replace(/〔([^〕]+)〕/g, '$1') : t;
}
/* 提示里的牌名配小图，人名配头像，技能名配星标 */
const pict = t => { t = rich(t).replace(/<span class="kw" data-k="(\w+)">/g, (m, k) => m + ART.icon(k)).replace(/<span class="kw sk1"[^>]*>/g, m => m + ic('skill')); return G ? G.ps.reduce((a, p) => a.replace(new RegExp(`${p.n}(?![^<]*>)`, 'g'), `<span class="pw">${fc(p)}${p.n}</span>`), t) : t; };
const chips = st => `<div class="chs">${st.map(x => `<span>${/^判定区|^【/.test(x) ? '' : ic(/^翻面/.test(x) ? 'flip' : 'mark')}<div>${pict(x)}</div></span>`).join('')}</div>`;
const seatStats = p => `<div class="sts"><span class="hpv">${p.veil ? '<b>体力未公开</b>' : Array.from({length: p.max}, (_, i) => `<i class="${i < p.hp ? '' : 'off'}"></i>`).join('')}${p.veil ? '' : `<b>${Math.max(0, p.hp)}/${p.max}</b>`}</span>${[p.shield && ['shield', '护盾', p.shield], ['hand', '手牌', p.hand.length], ['range', '攻击范围', G.range(p)], p !== me && p.alive && me.alive && ['dist', '和你距离', G.dist(me, p)]].filter(Boolean).map(([k, n, v]) => `<span>${ic(k)}${n}<b>${v}</b></span>`).join('')}</div>`;
const SH = {}; for (const h of Object.values(HEROES)) for (const k of h.skills) SH[k.id] = h;
const skillTip = k => { const h = SH[k.id || ''] || SH[k.from]; if (!h) return `<div class="tk c">${mark('keeper')}<div><div class="t1"><b>${k.n}</b><em>八人局掌灯人的技能</em></div>${skHTML(k.d)}</div></div>`; return `<div class="tk"><span class="fc" style="--f:${FAC[h.fac]}">${ART.face(h.id)}</span><div class="t1"><b>${k.n}</b><em>${h.n}的技能</em></div></div>${skHTML(k.d)}`; };
const cardTip = k => { const v = KINDS[k]; return `<div class="tk c">${ART.icon(k)}<div><div class="t1"><b>${v.n}</b><em>${v.slot ? CD.SLOTS[v.slot] : TYPE[v.type]}</em></div><p>${v.d}</p></div></div>`; };
function roleTip(p) {
  if (p.shown || p === me) return `<div class="tk c">${mark(p.role)}<div><div class="t1"><b>${ROLES[p.role].n}</b><em>${p === me ? '你' : p.n}</em></div><p>${ROLES[p.role].goal}。</p></div></div>${goal(p.role)}`;
  const g = guess[p.i]; return `<div class="t1"><b>${g ? '你猜是' + ROLES[g].n : '身份未知'}</b></div><p>${g === 'snuff' && tagged.has(p.i) ? '对掌灯人动过手，自动标的。点一下换成别的猜测。' : g ? '点一下换成别的猜测。' : '点一下，记下你猜的身份。'}</p><div class="goal">${['snuff', 'guard', 'loner'].map(r => `<span class="g1${r === g ? ' cur' : ''}">${mark(r)}<b>${ROLES[r].n}</b></span>`).join('')}</div>`;
}
function seatTip(p) {
  const k = p.shown || p === me ? p.role : guess[p.i], r = p.shown || p === me ? ROLES[k].n : k ? `你猜是${ROLES[k].n}` : '身份未知', e = G.eqs(p), st = status(p);
  return `<div class="tk">${fc(p)}<div class="t1">${p.veil ? '' : seal(facOf(p))}<b>${hd(p).n}</b><em>${hd(p).title}</em></div><i class="idt">${k ? mark(k) : ic('eye')}${r}</i></div>${seatStats(p)}${TOUCH ? `<button class="full" data-full="${p.i}">看完整角色牌</button>` : ''}${net?.link(p.i) || ''}${e.length ? `<p class="t3">${e.map(c => `<span>${ART.icon(c.k)}${KINDS[c.k].n}</span>`).join('')}</p>` : ''}${st.length ? chips(st) : ''}${p.sk.map(k => `<div class="t4${asleep(p, k) ? ' zz' : ''}"><b>${k.n}${asleep(p, k) ? '<small>未生效</small>' : ''}</b><div>${skHTML(k.d)}</div></div>`).join('')}`;
}
/* “还有 N 项”的气泡：只说收起来的那几个标记 */
function foldTip(p) { const l = folded(p); return l.length ? `<div class="tk">${fc(p)}<div class="t1"><b>${hd(p).n}</b><em>收起的 ${l.length} 个标记</em></div></div><div class="mks">${l.map(x => `<div><i>${x.t}</i><p>${pict(x.say)}</p></div>`).join('')}</div>${TOUCH ? `<button class="full" data-full="${p.i}">看完整角色牌</button>` : ''}${net?.link(p.i) || ''}` : ''; }
const heroTip = h => `<div class="tk"><span class="fc" style="--f:${FAC[h.fac]}">${ART.face(h.id)}</span><div class="t1"><b>${h.n}</b><em>${h.title}</em></div></div>${h.skills.map(k => `<div class="t4"><b>${k.n}</b><div>${skHTML(k.d)}</div></div>`).join('')}`;
/* 阶段条的气泡：这一阶段做什么，场上谁有技能在这时发动 */
function phTip(k) {
  const [, , n, i, d, hs] = PH.find(x => x[0] === k), l = G ? G.alive().flatMap(p => p.sk.filter(s => hs.some(h => s[h])).map(s => `<span>${fc(p)}${p === me ? '你' : p.n}「${s.n}」</span>`)) : [];
  return `<div class="tk c">${ic(i)}<div><div class="t1"><b>${n}阶段</b></div><p>${rich(d)}</p></div></div>${l.length ? `<p class="t3">${l.join('')}</p>` : ''}`;
}
const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true; document.body.append(tip);
let tipEl = null, tipW = null, tipT = 0, tipM = 0, swallow = false, pinT = 0, pinned = false; // tipW：等着弹出的元素；tipM：鼠标上次移动的时刻；pinned：鼠标停满 PIN 毫秒，气泡固定住，点别处才收
const PIN = 2000;
const tipFind = t => t.closest ? t.closest('[data-tg],[data-mk],[data-ph],[data-k],[data-h],[data-ro],.no[data-no],[data-s],.role[data-r],.seat[data-p],#game .av[data-i],#game .ztg[data-i]') : null;
function tipHTML(e) { const d = e.dataset; if (d.tg) return `<div class="tk c">${mark('snuff')}<div><div class="t1"><b>自动标记</b><em>${opt.tag === false ? '已关' : '已开'}</em></div><p>${TAGS}</p></div></div>`; if (d.mk) return G ? foldTip(G.ps[d.mk]) : ''; if (d.ph) return phTip(d.ph); if (d.h) return heroTip(HEROES[d.h] || CD.VEIL); if (d.ro) return `<div class="tk c">${mark(d.ro)}<div><div class="t1"><b>${ROLES[d.ro].n}</b><em>${e.closest('#home') ? `${opt.n === 8 ? '八' : '五'}人局里有 ${CD.SETUPS[opt.n].filter(r => r === d.ro).length} 名` : '你'}</em></div><p>${ROLES[d.ro].goal}。</p></div></div>${goal(d.ro)}`; if (d.no) return `<div class="tk c">${mark('keeper')}<div><div class="t1"><b>${d.no} 号位</b><em>你</em></div><p>从掌灯人开始按行动顺序数。${+d.no === 1 ? '你每轮最先行动。' : `你每轮第 ${d.no} 个行动，和掌灯人的距离是 ${Math.min(d.no - 1, opt.n - d.no + 1)}。`}</p></div></div>`; if (d.j && G) { const p = G.ps[d.j]; return cardTip(d.k) + `<p class="t3"><span>${fc(p)}在${p === me ? '你' : p.n}的判定区，这张是 ${d.f}</span></p>`; } if (d.k) return cardTip(d.k); if (d.r) return G ? roleTip(G.ps[d.r]) : ''; if (d.s) return SK[d.s] ? skillTip(SK[d.s]) : ''; return G ? seatTip(G.ps[d.p ?? d.i]) : ''; }
function tipShow(e) {
  const h = tipHTML(e); if (!h) return; tipEl = e; put(tip, h); tip.hidden = false; tipPlace(e);
}
function tipPlace(e) {
  const r = box(e), w = tip.offsetWidth, H = tip.offsetHeight, D = document.documentElement, W = Math.min(innerWidth, D.clientWidth), V = Math.min(innerHeight, D.clientHeight) /* 手机上有东西飞出屏幕时 innerWidth 会变大 */, m = 8; let x = r.left + r.width / 2 - w / 2, y = (e.closest('#mine') ? box($('mine')).top : r.top) - H - 10; // 自己这边的气泡浮在操作区上方，不挡提示和按钮
 
  if (y < m) { if (r.bottom + H + 10 < V - m) y = r.bottom + 10; else { y = Math.max(m, Math.min(V - H - m, r.top)); x = r.right + 10 + w < W ? r.right + 10 : r.left - w - 10; } }
  tip.style.left = Math.max(m, Math.min(W - w - m, x)) + 'px'; tip.style.top = y + 'px';
}
/* 弹出后大小又变了（多出“已固定”那行、字体刚到、内容更新），重新摆一次，免得出屏 */
new ResizeObserver(() => { if (!tip.hidden && tipEl && tipEl.isConnected) tipPlace(tipEl); }).observe(tip);
function tipHide() { clearTimeout(tipT); clearTimeout(pinT); pinned = false; tip.className = ''; tipEl = tipW = null; tip.hidden = true; caught(); }
function tipSync() { if (pinned) { const h = tipEl.isConnected && tipHTML(tipEl); if (h) put(tip, h); return; } if (tipEl) { if (tipEl.isConnected) tipShow(tipEl); else tipHide(); } }
/* 台面上的牌会自己换到鼠标下面，鼠标动了才算指着它 */
const inStage = t => !!t && $('played').contains(t);
function hover(e) { if (e.pointerType === 'touch' || pinned) return; const mv = e.type === 'pointermove', t = tipFind(e.target); if (mv) { tipM = performance.now(); if (!inStage(t)) return; } if (t && (t === tipEl || t === tipW)) return; if (!mv || t) tipHide(); if (!t || (!mv && inStage(t))) return; tipW = t; const d = t.dataset.p || t.dataset.i ? 450 : 220; tipT = setTimeout(() => { if (!t.isConnected) return; tipShow(t); caught(); if (tipEl) { tip.style.setProperty('--pin', PIN - d + 'ms'); tip.className = 'wait'; } }, d); pinT = setTimeout(() => { if (tipEl === t && t.isConnected) { pinned = true; tip.className = 'pin'; } }, PIN); }
document.addEventListener('pointerover', hover); document.addEventListener('pointermove', hover);
/* 正在看台面上的说明时，结算停下来等，最多 8 秒 */
async function reading(g) { while (g === G && !document.body.classList.contains('net') && !$('modal').hidden && /zrep|pile/.test($('sheet').parentNode.className)) await wait(100); /* 单人局看回放、看弃牌堆时停住，联机不停 */ while (g === G && !G.over && inStage(tipEl) && performance.now() - tipM < 8000) await wait(80); }
document.addEventListener('pointerdown', e => { if (pinned && tip.contains(e.target)) return; const shut = pinned && e.target === $('modal'); /* 固定的气泡叠在弹窗上时，点空白先只收气泡 */ const was = pinned ? tipEl : null; tipHide(); swallow = shut; tap = null; if (e.pointerType !== 'touch') return; tipM = performance.now(); const t = tipFind(e.target); if (!t) return; tap = {t, was}; tipT = setTimeout(() => { tap = null; swallow = true; tipPin(t); }, 420); });
for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => clearTimeout(tipT)); document.addEventListener('scroll', () => { if (!pinned) tipHide(); }, true);
/* 手机上点一下：说明弹出并固定。点了本来就有用处的（正要选的牌和角色、能发动的技能、按钮）照常操作，不弹，长按才看 */
let tap = null; // 这次触摸按在哪个有说明的元素上；was：按下之前固定着谁的气泡，再点同一个就是收起
function tipPin(e) { tip.className = 'pin'; tipShow(e); if (tipEl === e) pinned = true; else tip.className = ''; }
/* 点下去算什么：use 只操作，both 又操作又看说明，tip 只看说明 */
function tapKind(t, at) {
  const play = req && sel && !req.tray && req.t === 'play';
  if (t.matches('.seat .role')) { const p = G.ps[t.dataset.r]; return p.shown || p === me ? 'tip' : 'both'; }
  const seat = t.closest('.seat'); if (seat) return req && sel && state().targets.includes(G.ps[seat.dataset.p]) ? 'use' : 'tip';
  if (t.parentNode === $('hand')) { const c = [...cardEl].find(x => x[1] === t)?.[0]; return req && sel && !req.tray && (state().cards.includes(c) || sel.cards.includes(c)) ? 'use' : play && !sel.skill ? 'both' : 'tip'; }
  if (t.parentNode.parentNode === $('skills') && t.dataset.s) return t.classList.contains('use') ? 'use' : play ? 'both' : 'tip';
  for (let e = at; e && !['sheet', 'game', 'home'].includes(e.id); e = e.parentElement) if (e.onclick || /^(BUTTON|SUMMARY|A)$/.test(e.tagName)) return 'use';
  return 'tip';
}
document.addEventListener('click', e => {
  const T = tap; tap = null; if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); return; }
  if (!T || !T.t.isConnected || !T.t.contains(e.target)) return; const k = tapKind(T.t, e.target); if (k === 'use') return;
  if (k === 'both') { setTimeout(() => { if (T.t.isConnected) tipPin(T.t); }); return; } // 等点击处理完、画面刷新后再摆气泡
  e.preventDefault(); e.stopPropagation(); if (T.t !== T.was) tipPin(T.t);
}, true);
tip.addEventListener('click', e => { const z = e.target.closest('[data-who]'); if (z) { tipHide(); CD.ACC.open(+z.dataset.who); return; } const b = e.target.closest('[data-full]'); if (b && G) { const p = G.ps[b.dataset.full]; tipHide(); detail(p); } });
document.addEventListener('contextmenu', e => { if (TOUCH && tipFind(e.target)) e.preventDefault(); });

/* ---------- 画面刷新：只改变了的部分，才能有过渡 ---------- */
const put = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };
function pips(el, p) {
  if (p.veil) { el.innerHTML = ''; el.className = 'pips'; el.dataset.x = '隐匿' + (p.shield ? '，护盾 ' + p.shield : ''); return; }
  const n = p.max + Math.min(3, p.shield), hp = Math.max(0, p.hp); while (el.children.length < n) el.append(document.createElement('i')); while (el.children.length > n) el.lastChild.remove();
  [...el.children].forEach((x, i) => { x.className = i >= p.max ? 'sh' : i < hp ? '' : 'off'; }); el.className = 'pips' + (n > 6 ? ' many' : '') + (hp === 1 && p.alive ? ' low' : ''); el.dataset.x = p.shield > 3 ? '×' + p.shield : '';
}
/* 判定区：每张锦囊是一枚挂在牌边的圆图标，立绘上再罩一层对应的天色。正在判定的那张从判定区拿走了，也先留着，判完才走 */
let judging = null, heldBy = new Map(); // heldBy：每张判定牌上次挂在谁那里，换人时从那边飞过来
const VERDICT = {fog: ['跳过出牌', '雾散了', h => h ? '不是 ♥，跳过出牌阶段' : '是 ♥，没有影响'], famine: ['跳过摸牌', '没断炊', h => h ? '不是 ♣，跳过摸牌阶段' : '是 ♣，没有影响'], storm: ['落雷', '没落雷', h => h ? '落雷，受到 3 点伤害' : '没落雷，移到下一名角色']};
function judges(el, p) {
  const z = el.querySelector('.jz'), l = p.alive ? p.judge.map(j => ({c: j.c, k: CD.jk(j)})) : [], cur = judging && judging.p === p && p.alive ? judging : null; if (cur && !l.some(j => j.c === cur.c)) l.push(cur);
  const id = c => c.id ?? `${c.k}${c.s}${c.h}`, old = new Map([...z.children].map(x => [x.dataset.c, x]));
  for (const [k, x] of old) if (!l.some(j => k === id(j.c) + j.k)) x.remove();
  for (const {c, k} of l) {
    let x = old.get(id(c) + k); if (!x) {
      x = document.createElement('span'); x.className = 'jc'; Object.assign(x.dataset, {c: id(c) + k, k, j: p.i, f: c.ghost ? '' : SUITS[c.s] + CD.rank(c.h)}); x.innerHTML = ART.icon(k); z.append(x);
      const was = heldBy.get(id(c)), a = now && now.c === c && $('played').querySelector('.zsc>.card') || (was !== undefined && was !== p.i && seats[was]); if (a && !calm) { const r = box(a), b = box(x); x.animate([{transform: `translate(${r.left + r.width / 2 - b.left - b.width / 2}px,${r.top + r.height / 2 - b.top - b.height / 2}px) scale(2.2)`}, {transform: 'none'}], {duration: 460 * pace(), easing: 'cubic-bezier(.3,.7,.3,1)'}); }
    }
    heldBy.set(id(c), p.i); x.classList.toggle('now', !!cur && c === cur.c);
  }
  for (const k of ['fog', 'famine', 'storm']) el.classList.toggle('w-' + k, l.some(j => j.k === k));
}
/* 滚雷劈下来 */
function strike(p) { const d = document.createElement('div'); d.className = 'strike'; d.innerHTML = '<svg viewBox="0 0 60 120" aria-hidden="true"><path d="M36 0 14 62h15L20 120 50 48H33L46 0z"/></svg>'; seats[p.i].append(d); setTimeout(() => d.remove(), 700); }
/* 横置和翻面直接画在牌上，不用标签。头像右上角：红色是会影响行动的状态，全部显示；灰色是技能标记，手机和电脑各有上限，其余收成“还有 N 项”，指着或点一下就看得到；带“限”“命”圆印的是限定技和使命技，一直显示 */
function tags(p) {
  if (!p.alive) return ''; const l = badges(p), mk = l.filter(x => !x.bad), n = folded(p).length, one = mk.length - n;
  return l.filter(x => x.bad).map(x => `<span class="bad">${x.t}</span>`).join('') + pacts(p).map(([k, x]) => `<span class="pact ${x}"><i>${k.once ? '限' : '命'}</i><b>${k.n}</b><em>${PACT[x][0]}</em></span>`).join('') + mk.slice(0, one).map(x => `<span>${x.t}</span>`).join('') + (n ? `<span class="fold" data-mk="${p.i}">${one || l.length > mk.length || pacts(p).length ? `还有 ${n} 项` : `${n} 项`}</span>` : '');
}
function render() {
  if (!G) return; const s = state(), play = !!(req && req.t === 'play'), ar = aims(), busy = now && !play && !G.over && !now.fin, hit = new Map(busy && !(sel && sel.targets.length) ? now.ts.filter(p => !(now.lanes.get(p) && laneRes(now.lanes.get(p)))).map(p => [p, now.tone]) : ar.map(x => [x[1], x[2]]));
  put($('clock'), G.round ? `<span>第 ${G.round} 轮</span>` : '入夜');
  put($('btnDisc'), `<span class="of">牌堆 ${G.deck.length}</span><span class="dp">${ic('drop')}弃牌堆 <b>${G.disc.length}</b></span>`); $('btnDisc').setAttribute('aria-label', `牌堆 ${G.deck.length} 张，弃牌堆 ${G.disc.length} 张，点开看弃牌堆和移出游戏的牌`); pileDraw();
  const ph = $('phase'), at = PH.findIndex(x => x[0] === G.ph); ph.hidden = !G.cur || !!G.over;
  if (!ph.hidden) { ph.classList.toggle('me', G.cur === me); put($('who'), `<div data-t="${G.turnNo}"><span class="fc" style="--f:${FAC[facOf(G.cur)]}">${ART.face(G.cur.h.id)}</span><b>${G.cur === me ? '你' : G.cur.n}${G.cur.t.extra ? G.cur === me ? '的额外阶段' : '额外阶段' : '的回合'}</b></div>`); [...$('steps').children].forEach((x, i) => { x.className = i === at ? 'on' : i < at ? 'done' : ''; }); }
  G.ps.forEach((p, i) => { const el = seats[i], h = hd(p); if (el._fac !== facOf(p)) { el._fac = facOf(p); el.style.setProperty('--f', FAC[el._fac]); } if (el._id !== h.id) { el._id = h.id; el.querySelector('.por').innerHTML = ART.portrait(h.id); el.querySelector('.n1 b').textContent = h.n; }
    const role = p.shown || p === me ? p.role : guess[i], can = s.targets.includes(p), on = !!(sel && sel.targets.includes(p)), C = (n, v) => el.classList.toggle(n, !!v);
    C('turn', p === me && G.cur === me && p.alive && !G.over); C('dead', !p.alive); C('link', p.alive && p.link); if (el._over !== p.stun) { if (el._over !== undefined && !calm && p.alive) el.querySelector('.fl').animate([{transform: 'none'}, {transform: 'scaleX(0) skewY(7deg)', easing: 'ease-out'}, {transform: 'none'}], {duration: 520, easing: 'ease-in'}); el._over = p.stun; C('over', p.stun); } el.setAttribute('aria-label', h.n + (shifts(p) ? `，${facOf(p)}势力` : '') + (p.link ? '，横置' : '') + (p.stun ? '，翻面' : '') + (p.alive ? pacts(p).map(([k, x]) => '，' + pactSay(k, x)).join('') : '')); C('dying', p.alive && p.hp <= 0); C('can', can && !on); C('dim', p.alive && !can && p !== me && s.targets.length); C('src', busy && now.src === p && p.alive); C('later', busy && now.on && now.on !== p && hit.has(p)); for (const t of ['harm', 'help', 'gold']) C('to-' + t, p.alive && (hit.get(p) || (on ? 'gold' : '')) === t);
    const rl = el.querySelector('.role'); rl.className = 'role ' + (role || '') + (role && !p.shown && p !== me ? ' guess' : ''); put(rl, role ? ROLES[role].c : '<i>?</i>');
    const hc = el.querySelector('.hc'), n = String(p.hand.length); if (hc.textContent !== n) { hc.textContent = n; if (!calm) hc.animate([{transform: 'scale(1.5)'}, {transform: 'none'}], 260); }
    pips(el.querySelector('.pips'), p); put(el.querySelector('.far'), play && p !== me && p.alive ? `距${G.dist(me, p)}` : '');
    { const ai = p.alive && !G.over && drives(p), th = ai && mull && mull.p === p && mull.open; C('llm', ai); C('think', th); put(el.querySelector('.ai'), !ai ? '' : th ? '思考中<i></i><i></i><i></i>' : `<u>大模型</u><em>AI</em>托管<u>中</u>`); } put(el.querySelector('.tags'), tags(p)); put(el.querySelector('.fzs'), shifts(p) && !p.veil ? seal(facOf(p)) : ''); judges(el, p); put(el.querySelector('.eqs'), G.eqs(p).map(c => `<span data-k="${c.k}">${ART.icon(c.k)}</span>`).join('')); });
  $('mine').className = req ? 'need' : '';
  // 技能与装备
  const as = me.alive ? G.actives(me) : [];
  const line = (c, h) => h && `<div class="${c}">${h}</div>`; put($('skills'), line('skr', as.map(k => `<button data-s="${k.id}">${k.once ? `<i class="seal">限</i>` : ''}${k.n}</button>`).join('')) + line('eqr', me.alive ? G.eqs(me).map(c => `<span class="eqp" data-k="${c.k}">${ART.icon(c.k)}${KINDS[c.k].n}</span>`).join('') : ''));
  oneLine();
  for (const b of $('skills').querySelectorAll('[data-s]')) { const k = as.find(x => x.id === b.dataset.s), ok = play && G.skillOk(me, k); b.className = (ok ? 'use ' : '') + (CD.skillState(G, me, k) === 'spent' ? 'spent ' : '') + (k.fac && k.fac !== facOf(me) ? 'idle ' : '') + (sel && sel.skill === k ? 'on' : ''); b.onclick = () => { endArm = false; if (!ok) { if (!play) { detail(me); return; } sel = {cards: [], targets: [], skill: null, why: k}; SND.play('nope'); render(); return; } sel = {cards: [], targets: [], skill: sel.skill === k ? null : k}; SND.play('pick'); autoTarget(); render(); }; }
  hand(s);
  /* 【开市】在台面上直接挑 */
  const pcs = now && now.pool ? $('played').querySelectorAll('.pc') : []; pcs.forEach((el, i) => { const c = now.pool[i].c, can = !!(req && req.pool && s.cards.includes(c)); el.classList.toggle('can', can); el.classList.toggle('sel', can && sel.cards.includes(c)); el.firstChild.onclick = can ? () => clickCard(c) : null; });
  // 提示与按钮
  const bt = $('btns'), rolled = bt.scrollTop; bt.innerHTML = ''; bt.className = req && req.t === 'option' && req.opts.length + (req.opt && req.opts.length < 6 ? 1 : 0) === 6 ? 'six' : ''; const add = (t, f, c = '', d = false) => { const b = document.createElement('button'); b.textContent = t; b.className = c; b.disabled = d; b.onclick = f; bt.append(b); };
  if (!me.alive && !G.over) { $('ask').innerHTML = `你出局了，身份是${mark(me.role)}${ROLES[me.role].n}。`; if (!skipAll && !net) add('快进到结局', () => { skipAll = true; G.hard = false; unmull(); render(); }, 'ok'); }
  else if (!req && mull && mull.p === me && !G.over) $('ask').textContent = mull.play ? '大模型在替你出牌' : '大模型在替你做决定'; // 在想什么写在台面上，见 muse
  else if (!req) $('ask').textContent = G.over ? '' : net && net.pend && G.ph !== 'play' ? '等待回应' : G.cur ? (G.cur === me ? G.cur.t.extra ? '你的额外出牌阶段' : '你的回合' : at < 0 ? `等待${G.cur.n}行动` : G.ph === 'start' || G.ph === 'finish' ? `${G.cur.n}的${PH[at][2]}阶段` : `等待${G.cur.n}${PH[at][1]}`) : '';
  else { $('ask').innerHTML = `${pict(s.title)}${s.sub ? `<small>${s.sub}</small>` : ''}`; if (!req.tray) {
    if (play) { if (sel.skill || sel.cards.length) { add('取消', cancel); add('确定', confirm, 'ok', !s.ok); } else add(endArm ? '再点一次结束' : me.t.extra ? '结束阶段' : '结束回合', () => { if (s.cards.length && !endArm) { sel = {cards: [], targets: [], skill: null}; arm(); return; } endArm = false; SND.play('end'); answer({end: true}); }, endArm ? 'arm' : s.cards.length || sel.peek ? '' : 'ok'); }
    else if (req.t === 'option') { if (req.opt) add('不发动', cancel, 'skip'); for (const [v, t] of req.opts) add(t, () => { SND.play('ok'); answer(v); }, 'pickone' + (/^[♥♦]$/.test(t) ? ' rd' : '')); }
    else if (req.t === 'yes') { if (req.poll) add('这张锦囊不再问', () => { mute.add(req.poll); req.poll.mute = true; answer(false); }); add('不发动', cancel); add('发动', confirm, 'ok'); } else { if (req.poll) add('这张锦囊不再问', () => { mute.add(req.poll); req.poll.mute = true; answer([]); }); if (req.opt) add(/targets|give/.test(req.t) ? '不发动' : '不出', cancel); add('确定', confirm, 'ok', !s.ok); } } }
  const cu = $('cursor'), R = box($('game')); cu.firstChild.textContent = G.cur && G.cur !== me ? (at < 0 ? '行动中' : G.ph === 'start' || G.ph === 'finish' ? PH[at][2] : PH[at][1] + '中') : ''; cu.hidden = !(G.cur && G.cur !== me && G.cur.alive && !G.over); if (!cu.hidden) { const r = seatBox(G.cur), z = seats[G.cur.i]; Object.assign(cu.style, {left: r.left - R.left - 4 + 'px', top: r.top - R.top - 4 + 'px', width: z.offsetWidth + 8 + 'px', height: z.offsetHeight + 8 + 'px'}); }
  if (net) net.draw(bt);
  yieldRoom(s); bt.scrollTop = rolled; fit(); const y = box(seats[me.i]).top, mv = Math.abs(y - meTop) > 2; meTop = y; drawArrows(ar, mv && arrows.size > 0); /* 操作区变高变矮，自己的头像会跟着挪，箭头重画 */ $('played').classList.toggle('old', play);
  tipSync(); caught();
}
/* 手机上选项一条一行：放不下就一起缩小字号，几条大小一样；缩到 12 还放不下的那条才折行，不拖着别的一起变小 */
function oneRow(b) {
  const l = [...b.querySelectorAll('.pickone')]; for (const x of l) { x.style.fontSize = ''; x.style.whiteSpace = 'nowrap'; } if (!l.length) return;
  const f0 = parseFloat(getComputedStyle(l[0]).fontSize), r = document.createRange(), fits = l.map(x => { r.selectNodeContents(x); return Math.floor(f0 * (b.clientWidth - 18) / r.getBoundingClientRect().width * 2) / 2; }), f = Math.min(f0, ...fits.filter(n => n >= 12));
  l.forEach((x, i) => { x.style.fontSize = f + 'px'; if (fits[i] < 12) x.style.whiteSpace = ''; else if (f < f0) x.style.paddingInline = '6px'; });
}
/* 手机上选项又多又长时，操作区会把台面挤成一条。台面不够高就一步步让：选项收紧；用不上的手牌只露点数花色；收起技能和装备；还不够，选项自己滚动 */
function yieldRoom(s) {
  const m = $('mine'), b = $('btns'), S = $('stage'); b.style.maxHeight = ''; if (innerWidth > 820 || !req || req.t !== 'option' || req.tray) return; oneRow(b);
  const want = Math.round(innerHeight * .17), short = () => want - S.clientHeight; if (short() <= 0) return;
  for (const c of ['lean', 'peek', 'bare']) { m.classList.add(c); if (c === 'lean') oneRow(b); if (short() <= 0) return; }
  b.style.maxHeight = Math.max(118, b.clientHeight - short()) + 'px';
}
/* 手机上技能一行、装备一行，都不换行，免得操作区变高挤掉台面：放不下先收紧留白，再缩小字号（样式里的尺寸都用 em，跟着字号走） */
function oneLine() {
  for (const r of $('skills').children) {
    const key = innerWidth > 820 ? '' : `${r.clientWidth},${r.textContent}`; if (r._key === key) continue; r._key = key; r.classList.remove('tight'); r.style.fontSize = ''; if (!key) continue;
    const need = () => box(r.lastChild).right - box(r).left, W = box(r).width + .5; if (need() <= W) continue; r.classList.add('tight');
    for (let f = parseFloat(getComputedStyle(r).fontSize); need() > W && f > 9; ) { f = Math.max(9, Math.min(f - .25, Math.floor(f * W / need() * 4) / 4)); r.style.fontSize = f + 'px'; }
  }
}
document.fonts?.addEventListener?.('loadingdone', () => { for (const r of $('skills').children) r._key = null; if (G) { oneLine(); fitKey = ''; fit(); } });
/* 手牌：每张牌的元素一直留着，新牌滑入，其余的牌平移让位 */
function hand(s) {
  const h = $('hand'), order = Object.keys(KINDS), list = me.hand.slice().sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k) || a.h - b.h), old = new Map(); for (const [c, el] of cardEl) old.set(c, el.offsetLeft);
  for (const [c, el] of cardEl) if (!list.includes(c)) { el.remove(); cardEl.delete(c); } h.querySelector('.none')?.remove();
  list.forEach((c, i) => { let el = cardEl.get(c); if (!el) { const t = document.createElement('template'); t.innerHTML = cardHTML(c, '', 'button'); el = t.content.firstChild; el.onclick = () => clickCard(c); cardEl.set(c, el); } if (h.children[i] !== el) h.insertBefore(el, h.children[i] || null); el.classList.toggle('sel', !!(sel && sel.cards.includes(c))); if (req && req.order && sel && sel.cards.includes(c)) el.dataset.n = sel.cards.indexOf(c) + 1; else delete el.dataset.n; el.classList.toggle('no', !!(req && !req.tray && !req.pool && !s.cards.includes(c))); });
  lap();
  if (!calm) for (const [c, el] of cardEl) { const x = old.get(c), y = el.offsetLeft; if (x === undefined) el.animate([{transform: 'translateY(-46px) scale(.8)', opacity: 0}, {transform: 'none', opacity: 1}], {duration: 320, easing: 'ease-out'}); else if (x !== y) el.animate([{transform: `translateX(${x - y}px)`}, {transform: 'none'}], {duration: 240, easing: 'ease-out'}); }
  if (!list.length) h.innerHTML = `<span class="none">${me.alive ? '没有手牌' : '你已出局，可以继续旁观，或直接看结局。'}</span>`;
}
/* 手牌放不下就叠紧，每张至少露出点数和花色；再放不下才左右滑，两头标出还有几张 */
let step = 0;
function lap() {
  const h = $('hand'), l = h.querySelectorAll('.card'), W = h.clientWidth - 8, w = l.length ? l[0].offsetWidth : 0; if (!w || W <= 0) { more(); return; }
  step = Math.min(w + 6, Math.max(innerWidth <= 820 ? 34 : 44, (W - w) / Math.max(1, l.length - 1))); h.style.setProperty('--lap', (step - w - 6).toFixed(2) + 'px'); h.classList.toggle('tight', step < w + 5.5); more();
}
function more() {
  const h = $('hand'), l = [...h.querySelectorAll('.card')], a = h.scrollLeft, b = a + h.clientWidth, L = l.filter(e => e.offsetLeft + step * .5 < a).length, R = l.filter(e => e.offsetLeft + step * .7 > b).length;
  for (const [id, n, t] of [['hl', L, `‹ 还有 ${L} 张`], ['hr', R, `还有 ${R} 张 ›`]]) { const x = $(id); x.hidden = !n; if (n && x.textContent !== t) x.textContent = t; }
}
const slide = x => $('hand').scrollTo({left: x, behavior: calm ? 'auto' : 'smooth'});
$('hand').addEventListener('scroll', more); $('hl').onclick = () => slide(0); $('hr').onclick = () => slide(1e5);
/* 轮到自己选牌时，能用的牌全在外面，就滑到第一张 */
function seek() {
  const h = $('hand'), l = [...h.querySelectorAll('.card:not(.no)')]; if (!req || req.tray || req.pool || !l.length) return; const a = h.scrollLeft, b = a + h.clientWidth;
  if (!l.some(e => e.offsetLeft >= a - 4 && e.offsetLeft + step * .9 <= b)) slide(l[0].offsetLeft - 48);
}
/* 打完以后：全场高光和自己的评分（js/recap.js）。对局中有人出局时就先悄悄取好，到时不用等 */
/* 生涯主页、成就墙和结算时的收获（js/profile.js），用到才取 */
let lifeP = null; const lifeJS = () => lifeP ||= new Promise((ok, no) => { const e = document.createElement('script'); e.src = $('life-js').href; e.onload = ok; e.onerror = () => { lifeP = null; no(new Error('生涯页没取到')); }; document.head.append(e); });
const day0 = () => { const t = new Date(); return t.getFullYear() + String(t.getMonth() + 1).padStart(2, '0') + String(t.getDate()).padStart(2, '0'); }, pack = () => { const s = JSON.stringify(CR.pack(life)); store.set('save-at', Date.now()); return s; };
/* 单人版的导出导入。替换前先把现在的存成备份，两样都写进去了才算成 */
const SAVE = {
  at: () => store.get('save-at', 0), old() { const o = store.get('save-old', null), d = o && CR.clean(o.data); return d ? {at: o.at, data: d} : null; }, code: () => CR.code(JSON.parse(pack())),
  file() { const name = `chaodengye-save-${day0()}.json`, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pack()], {type: 'application/json'})); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return name; },
  swap(d) { const was = localStorage.getItem('cdy-save-old'); try { localStorage.setItem('cdy-save-old', JSON.stringify({at: Date.now(), data: loadLife()})); localStorage.setItem('cdy-save', JSON.stringify(d)); } catch (e) { try { if (was) localStorage.setItem('cdy-save-old', was); } catch (x) { /* 存不下，原样留着 */ } throw new Error('浏览器里存不下了，没有替换，现在的存档还在'); } life = d; }
};
function career(view) { show('life'); $('life').innerHTML = '<p class="lf-wait">正在翻开……</p>'; life = loadLife(); lifeJS().then(() => { if (!$('life').hidden) CD.LIFE.open({data: () => life, mode: 'solo', own: true, view, back: home, backT: '回首页', ART, ic, mark, hero: id => modal(heroCard(HEROES[id]) + X, 'solo'), save: SAVE, async me(x) { life = loadLife(); life.me = x; keepLife(life); }, async wear(t) { life = loadLife(); CR.wear(life, t); keepLife(life); }}); }, () => { if (!$('life').hidden) { home(); modal(say('leave', '生涯页没取到', '<p>检查一下网络，再点一次。</p>')); } }); }
let recapP = null; const recap = () => recapP ||= new Promise((ok, no) => { const e = document.createElement('script'); e.src = $('recap-js').href; e.onload = ok; e.onerror = () => { recapP = null; no(new Error('对局回顾没取到')); }; document.head.append(e); });
const readyRecap = () => { recap().catch(() => {}); lifeJS().catch(() => {}); SND.fetch('dawn'); ART.load(['dawn']); };
function result() {
  SND.end(); const g = lastG = G, w = G.won(me), even = G.over.side === 'draw'; req = null; if (G.over.side === 'keeper') sky(1);
  const star = !even && (w ? me : G.ps.find(p => G.won(p) && p.alive) || G.ps.find(p => G.won(p))); VO.say(even ? ['n/even'] : ['n/end-' + G.over.side, star ? hd(star).id + '/win' : '', w ? 'n/win' : 'n/lose'], {add: true});
  const btns = [...net ? [['', CD.CHAT.button]] : [], ['r1', '回首页', () => { if (net) { net.leave(); return; } G = null; close(); home(); }], ['r2', '看记录', () => logs()], ['r3', net ? '回房间' : '再来一局', () => { G = null; close(); CD.RECAP?.stop(); sky(0); if (net) net.again(); else draft(); }, true]], go = () => { if (G === g) CD.RECAP.play($('recap'), {G, me, ART, SND, ROLES, ic, mark, hd, btns, gain: g.booked && CD.LIFE ? CD.LIFE.gain(g.booked) : '', man: p => net && p !== me ? net.name(p.i) : '', drawn: () => net && CD.CHAT.count()}); };
  /* 取不到就再试一次，还不行就只报胜负 */
  Promise.all([recap().catch(() => recap()), lifeJS().catch(() => {})]).then(go).catch(() => { if (G !== g) return; modal(say(even ? 'leave' : w ? 'win' : 'lose', even ? '平局' : w ? '你赢了' : '你输了', `<p class="lead">${G.over.why}。</p>`, '') + `<div class="row">${btns.map(([id, n, , ok]) => id ? `<button id="${id}"${ok ? ' class="ok"' : ''}>${n}</button>` : n).join('')}</div>`, '', null); for (const [id, , f] of btns) if (id) $(id).onclick = f; });
}
home();
/* 给联机（online.js）用的入口 */
CD.UI = {$, ic, mark, ART, lifeJS, heroPop: id => modal(heroCard(HEROES[id]) + X, 'solo'), fc, head, show, modal, close, home, render, table, onEv, ask, answer, wait, say, store, SND, justify,
  get G() { return G; }, get req() { return req; }, set net(x) { net = x; document.body.classList.toggle('net', !!x); }, set rush(x) { rush = x; }, set auto(x) { auto = x; setBtns(); },
  log(l, old) { G.logs.push(...l); if (old) heard = G.logs.length; }, // old：断线回来时补的旧记录，不算进下一步的说明
  /* 离开牌桌，扔掉没答完的询问 */
  drop() { const r = req; G = null; req = sel = null; $('modal').hidden = true; modalClose = null; CD.RECAP?.stop(); if (r) r.resolve(null); },
  /* 联机选将：借用单人的选角色页，自己排在第一位 */
  draft(d) { const n = CD.SETUPS[d.size].slice(); n.splice(n.indexOf(d.role), 1); const same = deal && deal.net && $('pick').hidden === false; opt.n = d.size;
    deal = {net: true, at: d.no, roles: [d.role, ...n], opts: [d.opts], lord: d.isLord ? 0 : 1, heroes: [d.mine, d.isLord ? null : d.lord]}; all = false; if (!same) sel1 = ''; pickPage(!same); }};
})();
