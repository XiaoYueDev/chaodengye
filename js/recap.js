/* 对局回顾：打完以后先报胜负，再放全场得分最高的那段高光，最后是自己的评分页。打完时才载入。
   数据只来自引擎记下的流水账（G.tape，见 js/engine.js 的 film），联机时服务器打完才发。画面只看歌放到第几秒 */
(function (CD) {
'use strict';
/* ---------- 评分。分值是用户定的，要改先问 ---------- */
const W = {hit: 10, foul: -10, ko: 15, slip: -15, save: 25, heal: 10, tank: 3, ctrl: 5}; // foul、slip：打伤、击倒同伴；tank：被别人打；ctrl：拿走或弃掉对手的牌
const team = r => r === 'guard' ? 'keeper' : r, ally = (a, b) => a.role !== 'loner' && team(a.role) === team(b.role);
/* S：每个人的各项数目、得分、评分；H：高光，一个人在一个回合里得的分算一段，分高的在前 */
function tally(G) {
  const P = G.ps, S = P.map(() => ({hit: 0, foul: 0, ko: 0, slip: 0, save: 0, heal: 0, tank: 0, ctrl: 0})), M = new Map(), low = new Set();
  const add = (x, e, i, k, n, to) => { S[i][k] += n; if (k === 'tank') return; const id = e.no + '/' + i; let m = M.get(id); if (!m) M.set(id, m = {i, no: e.no, rd: e.rd, pts: 0, l: [], sum: {}}); m.pts += n * W[k]; m.l.push({x, k, n, to}); m.sum[k] = (m.sum[k] || 0) + n; };
  (G.tape || []).forEach((e, x) => {
    const p = P[e.p];
    if (e.t === 'dying') low.add(e.p);
    else if (e.t === 'dmg' && e.src !== undefined && e.src !== e.p) { add(x, e, e.src, ally(P[e.src], p) ? 'foul' : 'hit', e.n, e.p); add(x, e, e.p, 'tank', e.n); }
    else if (e.t === 'heal') { const back = low.has(e.p) && e.hp > 0; if (back) low.delete(e.p); if (e.src !== undefined && e.src !== e.p && ally(P[e.src], p)) add(x, e, e.src, back ? 'save' : 'heal', back ? 1 : e.n, e.p); }
    else if (e.t === 'die') { low.delete(e.p); if (e.src !== undefined && e.src !== e.p) add(x, e, e.src, ally(P[e.src], p) ? 'slip' : 'ko', 1, e.p); }
    else { const c = grab(e); if (c && !ally(P[c.by], P[c.of])) add(x, e, c.by, 'ctrl', c.n, c.of); }
  });
  const pts = S.map(s => Object.keys(W).reduce((a, k) => a + s[k] * W[k], 0)), avg = Math.max(1, pts.reduce((a, v) => a + Math.max(0, v), 0) / P.length);
  S.forEach((s, i) => { s.i = i; s.pts = pts[i]; s.score = Math.round(Math.min(10, 6 * Math.sqrt(Math.max(0, pts[i]) / avg)) * 10) / 10; s.cat = {hit: s.hit * W.hit, ko: s.ko * W.ko, save: s.save * W.save + s.heal * W.heal, tank: s.tank * W.tank, ctrl: s.ctrl * W.ctrl}; });
  return {S, H: [...M.values()].filter(m => m.pts > 0).sort((a, b) => b.pts - a.pts || b.no - a.no)};
}
/* 谁拿走或弃掉了谁的牌。自愿给出去的（gift）不算 */
const grab = e => { const by = e.t === 'move' ? e.by ?? e.to : e.t === 'discard' ? e.by : undefined, of = e.t === 'move' ? e.from : e.p; return by === undefined || e.gift || by === of || e.to === of ? null : {by, of, n: e.n}; };

/* ---------- 把一段高光剪成镜头 ----------
   每个镜头 {t, a 出手的, b 挨着的, c 牌, sk 技能, n 点数, hp: [前, 后, 上限], say, len 占几小节}。
   t：hit 打或救；tie 拴缆绳；dy 濒死；out 出局；act 自己得了什么；play 出了牌但没掉血 */
const kn = k => CD.KINDS[k].n, lab = (c, k) => `【${kn(k || c.k)}】`, nat = e => e.nat ? CD.NAT[e.nat] : '';
function reel(G, m, name) {
  const T = G.tape, i = m.i, N = j => name(G.ps[j]), vic = new Set(m.l.map(a => a.to)), out = [], first = m.l[0], end = m.l[m.l.length - 1].x; let from = first.x;
  const use = e => /^(use|virtual|skill)$/.test(e.t) && !e.resp, here = x => T[x] && T[x].no === m.no;
  /* 从哪里开始剪：救人从被救的人挨的那一下开始，其余从引出第一分的那张牌或技能开始。之前就对同一个人出过手的也带上 */
  const back = (x, f) => { for (; here(x); x--) if (f(T[x])) return x; return -1; };
  for (const a of m.l) if (a.k === 'save') { const d = back(a.x, e => e.t === 'dying' && e.p === a.to), h = d < 0 ? -1 : back(d, e => e.t === 'dmg' && e.p === a.to); if (h >= 0) { const s = T[h].src, u = s === undefined ? -1 : back(h, e => use(e) && e.p === s); from = Math.min(from, u >= 0 ? u : h); } }
  for (let x = first.x; here(x); x--) if (use(T[x]) && T[x].p === i && (T[x].ts || []).some(t => t !== i && vic.has(t))) from = Math.min(from, x);
  /* 这一下是哪张牌、哪个技能打出来的 */
  const why = (x, e) => { const s = e.src ?? e.by; if (e.kind) { const u = back(x, y => (y.t === 'use' && y.kind === e.kind && !y.resp) || (y.t === 'virtual' && y.k === e.kind)); return {c: {...(u >= 0 && T[u].c || {}), k: e.kind, nat: e.nat}, u}; } const u = back(x - 1, y => y.p === s && (y.t === 'skill' || use(y))); return u >= 0 && T[u].t === 'skill' ? {sk: T[u].n, u} : {u: -1}; };
  const saved = (x, v) => { for (let y = x + 1; here(y) && y <= end + 12; y++) { if (T[y].p !== v) continue; if (T[y].t === 'die') return null; if (T[y].t === 'heal' && T[y].hp > 0) return T[y]; } return null; };
  const spend = u => { for (const s of out) if (s.u === u && s.t === 'play') s.gone = true; };
  const low = new Set(); // 倒下了、还没见分晓的人：最后一分之后再多放几步，直到看见救没救回来
  for (let x = from; here(x) && (x <= end || x <= end + 4 && T[x].t === 'draw' || low.size && x <= end + 20); x++) {
    const e = T[x], v = e.p, hp = [e.was, e.hp, e.max]; if (e.hp !== undefined && vic.has(v)) low[e.hp > 0 ? 'delete' : 'add'](v); if (e.t === 'die') low.delete(v); if (x > end && !/^(heal|dying|die|draw)$/.test(e.t)) continue;
    if (e.t === 'dmg' && (e.src === i && v !== i || x < end && vic.has(v) && m.l.some(a => a.k === 'save' && a.to === v && a.x > x))) {
      const mine = e.src !== undefined && e.src !== v, w = mine ? why(x, e) : {u: -1}, rope = e.via !== undefined; spend(w.u);
      const how = w.c ? (w.c.k === 'hit' ? nat(e) : '') + lab(w.c) : w.sk ? `「${w.sk}」` : '', bad = mine && ally(G.ps[e.src], G.ps[v]), what = e.lose ? `失去 ${e.n} 点体力` : `${e.n} 点伤害${e.ab ? `，护盾抵 ${e.ab} 点` : ''}`;
      out.push({t: 'hit', a: rope ? e.via : mine ? e.src : undefined, by: e.src, rope, c: rope ? null : w.c, sk: w.sk, b: v, n: e.n, hp, u: w.u, say: rope ? `${nat(e) || '伤害'}顺着缆绳传到${N(v)}，${what}` : !mine ? `${N(v)}${what.replace(/^(\d)/, '受到 $1')}` : bad ? `${N(e.src)}${how ? '的' + how : ''}误伤同伴${N(v)}，${what}` : how ? `${N(e.src)}的${how}${w.c?.k === 'hit' ? '打中' : '让'}${N(v)}${w.c?.k === 'hit' ? '，' : e.lose ? '' : '受到 '}${what}` : `${N(e.src)}让${N(v)}${e.lose ? '' : '受到 '}${what}`});
    } else if (e.t === 'heal' && v !== i && e.src !== undefined && e.src !== v && (e.src === i && ally(G.ps[i], G.ps[v]) || vic.has(v) && out.some(s => s.b === v && s.t === 'hit' && s.hp?.[1] === 0))) {
      const u = back(x, y => y.p === e.src && /^(use|as|virtual|skill)$/.test(y.t)), y = T[u], c = y && y.t !== 'skill' ? {...(y.c || {}), k: y.kind || y.k} : null, how = c ? lab(c) : y ? `「${y.n}」` : ''; spend(u);
      out.push({t: 'hit', g: 1, a: e.src, b: v, c, sk: c ? '' : y?.n, n: e.n, hp, say: e.was === 0 && e.hp > 0 ? `${N(e.src)}${how ? '用' + how : ''}救回濒死的${N(v)}` : `${N(e.src)}${how ? '用' + how : ''}给${N(v)}回复 ${e.n} 点体力`});
    } else if (e.t === 'dying' && vic.has(v) && !saved(x, v)) out.push({t: 'dy', b: v, say: T.slice(x, end + 20).some(y => y.p === v && y.t === 'heal' && y.no === m.no) ? `${N(v)}没能救回来` : `没有人救${N(v)}`});
    else if (e.t === 'die' && vic.has(v)) out.push({t: 'out', b: v, say: `${N(v)}出局${G.over && x === T.map(y => y.t).lastIndexOf('die') && G.over.side !== 'draw' ? '，' + G.over.why : ''}`});
    else if (e.t === 'draw' && v === i && e.n === 3 && out.length && out[out.length - 1].t === 'out' && G.ps[out[out.length - 1].b].role === 'snuff' && T[x - 1]?.t !== 'skill') out.push({t: 'act', b: i, big: '+3 张', say: `击倒熄灯客，${N(i)}摸三张牌`});
    else if (e.t === 'move' || e.t === 'discard') {
      const g = grab(e); if (!g || g.by !== i || ally(G.ps[i], G.ps[g.of])) continue; const u = back(x, y => y.p === i && use(y)), y = T[u], c = y && y.t !== 'skill' ? {...(y.c || {}), k: y.kind || y.k} : null, was = out[out.length - 1], verb = e.t === 'discard' ? '弃掉' : e.to === i ? '拿走' : '移走'; spend(u);
      if (was && was.ctl === verb && was.b === g.of && was.u === u) { was.cnt += g.n; was.big = `−${was.cnt} 张`; was.say = was.say.replace(/\d+ 张牌/, `${was.cnt} 张牌`); }
      else out.push({t: 'hit', a: i, b: g.of, c, sk: c ? '' : y?.n, ctl: verb, cnt: g.n, big: `−${g.n} 张`, u, say: `${N(i)}${c ? '用' + lab(c) : y ? `用「${y.n}」` : ''}${verb}${N(g.of)} ${g.n} 张牌`});
    } else if (use(e) && v === i) {
      const ts = (e.ts || []).filter(t => t !== i && vic.has(t)); if (!ts.length || /^(market|dig|lantern)$/.test(e.kind || e.k)) continue; const c = e.t === 'skill' ? null : {...(e.c || {}), k: e.kind || e.k, nat: e.nat || e.c?.nat}, was = out[out.length - 1];
      if (c && was?.t === 'play' && was.sk && T.slice(was.u + 1, x).every(y => y.t !== 'use')) { was.gone = true; } // 技能接着就用出一张牌，只留牌
      if (c?.k === 'cable') { const on = new Set(); for (let y = x + 1; here(y) && !use(T[y]); y++) if (T[y].t === 'mark' && T[y].on) on.add(T[y].p); const l = e.ts.filter(t => on.has(t)); if (l.length === 2) { out.push({t: 'tie', a: i, b: l, c, u: x, say: `【连缆】把${N(l[0])}和${N(l[1])}拴在一起`}); continue; } }
      out.push({t: 'play', a: i, b: ts[0], c, sk: e.t === 'skill' ? e.n : '', u: x, say: c ? /^(fog|famine)$/.test(c.k) ? `给${N(ts[0])}挂上${lab(c)}` : `${N(i)}对${ts.map(N).join('、')}用${nat(c)}${lab(c)}` : `${N(i)}对${ts.map(N).join('、')}发动「${e.n}」`});
    } else if ((e.t === 'miss' || e.t === 'block') && out.length) { const s = out[out.length - 1]; if (s.t === 'play' && s.c && v === s.b && !s.off) { s.off = true; s.say += e.t === 'miss' ? `，被躲开` : '，没有生效'; } }
  }
  const l = out.filter(s => !s.gone); if (l.length) l[l.length - 1].len = 2; return l;
}
const beats = l => l.reduce((a, s) => a + (s.len || 1), 0);

/* ---------- 文字 ---------- */
const CN = ['零', '一', '两', '三', '四', '五', '六', '七', '八'], num = n => CN[n] || n;
/* 高光的标题，最多写两样 */
const brief = (G, m, name) => { const s = m.sum, sv = [...new Set(m.l.filter(a => a.k === 'save').map(a => name(G.ps[a.to])))]; return [sv.length ? sv.length < 3 ? `救回濒死的${sv.join('和')}` : `救回 ${sv.length} 名同伴` : '', s.hit ? `${s.hit} 点伤害` : '', s.ko ? `击倒 ${s.ko} 人` : '', s.heal ? `给同伴回 ${s.heal} 点体力` : '', s.ctrl ? `拿走或弃掉 ${s.ctrl} 张牌` : ''].filter(Boolean).slice(0, 2).join('，'); };
/* 一句话说自己这局的作用：得分最多的那一项，加上第二项 */
function line(R, i) {
  const s = R.S[i], top = k => s[k] > 0 && R.S.every(q => q[k] <= s[k]), best = R.H.find(m => m.i === i), say = {
    hit: () => top('hit') ? '伤害全桌最高' : `打出 ${s.hit} 点伤害`, ko: () => best?.sum.ko > 1 ? `一回合击倒${num(best.sum.ko)}人` : `击倒${num(s.ko)}人`, save: () => s.save ? `${s.save > 1 ? num(s.save) + '次' : ''}救回濒死的同伴` : `给同伴回了 ${s.heal} 点体力`,
    tank: () => `挨了 ${s.tank} 点伤害${top('tank') ? '，全桌最多' : ''}`, ctrl: () => `拿走或弃掉对手${num(s.ctrl)}张牌`};
  const l = Object.keys(say).filter(k => s.cat[k] > 0).sort((a, b) => s.cat[b] - s.cat[a]).filter((k, n) => !n || k !== 'tank' || top(k)), foul = s.foul ? `误伤同伴 ${s.foul} 点。` : ''; if (!l.length) return foul || '这局没有出手的机会。';
  return `${{hit: '主攻', ko: '收尾', save: '救场', tank: '扛伤', ctrl: '搅局'}[l[0]]}。${l.slice(0, 2).map(k => say[k]()).join('，')}。${foul}`;
}

/* ---------- 画面 ---------- */
const BAR = 2.4, OPEN = 2 * BAR, CUT = 4 * BAR; // 结算曲每分钟 100 拍，一小节 2.4 秒。成品开头就是第一句的起拍，前奏已经剪掉。伤害数字落在小节里最重的 0.6 秒，掉血落在 1.8 秒
const SONG = 'dawn', LRC = [[.39, '巷尾的门板　一块块卸下'], [5.03, '粥锅冒着白烟　等人回家'], [9.83, '堤上的湿脚印　慢慢晒成沙'], [14.31, '昨夜那些灯火　谁都不提它'], [19.2, ''], [29.03, '渔船一条一条　靠回码头下'], [33.51, '铜锣挂回墙上　安安静静挂'], [38.07, '红风筝飞过屋檐　线还在手里拉'], [43.11, '窗台上的盐花　亮得像朝霞'], [48.4, '']];
let off = null;
/* k：G、me、ART、SND、ROLES、ic、mark、hd，btns 是评分页底下的按钮 [[id, 字, 点了做什么, 是不是主按钮]]，id 空着就原样放进去。联机时还有 man（座位上是哪个玩家，已转义）和 drawn（换了一页） */
function play(box, k) {
  if (off) off(); const {G, me, ART, SND, ROLES, ic, mark, hd} = k, P = G.ps, name = p => hd(p).n, id = p => hd(p).id, R = tally(G), even = G.over.side === 'draw', won = p => !even && G.won(p), SIDE = {keeper: '掌灯人一方', snuff: '熄灯客', loner: '独行者'}[G.over.side];
  let top = null, film = []; for (const m of R.H) { film = reel(G, m, name); if (film.length) { top = m; break; } }
  const mine = R.H.filter(m => m.i === me.i).slice(0, 3).map(m => ({m, l: reel(G, m, name), b: brief(G, m, name)})).filter(x => x.l.length), hero = top && P[top.i], FRZ = CUT + beats(film) * BAR, CARD = top ? FRZ + 2 * BAR : OPEN;
  const full = p => `<img src="${ART.src('f-' + id(p))}" style="background-image:url(${ART.src('h-' + id(p))})" alt="">`, you = p => p === me ? '<span class="rc-you">你</span>' : '';
  const pl = (x, h) => `<span class="rc-pl">${name(x)}${!h ? '' : h[2] > 8 ? `<span class="rc-hpn">${ic('hp')}${h[1]}/${h[2]}</span>` : `<span class="rc-hps">${Array.from({length: h[2]}, (_, i) => `<i class="${i < Math.min(h[0], h[1]) ? 'f' : i < h[0] ? 'l' : i < h[1] ? 'g' : ''}"></i>`).join('')}</span>`}</span>`;
  const card = s => s.c ? `<div class="rc-cd">${ART.icon(s.c.k)}<b>${kn(s.c.k)}${s.c.nat ? '·' + CD.NAT[s.c.nat] : ''}</b>${s.c.h ? `<span class="${s.c.s < 2 ? 'r' : ''}">${CD.SUITS[s.c.s]}${CD.rank(s.c.h)}</span>` : ''}</div>` : s.sk ? `<div class="rc-cd rc-sk">${ic('skill')}<b>${s.sk}</b></div>` : '';
  const ROPE = d => `<svg class="rc-rope" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${d}" stroke="#3a2410" stroke-width="15" vector-effect="non-scaling-stroke"/><path d="${d}" stroke="#d9a95a" stroke-width="9" vector-effect="non-scaling-stroke"/></svg>`;
  function shot(s) {
    const say = `<p class="rc-say an-up" style="--w:.25s">${s.say}</p>`, m = innerWidth <= 700;
    if (s.t === 'tie') { const [x, y] = s.b.map(i => P[i]); return `<div class="rc-shot"><div class="rc-pn a an-inl">${full(x)}${pl(x)}</div><div class="rc-pn b an-inr">${full(y)}${pl(y)}</div>${ROPE(m ? 'M-2 30C30 48 60 22 102 40M-2 70C40 54 60 84 102 64' : 'M-2 52C20 70 38 36 52 52S80 70 102 46')}${card(s)}${say}</div>`; }
    const b = P[s.b]; if (s.t === 'act') return `<div class="rc-shot"><div class="rc-pn full">${full(b)}</div><b class="rc-big3 an-slam" style="--w:.6s">${s.big}</b>${say}</div>`;
    if (s.t === 'dy') return `<div class="rc-shot"><div class="rc-pn full dy">${full(b)}</div><div class="rc-st"><b class="an-slam" style="--w:.6s">濒死</b></div>${say}</div>`;
    if (s.t === 'out') return `<div class="rc-shot"><div class="rc-pn full dead">${full(b)}</div><div class="rc-st"><b class="an-slam" style="--w:.6s">出局</b><span class="an-up" style="--w:.95s">${mark(b.role)}${name(b)}是${ROLES[b.role].n}</span></div>${say}</div>`;
    const hurt = s.n ? `<div class="rc-fl${s.g ? ' g' : ''}"></div><b class="rc-num an-slam${s.g ? ' g' : ''}" style="--w:.6s">${s.g ? '+' : '−'}${s.n}</b>` : s.big ? `<b class="rc-num wd an-slam" style="--w:.6s">${s.big}</b>` : '';
    if (s.a === undefined) return `<div class="rc-shot rc-one"><div class="rc-pn full">${full(b)}${pl(b, s.hp)}</div>${hurt}${say}</div>`;
    const a = P[s.a]; return `<div class="rc-shot"><div class="rc-pn a an-inl${s.rope && !a.alive ? ' dead' : ''}">${full(a)}${pl(a)}</div><div class="rc-pn b an-inr">${full(b)}${pl(b, s.hp)}</div>${s.rope ? ROPE(m ? 'M20 24C60 40 30 56 74 74' : 'M10 50C34 76 52 30 84 56') : card(s)}${hurt}${say}</div>`;
  }
  const lamp = (f, i) => `<svg viewBox="0 0 30 39" class="an-up" style="--w:${(i * .3 + .3).toFixed(1)}s" aria-hidden="true"><defs><linearGradient id="rcg${i}" x1="0" x2="0" y1="1" y2="0"><stop offset="${f}" stop-color="#f08a24"/><stop offset="${f}" stop-color="#d9c8a2"/></linearGradient></defs><path d="M15 1v4M9 5h12v3H9zM9 31h12v3H9zM15 34v4" stroke="#6b4a1c" stroke-width="2" fill="#a9761b"/><path d="M9 8h12q7 11.5 0 23H9q-7-11.5 0-23z" fill="url(#rcg${i})" stroke="#6b4a1c" stroke-width="1.6"/><path d="M15 8v23M11.5 8q-3 11.5 0 23M18.5 8q3 11.5 0 23" stroke="#6b4a1c66" fill="none"/></svg>`;
  const CAT = [['hit', '伤害', 'sword', '', s => s.hit + ' 点'], ['ko', '击倒', 'out', '', s => s.ko + ' 人'], ['save', '救人', 'hp', 'h', s => s.save || !s.heal ? s.save + ' 次' : `回 ${s.heal} 点`], ['tank', '扛伤', 'shield', 't', s => s.tank + ' 点'], ['ctrl', '搅局', 'hand', 'c', s => s.ctrl + ' 张']];
  const S = R.S, MAX = Math.max(1, ...S.flatMap(s => Object.values(s.cat))), rank = (s, f) => 1 + S.filter(q => f(q) > f(s)).length, row = x => `<div class="rc-row">${x}${k.btns.map(([i, n, , ok]) => i ? `<button id="${i}"${ok ? ' class="ok"' : ''}>${n}</button>` : n).join('')}</div>`, tone = even ? '平局' : won(me) ? '你赢了' : '你输了';
  const own = () => { const s = S[me.i]; return `<section class="rc-pg an-up"><div class="rc-por">${full(me)}<div>${mark(me.role)}<p><b>${name(me)}</b><br><span>${ROLES[me.role].n} · ${tone}，打了 ${G.round} 轮</span></p></div></div><div class="rc-inf">
    <div class="rc-top"><b class="rc-big" aria-label="评分 ${s.score}">${s.score.toFixed(1)}</b><div><div class="rc-lan">${[0, 1, 2, 3, 4].map(i => lamp(Math.max(0, Math.min(1, s.score / 2 - i)), i)).join('')}</div><span class="rc-sub">评分，全桌第 ${rank(s, q => q.score)}</span></div><p>${line(R, me.i)}</p></div>
    <div class="rc-cats">${CAT.map(([c, n, i, cl, f], j) => { const v = s.cat[c], av = S.reduce((a, q) => a + q.cat[c], 0) / S.length, r = rank(s, q => q.cat[c]); return `<div><b>${ic(i)}${n}</b><div class="rc-br ${cl}"><i style="width:${v / MAX * 100}%;--w:${(.6 + j * .3).toFixed(1)}s"></i><s style="left:${av / MAX * 100}%"></s></div><em>${f(s)}${v ? r === 1 ? '，<u>全桌第 1</u>' : `，第 ${r}` : ''}</em></div>`; }).join('')}</div>
    ${mine.length ? `<h3>你的高光<span class="rc-sub">点一下看回放；条上的竖线是全桌平均</span></h3><div class="rc-mo">${mine.map((x, i) => { const s = x.l.find(s => s.c) || x.l.find(s => s.sk); return `<button data-mo="${i}"><span class="rc-k">${s?.c ? ART.icon(s.c.k) : ic('skill')}</span><span><b>${x.b}</b><i class="rc-go"></i> 第 ${x.m.rd} 轮</span></button>`; }).join('')}</div>` : '<p class="rc-sub">条上的竖线是全桌平均。</p>'}
    ${row('<button data-pg="all">全员数据</button>')}</div></section>`; };
  const all = () => { const tr = s => { const p = P[s.i]; return `<tr class="${p === me ? 'me' : ''}"><td><div class="rc-p"><span class="rc-f">${ART.face(id(p))}</span><div><b>${name(p)}</b>${you(p)}<span>${ROLES[p.role].n}${p.alive ? '' : '，出局'}</span>${k.man?.(p) ? `<span class="rc-man">${k.man(p)}</span>` : ''}</div></div></td><td class="rc-s">${s.score.toFixed(1)}</td>${['hit', 'ko', 'save', 'tank'].map(c => `<td class="${s[c] && S.every(q => q[c] <= s[c]) ? 'm' : ''}">${s[c]}</td>`).join('')}</tr>`; }, l = w => S.filter(s => won(P[s.i]) === w).sort((a, b) => b.score - a.score).map(tr).join('');
    return `<section class="rc-pg rc-all an-up"><h2>${even ? '平局' : SIDE + '获胜'}</h2><table><thead><tr><th>角色</th><th>评分</th><th>伤害</th><th>击倒</th><th>救人</th><th>扛伤</th></tr></thead><tbody>${even ? '' : `${l(true)}<tr><td class="rc-side" colspan="6">其他人</td></tr>`}${l(false)}</tbody></table>${row('<button data-pg="mine">回到我的</button>')}</section>`; };
  const bar = (tag, sub, lit, skip = '跳过') => `<div class="rc-lb t"><span class="rc-tag"><b>${tag}</b><em>${sub}</em></span><span class="rc-ticks">${lit === null ? '' : Array.from({length: 6}, (_, i) => `<i class="${i <= lit ? 'on' : ''}"></i>`).join('')}</span><button class="rc-skip" id="rcSkip">${skip}</button></div>`;
  const wins = P.filter(won).sort((a, b) => (b === me) - (a === me)), at4 = (l, t) => { let a = 0; for (let i = 0; i < l.length; i++) { const n = (l[i].len || 1) * BAR; if (t < a + n || i === l.length - 1) return [i, a]; a += n; } };
  const PAGE = {
    win: () => `<div class="rc-win${won(me) ? '' : ' no'}"><div><h1 class="an-slam" style="--w:.1s">${tone}</h1><p class="an-up" style="--w:.7s">${even ? '' : `<b>${SIDE}获胜</b><br>`}${G.over.why}，打了 ${G.round} 轮</p></div><div class="rc-team">${wins.map((p, i) => `<div class="an-up" style="--w:${(1.2 + i * .3).toFixed(1)}s"><img src="${ART.src('h-' + id(p))}" alt="" width="200" height="240"><b>${name(p)}${you(p)}</b><span>${ROLES[p.role].n}</span></div>`).join('')}</div></div>`,
    open: () => `<div class="rc-open"><h1 class="an-slam">全场<br>高光</h1><div class="rc-who an-inr" style="--w:${BAR / 2}s">${full(hero)}</div><div class="rc-nm an-up" style="--w:${BAR}s">${mark(hero.role)}<span>${name(hero)}${you(hero)}<small>第 ${top.rd} 轮${top.no === G.turnNo && !even ? '，收尾的一个回合' : ''}</small></span></div></div>`,
    frz: () => { const s = top.sum, l = [[s.hit, '点伤害'], [s.ko, '人击倒'], [s.save, '次救回同伴'], [s.heal, '点体力回给同伴'], [s.ctrl, '张对手的牌']].filter(x => x[0]); return `<div class="rc-frz"><div class="rc-pn a an-inl">${full(hero)}${pl(hero)}</div><ul><li class="an-up" style="--w:.3s">一个回合里</li>${l.map(([n, x], i) => `<li class="an-up" style="--w:${(.6 + i * .6).toFixed(1)}s"><b>${n}</b> ${x}</li>`).join('')}</ul></div>`; }};
  box.innerHTML = `<div class="rc-bg"><i style="background-image:url(${ART.src('bg')})"></i><i style="background-image:url(${ART.src('dawn')})"></i></div><div class="rc-stage"></div>`; const stage = box.lastChild, css = (n, v) => box.style.setProperty(n, v);
  let T = 0, last = performance.now(), key = '', raf = 0, rep = null, page = 'mine', state = 'wait', t0 = last, wide = innerWidth <= 700;
  function paint() {
    let n, h, at = 0, head = '', dawn = 0, dim = .3, bars = true;
    if (rep) { const [i, a] = at4(rep.l, rep.t); n = 'r' + rep.i + '/' + i; at = rep.t - a; h = () => shot(rep.l[i]); head = bar('你的高光', `第 ${rep.m.rd} 轮`, (i + 1) / rep.l.length * 6 - 1, '关闭'); dawn = 1; }
    else if (T < OPEN) { n = 'win'; at = T; h = PAGE.win; head = bar('对局结束', '', null); }
    else if (T >= CARD) { n = 'card' + page; h = () => `<div class="rc-sheet">${page === 'mine' ? own() : all()}</div>`; dawn = 1; dim = 0; bars = false; }
    else if (T < CUT) { n = 'open'; at = T - OPEN; h = PAGE.open; head = bar('全场高光', '', null); }
    else if (T < FRZ) { const [i, a] = at4(film, T - CUT); n = 's' + i; at = T - CUT - a; h = () => shot(film[i]); head = bar('全场高光', `${name(hero)} · 第 ${top.rd} 轮`, (i + 1) / film.length * 6 - 1); dawn = i / film.length * .7; }
    else { n = 'frz'; at = T - FRZ; h = PAGE.frz; head = bar('全场高光', `${name(hero)} · 第 ${top.rd} 轮`, 6); dawn = .85; dim = 0; }
    if (n !== key) { const had = document.activeElement?.id; key = n; css('--dawn', dawn); css('--dim', dim); css('--o', (-Math.min(at, 9)).toFixed(2) + 's'); stage.innerHTML = h() + (bars ? head + '<div class="rc-lb b"><span class="rc-ly"></span></div>' : ''); wire(); if (had === 'rcSkip') (box.querySelector('#rcSkip') || box.querySelector('.ok'))?.focus({preventScroll: true}); }
    const e = stage.querySelector('.rc-ly'), t = SND.spot(SONG) ?? T, ly = LRC.filter(l => l[0] <= t).pop()?.[1] || ''; if (e && e.textContent !== ly) e.textContent = ly;
  }
  const skip = () => { if (rep) rep = null; else { T = CARD; state = 'done'; } paint(); };
  function wire() {
    const s = stage.querySelector('#rcSkip'); if (s) s.onclick = skip;
    for (const [i, , f] of k.btns) { const b = i && stage.querySelector('#' + i); if (b) b.onclick = f; }
    for (const b of stage.querySelectorAll('[data-pg]')) b.onclick = () => { page = b.dataset.pg; paint(); };
    for (const b of stage.querySelectorAll('[data-mo]')) b.onclick = () => { const x = mine[b.dataset.mo]; rep = {...x, i: b.dataset.mo, t: 0, n: beats(x.l) * BAR}; go(); };
    k.drawn?.();
  }
  /* 歌放到第几秒就演到第几秒。歌还没取到先等几秒；关了声音、取不到，或中途没声了，就自己计时 */
  function tick(now) {
    const dt = Math.min(.5, (now - last) / 1000); last = now; const p = SND.spot(SONG);
    if (rep) { rep.t += dt; if (rep.t >= rep.n + .6) rep = null; }
    else if (state === 'wait') { if (p !== null) state = 'song'; else if (SND.quiet(SONG) || now - t0 > 4000) state = 'own'; }
    else if (state === 'own' && p !== null && T < OPEN) { state = 'song'; T = p; } /* 歌来晚了，还在报胜负就跟回去 */ else if (state === 'song' && p !== null && p >= T - .5) T = p; else if (state !== 'done') { state = 'own'; T += dt; }
    if (!rep && T >= CARD) { T = CARD; state = 'done'; } paint(); raf = rep || state !== 'done' ? requestAnimationFrame(tick) : 0;
  }
  const go = () => { last = performance.now(); if (!raf) raf = requestAnimationFrame(tick); }, turn = () => { if (wide !== innerWidth <= 700) { wide = innerWidth <= 700; key = ''; paint(); } }, esc = e => { if (e.key === 'Escape' && document.getElementById('modal').hidden && (rep || state !== 'done')) skip(); };
  const pics = [...new Set([...film.flatMap(s => [s.a, ...[].concat(s.b)]), me.i].filter(i => i !== undefined))].map(i => 'f-' + id(P[i])); ART.load(pics.concat('dawn', 'cards', 'marks'));
  addEventListener('resize', turn); document.addEventListener('keydown', esc); box.hidden = false; SND.again(SONG); paint(); go();
  off = () => { cancelAnimationFrame(raf); raf = 0; removeEventListener('resize', turn); document.removeEventListener('keydown', esc); box.hidden = true; box.innerHTML = ''; off = null; };
}
CD.RECAP = {play, stop: () => off?.(), tally, reel, line, brief, W, SONG};
if (typeof module !== 'undefined') module.exports = CD.RECAP;
})((typeof window !== 'undefined' ? window : globalThis).CD);
