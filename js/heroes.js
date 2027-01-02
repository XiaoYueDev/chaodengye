/* 角色与技能，写法见 docs/技能钩子.md。技能对象：文字 + 引擎钩子 + act（主动技：选牌、选目标、执行、电脑打法） */
(function (root) {
'use strict';
const CD = root.CD, red = CD.red, SUITS = CD.SUITS, KINDS = CD.KINDS, jk = CD.jk;
const cheapest = (G, p, f, mx = 7) => G.cheap(p, p.hand.filter(f)).filter(c => G.val(p, c) < mx)[0];
/* 蓄力加 n 点，最多到 top。台面和回放上写出实际加了几点 */
const charge = async (G, p, k, top, n = 1) => { const was = p.v[k] || 0; p.v[k] = Math.min(top, was + n); if (p.v[k] > was) await G.did(p, `蓄力 +${p.v[k] - was}`, 'help', true); };
const cap = (p, k, n) => { p.v[k] = Math.min(n, (p.v[k] || 0) + 1); };
const near = (G, p) => G.others(p).filter(t => G.can(p, t) && G.inR(p, t)), any = (G, p) => G.others(p).filter(t => G.can(p, t));
/* 技能现在不能用的原因，写在 act.why 里 */
const USED = '本回合已经用过', NOCARD = '没有手牌', NOBODY = '现在没有可以选的人';
/* 防具挡不挡得住：c 是当突袭用的牌；不写就是凭空“视为使用”的突袭，没有颜色也没有属性，只有【蓑衣】挡得住 */
const lands = (p, t, c) => p.eq.w?.k === 'blade' || p.v.sure || !(CD.armor(t) === 'cape' && !c?.nat && p.eq.w?.k !== 'fan' || CD.armor(t) === 'wood' && c && !red(c));
/* 电脑挑突袭的目标：去掉突袭对其无效的人 */
const prey = (G, p, l, c) => G.foes(p, l.filter(t => G.soft(p, t, c?.nat) && lands(p, t, c)));
/* 手里现在就能打出去、而且打得中敌人的突袭 */
const shots = (G, p, l) => p.hand.filter(c => G.kind(p, c) === 'hit' && prey(G, p, l || near(G, p), c).length);
const H = {};
/* fac 职业，no 编号，t 称号 */
const add = (id, n, t, fac, no, hp, line, skills, x = {}) => { H[id] = {id, n, title: t, fac, no, hp, line, skills, ...x}; };
/* 放在别人身上的标记（p.m.名字）怎么显示：tag 头像角标，say 状态说明，bad 表示会妨碍对方（红色） */
const M = CD.MARKS = {}, mark = (k, o) => { M[k] = o; };
mark('safe', {tag: () => '非熄灯客', say: () => '「明察」查过，不是熄灯客'});
mark('needle', {bad: true, tag: v => '弹' + SUITS[v.c.s], say: v => `「爆弹」放的“弹”，花色是${SUITS[v.c.s]}：使用或打出这种花色的牌后，受到 1 点伤害`});
mark('moon', {tag: v => '月 ' + v, say: v => `${v} 枚“月”：「新月」可以全部移去，视为对其使用一张【突袭】`});
mark('king', {tag: v => '霸王 ' + v.length, say: v => `${v.length} 张扣着的“霸王”：发动「霸王」的角色计算与其的距离 -${v.length}`});
mark('tideCards', {tag: v => '潮 ' + v.length, say: (v, p) => `${v.length} 张扣着的“潮”：${p.m.tideBy === p ? '「宿命」会在自己的准备阶段收回' : '「漩涡」让其在出牌阶段开始时可以全部获得'}`});
mark('rewind', {tag: () => '时波', say: () => '「时波」扣着的一张牌：当前回合结束时获得它，并回复 1 点体力'});
mark('scrap', {tag: () => '塔', say: () => '「磁力」扣着的“塔”：受到伤害后，可以弃置两张手牌，令来源失去 1 点体力'});
mark('seal', {tag: () => '印', say: () => '1 枚“印”：可能被「追芒」追加为【突袭】的目标'});
mark('sand', {tag: () => '砂', say: c => `「疾射」放的“砂”，是【${KINDS[c.k].n}】${SUITS[c.s]}${CD.rank(c.h)}：计算与放“砂”的角色的距离 +1`});
const SPOT = {j: '判定区', h: '角色牌', w: '武器栏', a: '防具栏', p: '+1 信物栏', m: '-1 信物栏'};
mark('mech', {bad: true, tag: v => '械 ' + v.length, say: v => '“械”：' + v.map(x => `${SPOT[x.at]}【${KINDS[x.c.k].n}】${SUITS[x.c.s]}${CD.rank(x.c.h)}`).join('、')});
mark('joy', {}); // 有“忘忧”的人会多一个技能，角标和说明都写在那个技能上

add('axu', '阿絮', '巷口风筝匠', '法', '003', 3, '线在我手里，风在天上。', [
  {id: 'wind', n: '微笑', tag: '锁定技', d: '锁定技，当你造成或受到伤害后，你获得1枚“风”（至多2枚）。其他角色计算与你的距离+X（X为“风”数）。回合开始时，你移去所有“风”。',
    async onDeal(G, p) { if ((p.v.wind || 0) >= 2) return; cap(p, 'wind', 2); await G.note(p, '微笑', '获得 1 枚“风”'); await G.did(p, '“风” +1', 'help'); }, async onDamaged(G, p) { await this.onDeal(G, p); }, far: (G, p) => p.v.wind || 0, turnStart(G, p) { p.v.wind = 0; }, badge: p => p.v.wind ? ['风', p.v.wind] : null, say: p => `${p.v.wind} 枚“风”：别人计算与自己的距离 +${p.v.wind}，自己的回合开始时移去`},
  {id: 'reel', n: '绽放', tag: '主动', d: '出牌阶段限一次，你可以将一张红色手牌当无距离限制的【突袭】使用。若此【突袭】未造成伤害，结算结束后，你获得此牌。',
    act: {hit: true, why: (G, p) => p.t.reel ? USED : (p.t.hits || 0) >= G.hitLimit(p) ? G.whyHit(p) : '没有红色手牌', can: (G, p) => !p.t.reel && (p.t.hits || 0) < G.hitLimit(p) && p.hand.some(red), cards: {min: 1, max: 1, f: (G, p, c) => red(c)}, targets: {min: 1, max: (G, p) => 1 + G.sum(p, 'hitTargets'), f: (G, p, t) => t !== p && G.can(p, t)},
      async run(G, p, cs, ts) { p.t.reel = 1; await G.skill(p, '绽放', '', ts); await G.use(p, cs[0], ts, {as: 'hit', conv: true, far: true, keep: r => r && !r.some(Boolean)}); },
      ai(G, p) { const c = cheapest(G, p, red, p.hp < p.max ? 8 : 99), t = c && prey(G, p, any(G, p), c)[0]; return t && {score: 56, cards: [c], targets: [t]}; }}}
]);

add('ali', '阿璃', '寒夜琉璃匠', '法', '014', 2, '碎了也好看，才是好琉璃。', [
  {id: 'blow', n: '月盈', tag: '触发', d: '游戏开始时，你获得1点护盾值。弃牌阶段结束时，你可以获得X点护盾值（X为你于此阶段弃置的牌数），护盾值至多补至存活角色数的一半（向上取整）。',
    start(G, p) { p.shield++; }, async afterDiscard(G, p, n) { const m = Math.ceil(G.alive().length / 2); if (!n || p.shield >= m) return; await G.note(p, '月盈', '获得护盾'); await G.addShield(p, n, m); }},
  {id: 'shard', n: '月芒', tag: '主动', d: '出牌阶段限一次，你可以失去X点护盾值，视为对你攻击范围内的X名其他角色使用一张【突袭】（无次数限制）。',
    act: {hit: true, why: (G, p) => p.t.shard ? USED : '没有护盾', can: (G, p) => !p.t.shard && p.shield > 0, targets: {min: 1, max: (G, p) => p.shield, f: (G, p, t) => G.can(p, t) && G.inR(p, t)},
      async run(G, p, cs, ts) { p.t.shard = 1; p.shield -= ts.length; await G.skill(p, '月芒', `失去 ${ts.length} 点护盾`, ts); await G.did(p, `护盾 −${ts.length}`, 'harm'); await G.attack(p, ts); },
      ai(G, p) { const l = prey(G, p, near(G, p)).slice(0, p.shield - (p.hp <= 1 ? 1 : 0)); return l.length && {score: 54, targets: l}; }}}
], {max: 4});

add('fangyuan', '方圆', '磨镜之人', '刺', '017', 3, '哪边是我，你说了不算。', [
  {id: 'swap', n: '铸镜', tag: '主动', d: '游戏开始时，你将牌堆顶的三张牌扣置于角色牌上，称为“镜像”。你可以随时观看“镜像”。出牌阶段限一次，你可以交换所有手牌与所有“镜像”。若交换前两者数量相等，本阶段你可以多使用一张【突袭】。',
    start(G, p) { p.v.mir = [G.top(), G.top(), G.top()].filter(Boolean); }, badge: p => ['镜像', (p.v.mir || []).length], say: p => `${(p.v.mir || []).length} 张扣着的“镜像”：「铸镜」可以拿所有手牌交换，「见影」可以移去一张，令一张牌对自己无效`, stash: p => ['镜像', p.v.mir],
    act: {why: (G, p) => p.t.swap ? USED : '没有手牌，也没有“镜像”', can: (G, p) => !p.t.swap && p.v.mir.length + p.hand.length > 0, async run(G, p) { p.t.swap = 1; const eq = p.v.mir.length === p.hand.length, h = p.hand; p.hand = p.v.mir; p.v.mir = h; if (eq) p.t.moreHit = (p.t.moreHit || 0) + 1; await G.skill(p, '铸镜', eq ? '本阶段可以多使用一张【突袭】' : ''); await G.did(p, `换来 ${p.hand.length} 张`, 'help'); if (eq) await G.did(p, '突袭次数 +1', 'help'); },
      ai: (G, p) => p.v.mir.length < p.hand.length ? p.hand.length > G.handLimit(p) && {score: 3} : {score: p.v.mir.length === p.hand.length && p.v.mir.some(c => c.k === 'hit') ? 56.8 : 4}}},
  {id: 'shatter', n: '见影', tag: '触发', d: '每轮限一次，当你成为其他角色使用牌的唯一目标后，你可以移去一张“镜像”，令此牌对你无效。',
    async void(G, p, src, k) { if (p.r.shatter || !p.v.mir?.length || src === p) return; const [c] = await G.chooseCards(p, {title: `「见影」：移去一张“镜像”，令${src.n}的【${KINDS[k].n}】无效？`, list: p.v.mir, min: 1, max: 1, opt: true, ai: () => /lantern|dig|market|salve/.test(k) || G.att(p, src) < .8 || k === 'hit' && p.hp > 2 && p.hand.some(c => G.kind(p, c) === 'dodge') ? [] : [G.cheap(p, p.v.mir)[0]]}); if (!c) return; p.r.shatter = 1; p.v.mir.splice(p.v.mir.indexOf(c), 1); G.disc.push(c); await G.skill(p, '见影', `移去${G.cn(c)}`); await G.did(p, '移去 1 张“镜像”', 'gold'); return true; }}
]);

add('jiugao', '钟九皋', '一声破晓', '战', '020', 4, '一声比一声高，才叫报时。', [
  {id: 'climb', tank: ['bell', 3], n: '一骑', tag: '蓄力技', d: '蓄力技（1/3），当你使用或打出的牌点数大于本回合你使用或打出的上一张牌时，你获得1点蓄力点。出牌阶段限一次，你可以消耗3点蓄力点，视为对一名其他角色使用一张【突袭】（无距离和次数限制），此【突袭】造成的伤害+1。',
    start(G, p) { p.v.bell = 1; }, async onUse(G, p, c) { const up = p.v.bt === G.turnNo && c.h > p.v.bh; p.v.bt = G.turnNo; p.v.bh = c.h; if (up) await charge(G, p, 'bell', 3); }, badge: p => ['蓄力', p.v.bell || 0], say: p => `蓄力 ${p.v.bell || 0}/3：满 3 点可以发动「一骑」，视为使用一张伤害 +1 的【突袭】`,
    orderBonus(G, p, c) { if (p.v.bell >= 3) return 0; const l = p.v.bt === G.turnNo ? p.v.bh : 0; return c.h > l ? 25 + (13 - c.h) * 3 : 0; },
    act: {hit: true, why: (G, p) => p.t.climb ? USED : `要攒满 3 点蓄力，现在有 ${p.v.bell || 0} 点`, can: (G, p) => p.v.bell >= 3 && !p.t.climb, targets: {min: 1, max: 1, f: (G, p, t) => t !== p && G.can(p, t)},
      async run(G, p, cs, ts) { p.t.climb = 1; p.v.bell = 0; await G.skill(p, '一骑', '', ts); await G.attack(p, ts, {dmg: 1, far: true}); },
      ai(G, p) { const t = prey(G, p, any(G, p))[0]; return t && {score: 130, targets: [t]}; }}},
  {id: 'alarm', n: '当千', tag: '响应', d: '每轮限一次，你可以将一张红色手牌当【拨雾】使用。', asClear: (G, p, c) => !p.r.usedClear && c.k !== 'clear' && red(c)}
]);

add('xiaying', '夏萤', '捕萤之人', '刺', '033', 4, '亮着的，都是我的路标。', [
  {id: 'spark', n: '月光', tag: '转换技', d: '转换技，出牌阶段限一次，弦月：你可以令一名你攻击范围外的其他角色获得一枚“月”标记。赤月：你可以令与你相邻的角色各获得一枚“月”标记。',
    act: {why: (G, p) => p.t.spark ? USED : '其他人都在你的攻击范围内', can: (G, p) => !p.t.spark && (p.v.near ? true : G.others(p).some(t => !G.inR(p, t))), targets: {min: (G, p) => p.v.near ? 0 : 1, max: (G, p) => p.v.near ? 0 : 1, f: (G, p, t) => t !== p && G.can(p, t) && !G.inR(p, t)},
      async run(G, p, cs, ts) { p.t.spark = 1; const l = [], nm = p.v.near ? '赤月' : '弦月'; for (const t of p.v.near ? G.neighbours(p) : ts) if (!await G.spared(t, p, '月光')) l.push(t); p.v.near = !p.v.near; l.forEach(t => t.m.moon = (t.m.moon || 0) + 1); await G.skill(p, '月光·' + nm, l.map(t => t.n).join('、') + '获得“月”', l); for (const t of l) await G.did(t, '得 1 枚“月”', 'harm'); },
      ai(G, p) { if (p.v.near) return G.neighbours(p).some(t => G.att(p, t) >= .8) ? {score: 63} : null; const t = G.foes(p, any(G, p).filter(t => !t.m.moon && !G.inR(p, t)))[0]; return t ? {score: 63, targets: [t]} : null; }}, badge: p => [p.v.near ? '赤月' : '弦月', ''], say: p => p.v.near ? '「月光」现在是赤月：令相邻的角色各获得 1 枚“月”' : '「月光」现在是弦月：令一名攻击范围外的角色获得 1 枚“月”'},
  {id: 'chase', n: '新月', tag: '主动', d: '出牌阶段，你可以移去一名其他角色的所有“月”标记，视为对其使用一张【突袭】（无距离限制，不计入使用次数）。若此【突袭】被【闪身】抵消，你失去〖新月〗直到回合结束。',
    onMiss(G, p) { if (p.t.chasing) p.t.chased = 1; },
    act: {hit: true, why: (G, p) => p.t.chased ? '本回合这样使用的【突袭】没有造成伤害，不能再用' : G.others(p).some(t => t.m.moon) ? NOBODY : '还没有人带着“月”标记', can: (G, p) => !p.t.chased && G.others(p).some(t => t.m.moon && G.can(p, t)), targets: {min: 1, max: 1, f: (G, p, t) => t !== p && t.m.moon && G.can(p, t)},
      async run(G, p, cs, ts) { ts[0].m.moon = 0; await G.skill(p, '新月', '', ts); await G.did(ts[0], '“月”全部移去', 'gold'); p.t.chasing = 1; await G.attack(p, ts, {far: true}); p.t.chasing = 0; },
      ai(G, p) { const t = prey(G, p, G.others(p).filter(t => t.m.moon && G.can(p, t)))[0]; return t && {score: 62, targets: [t]}; }}}
]);

/* 「忘忧」牌：放在谁那里，谁就能把它当【暖汤】用 */
const JOY = CD.JOY = {id: 'joy', n: '忘忧牌', tag: '状态', d: '你可以移去一张“忘忧”，视为使用一张【暖汤】。', badge: p => p.m.joy ? ['忘忧', p.m.joy.length] : null, say: p => `${p.m.joy.length} 张“忘忧”：${p.m.joy.map(c => `【${KINDS[c.k].n}】${SUITS[c.s]}${CD.rank(c.h)}`).join('、')}，可以当【暖汤】用`,
  act: {why: (G, p) => p.m.joy ? '体力是满的' : '没有“忘忧”', can: (G, p) => p.m.joy && p.hp < p.max, async run(G, p) { G.dropJoy(p, p.m.joy[0]); await G.skill(p, '忘忧', '移去一张“忘忧”，视为使用【暖汤】'); await G.did(p, '移去 1 张“忘忧”', 'gold'); await G.ev('as', {p, k: 'soup', use: true}); await G.heal(p, 1); }, ai: (G, p) => p.hp <= 2 && {score: 87}}};
add('wenbo', '温伯', '巷尾粥铺', '辅', '039', 3, '欠的不是钱，是人情。', [
  {id: 'debt', n: '胡笳', tag: '主动', d: '出牌阶段限一次，你可以弃置X张手牌，令一名你攻击范围内的其他角色选择一项：①交给你一张装备牌；②失去1点体力；③弃置一张手牌并令其攻击范围内的一名其他角色（你除外）重复此流程（X为正整数，至多重复X次，每名角色限一次）。',
    act: {why: (G, p) => p.t.debt ? USED : NOCARD, can: (G, p) => !p.t.debt && p.hand.length > 0, cards: {min: 1, max: 20, f: () => true}, targets: {min: 1, max: 1, f: (G, p, t) => G.can(p, t) && G.inR(p, t)},
      async run(G, p, cs, ts) {
        p.t.debt = 1; await G.skill(p, '胡笳', `弃置 ${cs.length} 张手牌`, ts); await G.discard(p, cs); let q = ts[0], left = cs.length; const seen = [q]; G.harm(p, q, .8);
        while (q && q.alive && p.alive && !G.over) {
          if (await G.spared(q, p, '胡笳')) break;
          const eq = q.hand.filter(c => KINDS[c.k].type === 'e').concat(G.eqs(q)), l = left > 0 && q.hand.length ? G.others(q).filter(z => z !== p && !seen.includes(z) && G.inR(q, z)) : [], o = []; if (eq.length) o.push([1, '交给' + p.n + '一张装备牌']); o.push([2, '失去 1 点体力']); if (l.length) o.push([3, '弃一张手牌，转给别人']);
          const k = await G.choose(q, `${p.n}的「胡笳」：选择一项`, o, () => l.length && G.foes(q, l).length ? 3 : eq.length && (q.hp <= 3 || G.att(q, p) < 0) ? 1 : q.hp > 1 || !l.length ? eq.length ? 1 : 2 : 3);
          if (k === 1) { const [e] = await G.chooseCards(q, {title: '「胡笳」：交出哪张装备牌？', list: eq, min: 1, ai: () => [G.cheap(q, eq)[0]]}); await G.steal(p, q, e); G.log(`${G.nm(q)}交出${G.cn(e)}`); await G.ev('move', {from: q, to: p, n: 1, k: e.k}); break; }
          if (k !== 3) { await G.loseHp(q, 1, p); break; }
          const [c, r] = await G.chooseGive(q, {title: '「胡笳」：弃一张手牌，转给谁？', list: q.hand, to: l, say: '弃置#，转给@。', ai: () => [G.cheap(q, q.hand)[0], G.foes(q, l)[0] || l[0]]}); await G.discard(q, [c], false, null, p); left--; seen.push(r); q = r; await G.ev('skill', {p, n: '胡笳', ts: [q]}); } },
      ai(G, p) { const t = G.foes(p, near(G, p))[0], c = cheapest(G, p, () => true, p.hand.length > p.hp ? 8 : 4.6); return t && c && {score: 30, cards: [c], targets: [t]}; }}},
  {id: 'porridge', once: 'pot', n: '忘忧', tag: '限定技', d: '限定技，准备阶段，你可以选择包括你在内的至多X名角色，令其各回复1点体力且可各将一张牌正面朝上置于其角色牌上，称为“忘忧”（X为你装备区内的牌数+1）。一名角色需要使用【暖汤】时，其可以移去一张“忘忧”，视为使用一张【暖汤】。',
    async prep(G, p) { if (p.v.pot) return; const X = G.eqs(p).length + 1, pals = G.pals(p); if (!await G.yes(p, `发动「忘忧」？你和至多 ${X - 1} 名其他角色各回复 1 点体力，并可存一张“忘忧”。（每局一次）`, () => { const h = +(p.hp < p.max) + Math.min(X - 1, pals.filter(t => t.hp < t.max).length); return p.hp <= 1 || h >= Math.max(2, X) || (X > 1 && pals.some(t => t.hp <= 1)); })) return;
      p.v.pot = 1; const o = await G.chooseTargets(p, {title: `「忘忧」：再选至多 ${X - 1} 名其他角色`, list: X > 1 ? G.others(p) : [], min: 0, max: X - 1, opt: true, ai: () => [...pals.filter(t => t.hp < t.max), ...pals.filter(t => t.hp >= t.max)].slice(0, X - 1)}), ts = [p, ...o]; await G.skill(p, '忘忧', ts.map(t => t.n).join('、'), ts, 'once');
      for (const t of ts) { if (await G.spared(t, p, '忘忧')) continue; if (await G.heal(t, 1, p)) G.feat(p, 'pot'); const l = G.cards(t); const [c] = await G.chooseCards(t, {title: '「忘忧」：可以将一张牌放到自己的角色牌上，之后当【暖汤】用', list: l, min: 1, max: 1, opt: true, ai: () => t.hand.length >= 2 ? [G.cheap(t, t.hand)[0]] : []}); if (!c) continue; await G.take(t, c); if (!t.alive) { G.disc.push(c); continue; } (t.m.joy = t.m.joy || []).push(c); if (!t.sk.includes(JOY)) t.sk.push(JOY); G.log(`${G.nm(t)}将${G.cn(c)}作为“忘忧”`); await G.did(t, '放 1 张“忘忧”', 'gold'); } }}
]);

add('guting', '顾停', '停摆的钟', '辅', '043', 3, '别急，时候还没到。', [
  {id: 'needle', n: '爆弹', tag: '主动', d: '出牌阶段限一次，你可以将一张手牌正面向上置于一名没有“弹”的其他角色的角色牌上，称为“弹”。当其使用或打出与“弹”花色相同的牌后，其受到你造成的1点伤害，然后移去“弹”。',
    act: {why: (G, p) => p.t.needle ? USED : p.hand.length ? '其他人都已经有“弹”' : NOCARD, can: (G, p) => !p.t.needle && p.hand.length > 0 && G.others(p).some(t => !t.m.needle), cards: {min: 1, max: 1, f: () => true}, targets: {min: 1, max: 1, f: (G, p, t) => t !== p && !t.m.needle && G.can(p, t)},
      async run(G, p, cs, ts) { p.t.needle = 1; if (await G.spared(ts[0], p, '爆弹')) return; await G.take(p, cs[0]); ts[0].m.needle = {c: cs[0], p}; await G.skill(p, '爆弹', `${G.cn(cs[0])}置于${ts[0].n}处`, ts); await G.did(ts[0], '放上“弹”', 'harm'); G.harm(p, ts[0], .7); },
      ai(G, p) { const c = cheapest(G, p, () => true, p.hand.length > p.hp ? 7 : 5), t = G.foes(p, any(G, p).filter(t => !t.m.needle))[0]; return c && t && {score: 35, cards: [c], targets: [t]}; }},
    async seeUse(G, p, q, c) { const d = q.m.needle; if (d && d.p === p && d.c.s === c.s && q !== p) { q.m.needle = null; G.disc.push(d.c); await G.skill(p, '爆弹', q.n + '触发了“弹”', [q]); await G.did(q, '“弹”移去', 'gold'); G.feat(p, 'bomb', await G.damage(q, 1, p)); } }},
  {id: 'rewind', keep: ['turnEnd'], n: '时波', tag: '触发', d: '每轮限一次，一名角色受到伤害后，你可以将一张手牌扣置于其角色牌上。当前回合结束时，其获得此牌并回复1点体力。',
    async seeDamage(G, p, t) { if (p.r.rewind || !p.hand.length || t.m.rewind) return; const c = await G.respond(p, `「时波」：扣置一张手牌，让${t === p ? '自己' : t.n}在回合结束时获得它并回复 1 点体力？`, () => true, l => G.att(p, t) <= -.8 ? G.cheap(p, l)[0] : null); if (!c) return; p.r.rewind = 1; if (await G.spared(t, p, '时波')) return; await G.take(p, c, true); t.m.rewind = {c, p}; await G.skill(p, '时波', '对象是' + t.n, [t]); await G.did(t, '扣 1 张“时波”', 'gold'); },
    async turnEnd(G, p) { for (const t of G.ps) { const d = t.m.rewind; if (!d || d.p !== p) continue; t.m.rewind = null; if (t.alive) { G.give(t, d.c); await G.note(p, '时波', `${t.n}获得扣着的牌`, [t]); await G.got(t, 1); await G.heal(t, 1, p); } else G.disc.push(d.c); } }}
]);

add('keyuan', '柯远', '远海图师', '射', '044', 4, '图上没画的地方，才值得去。', [
  {id: 'sails', n: '左轮', tag: '触发', d: '你装备区内每有一张牌，你于出牌阶段便可多使用一张【突袭】。每轮限一次，当你失去装备区内的一张牌后，你可以获得弃牌堆中一张与之副类别相同的牌。',
    moreHit: (G, p) => G.eqs(p).length, loveEq: (G, p) => !p.r.sails,
    async lostEq(G, p, c, s) { if (p.r.sails || G.over) return; const l = G.disc.filter(x => KINDS[x.k].slot === s); if (!l.length) return; const [x] = await G.chooseCards(p, {title: `「左轮」：从弃牌堆获得一张${CD.SLOTS[s]}？`, list: l, min: 1, max: 1, opt: true, ai: () => [G.cheap(p, l).pop()]}); if (!x) return; p.r.sails = 1; G.disc.splice(G.disc.indexOf(x), 1); G.give(p, x); await G.skill(p, '左轮', '获得' + G.cn(x)); await G.got(p, 1); }},
  {id: 'broadside', once: 'broad', live: (G, p) => G.cur === p && G.ph === 'play' && p.t.broad === G.alive().length, n: '狂热', tag: '限定技', d: '限定技，出牌阶段，你可以令你于此阶段使用的【突袭】可额外指定至多两名目标，直到本阶段结束或有角色死亡。',
    hitTargets: (G, p) => p.t.broad === G.alive().length ? 2 : 0,
    act: {why: (G, p) => '限定技，这一局已经用过', can: (G, p) => !p.v.broad, async run(G, p) { p.v.broad = 1; p.t.broad = G.alive().length; await G.skill(p, '狂热', '【突袭】可以额外指定两名目标', [], 'once'); await G.did(p, '突袭目标 +2', 'help'); },
      ai(G, p) { const n = p.hand.filter(c => G.kind(p, c) === 'hit').length, k = Math.min(n, G.hitLimit(p) - (p.t.hits || 0)), f = prey(G, p, near(G, p)).length; return k >= 1 && f >= 2 && {score: 59}; }}}
]);

// 「灼日」对每名角色整局限一次，发动了就算，不看有没有翻面
const sunOk = (p, t) => !(p.v.sun || []).includes(t.i);
add('feizhan', '飞盏', '半空之盏', '射', '045', 3, '看好了，它会自己回来。', [
  {id: 'throw', n: '余晖', tag: '触发', d: '游戏开始时，你废除武器栏。你可以将一张武器牌当【突袭】使用或打出。你以此法使用或打出【突袭】后，或你使用的【突袭】造成伤害后，你于武器栏上放置1枚“日”标记。你每有1枚“日”标记，攻击范围便+1。',
    start(G, p) { p.ban.w = 1; }, as: (G, p, c) => KINDS[c.k].slot === 'w' ? 'hit' : null, orderBonus: (G, p, c) => KINDS[c.k].slot === 'w' ? .6 : 0, /* 电脑先用武器牌当突袭，多得一枚“日” */ async onUse(G, p, c, k) { if (KINDS[c.k].slot === 'w' && k === 'hit') { p.v.reach = (p.v.reach || 0) + 1; await G.did(p, '“日” +1', 'help', true); } }, async onHit(G, p) { p.v.reach = (p.v.reach || 0) + 1; await G.note(p, '余晖', '放置 1 枚“日”'); await G.did(p, '“日” +1', 'help'); }, range: (G, p) => p.v.reach || 0, badge: p => ['日', p.v.reach || 0], say: p => `${p.v.reach || 0} 枚“日”：攻击范围 +${p.v.reach || 0}`},
  {id: 'scry', n: '射击', tag: '触发', d: '出牌阶段限一次，当你使用【突袭】指定目标后，你可以观看牌堆顶的1+X张牌（X为你的攻击范围），你可以获得其中一张基本牌，然后将剩余牌中的至多两张以任意顺序置于牌堆顶，其余牌以任意顺序置于牌堆底。',
    async onAim(G, p) { if (p.t.scry || G.cur !== p || G.ph !== 'play') return; const n = Math.min(1 + G.range(p), G.deck.length + G.disc.length); if (n < 1 || !await G.yes(p, `「射击」：观看牌堆顶的 ${n} 张牌？`, () => true)) return; p.t.scry = 1;
      let l = Array.from({length: n}, () => G.top()); const base = l.filter(c => KINDS[c.k].type === 'b'), hot = c => c.h + G.range(p) >= 13, prize = G.foes(p, any(G, p).filter(t => !t.stun && sunOk(p, t))).length;
      const [got] = base.length ? await G.chooseCards(p, {title: `「射击」：牌堆顶的 ${n} 张牌，可以获得其中一张基本牌`, list: base, show: l, min: 1, max: 1, opt: true, ai: () => { const v = c => G.val(p, c) - (prize && hot(c) && l.filter(hot).length <= Math.min(2, prize) ? 2 : 0); const c = base.filter(c => c.k !== 'poison').sort((a, b) => v(b) - v(a))[0]; return c ? [c] : []; }}) : [];
      if (got) l = l.filter(c => c !== got);
      const up = l.length ? await G.chooseCards(p, {title: `「射击」：剩下 ${l.length} 张，选至多两张放回牌堆顶，先点的在最上面。没选的放到牌堆底`, list: l, min: 1, max: 2, opt: true, order: true, ai: () => { /* 点数够大的留给「灼日」判定；没有就看下家是谁 */ const h = l.filter(hot).sort((a, b) => a.h - b.h).slice(0, Math.min(2, prize)); if (h.length) { G.hint('把点数够大的牌留在牌堆顶，给「灼日」判定用'); return h; } const q = G.others(p)[0]; if (!q || prize && G.range(p) >= 2) return []; const v = l.slice().sort((a, b) => G.val(q, b) - G.val(q, a)); return G.att(p, q) <= -.8 ? v.slice(0, 2) : G.att(p, q) >= .8 ? v.reverse().slice(0, 2) : []; }}) : [];
      l = l.filter(c => !up.includes(c)); const low = l.length > 1 ? await G.chooseCards(p, {title: `「射击」：其余 ${l.length} 张放到牌堆底。想调整顺序就依次点，先点的在上面；不选就按现在的顺序`, list: l, min: 1, max: l.length, opt: true, order: true, ai: () => []}) : [];
      G.deck.unshift(...[...low, ...l.filter(c => !low.includes(c))].reverse()); G.deck.push(...up.slice().reverse()); p.t.known = up; if (got) G.give(p, got);
      await G.skill(p, '射击', `观看牌堆顶 ${n} 张牌，${got ? '获得一张基本牌，' : ''}${up.length ? `${up.length} 张放回牌堆顶` : '没有放回牌堆顶'}${l.length ? `，${l.length} 张放到牌堆底` : ''}`); if (got) { await G.got(p, 1); await G.passBane(p, [got]); } }},
  {id: 'freeze', n: '灼日', tag: '主动', d: '出牌阶段，你可以令一名其他角色进行判定，若判定牌的点数与你的攻击范围之和不小于13，其翻面（每名角色限一次）。',
    act: {why: (G, p) => '这一局已经对每个人都用过', can: (G, p) => G.others(p).some(t => sunOk(p, t)), targets: {min: 1, max: 1, f: (G, p, t) => t !== p && G.can(p, t) && sunOk(p, t)},
      async run(G, p, cs, ts) { const t = ts[0]; (p.v.sun = p.v.sun || []).push(t.i); await G.skill(p, '灼日', '', ts); G.harm(p, t, .8); if (await G.spared(t, p, '灼日')) return; const c = await G.flip(t, '灼日'); if (G.over) return; const x = c.h + G.range(p); G.log(`点数 ${CD.rank(c.h)} 加攻击范围 ${G.range(p)} 等于 ${x}${x >= 13 ? '' : '，没有效果'}`); if (x >= 13) await G.turnOver(t); else await G.did(t, '没有效果'); },
      ai(G, p) { const c = G.deck[G.deck.length - 1], sure = !!c && !!p.t.known?.includes(c); /* 「射击」刚看过的牌顶 */ if (sure ? c.h + G.range(p) < 13 : G.range(p) < 2 && p.hp > 1) return null; /* 只有一次机会，等成功率高些再用 */ const t = G.foes(p, any(G, p).filter(t => !t.stun && sunOk(p, t))).sort((a, b) => b.hand.length - a.hand.length)[0]; if (t && sure) G.hint('牌堆顶是自己用「射击」留的，点数够让对方翻面'); return t && {score: sure ? 58 : 40, targets: [t]}; }}}
]);

/* “潮”：扣在角色身上的牌，p.m.tideCards，p.m.tideBy 是谁放的 */
const tides = G => G.ps.reduce((n, t) => n + (t.alive && t.m.tideCards?.length || 0), 0);
/* 电脑怎么放“潮”：同伴一人一张（对方拿走，自己还能摸一张），其余放自己身上，下回合收回。闪身、暖汤这些保命的牌留在手里，除非手牌超过上限 */
const moor = (G, p) => { const l = G.cheap(p, p.hand), over = Math.max(0, p.hand.length - G.handLimit(p)), cs = l.filter((c, i) => i < over || !/^(dodge|soup|edge|clear)$/.test(c.k)).slice(0, 3), pals = G.pals(p).filter(t => t !== p && G.can(p, t) && !t.stun && !t.m.tideCards?.length); return cs.map((c, i) => [c, pals[i] || p]); };
add('baidu', '白渡', '引潮之人', '辅', '046', 3, '上船吧，潮水认得路。', [
  {id: 'ferry', n: '宿命', tag: '触发', d: '出牌阶段结束时，你可以将至多三张手牌任意分配并扣置于一至三名角色的角色牌上，称为“潮”。其他角色计算与你的距离时+X（X为场上“潮”的数量），计算与除你以外有“潮”的角色的距离时+1。你的准备阶段，你收回所有“潮”。',
    far: G => tides(G), stash: p => ['潮', p.m.tideBy === p ? p.m.tideCards : [], false],
    async playEnd(G, p) { if (!p.hand.length) return; const plan = moor(G, p), all = G.alive().filter(t => t === p || G.can(p, t));
      const cs = await G.chooseCards(p, {title: '「宿命」：选至多三张手牌扣下作为“潮”，下一步选放在谁那里', list: p.hand, min: 1, max: 3, opt: true, order: true, ai: () => plan.map(x => x[0])}); if (!cs.length) return;
      const ts = await G.chooseTargets(p, {title: `「宿命」：${cs.length} 张“潮”扣置给谁？可以选自己${cs.length > 1 ? '，选几人就按先后分' : ''}`, list: all, min: 1, max: cs.length, opt: true, ai: () => [...new Set(plan.map(x => x[1]))]}); if (!ts.length) return;
      const nm = t => t === p ? '自己' : t.n, k = ts.length === 1 ? cs.length : cs.length > ts.length ? await G.choose(p, '「宿命」：三张“潮”怎么分？', [[1, `${G.cn(cs[0])}给${nm(ts[0])}，其余两张给${nm(ts[1])}`], [2, `前两张给${nm(ts[0])}，${G.cn(cs[2])}给${nm(ts[1])}`]], () => plan.filter(x => x[1] === ts[0]).length) : 1;
      const put = ts.map((t, i) => [t, i ? i === ts.length - 1 ? cs.slice(k + i - 1) : [cs[k + i - 1]] : cs.slice(0, k)]); await G.skill(p, '宿命', '扣置“潮”：' + put.map(([t, l]) => `${nm(t)} ${l.length} 张`).join('、'), ts);
      for (const [t, l] of put) { if (t !== p && await G.spared(t, p, '宿命')) continue; for (const c of l) await G.take(p, c, true); (t.m.tideCards ||= []).push(...l); t.m.tideBy = p; if (t !== p) G.help(p, t, .7); await G.did(t, `扣 ${l.length} 张“潮”`); await G.ev('mark', {p: t}); } },
    async prep(G, p) { let n = 0; for (const t of G.ps) if (t.m.tideBy === p && t.m.tideCards?.length) { const x = t.m.tideCards; t.m.tideCards = null; n += x.length; x.forEach(c => G.give(p, c)); } if (n) { G.log(`${G.nm(p)}收回场上的 ${n} 张“潮”`); await G.note(p, '宿命', '收回“潮”'); await G.got(p, n, '收回'); } }},
  {id: 'aboard', n: '漩涡', tag: '触发', d: '有“潮”的其他角色于其出牌阶段开始时，可以获得其角色牌上的所有“潮”。若如此做，你摸一张牌，且此阶段内，你攻击范围内的角色也视为在其攻击范围内。',
    async seePlay(G, p, q) { if (q !== p && q.m.tideBy === p && q.m.tideCards?.length && await G.yes(q, `「漩涡」：获得${p.n}放在你这里的 ${q.m.tideCards.length} 张“潮”？${p.n}会摸一张牌`, () => true)) { const x = q.m.tideCards; q.m.tideCards = null; x.forEach(c => G.give(q, c)); q.t.ferry = p; await G.skill(p, '漩涡', q.n + '获得“潮”', [q]); await G.got(q, x.length); await G.did(q, `共用${p.n}的攻击范围`, 'help'); await G.draw(p, 1); } }}
]);

add('wutie', '吴铁', '收旧货的', '辅', '047', 3, '破铜烂铁，到我手里都是宝。', [
  {id: 'scrap', n: '磁力', tag: '触发', d: '游戏开始时，其他角色各将牌堆顶的一张牌扣置于角色牌上，称为“塔”。有“塔”的角色受到伤害后，可弃置两张手牌，令伤害来源失去1点体力。你使用【突袭】指定有“塔”的角色为目标后，可获得其“塔”并回复1点体力。',
    start(G, p) { for (const t of G.ps) if (t !== p) t.m.scrap = G.top(); }, pref: (G, p, t) => t.m.scrap ? 3 : 0,
    async onAim(G, p, t) { const c = t.m.scrap; if (!c) return; t.m.scrap = null; G.give(p, c); await G.skill(p, '磁力', '获得' + t.n + '的“塔”', [t]); await G.got(p, 1); await G.heal(p, 1); },
    async seeDamage(G, p, t, src) { if (!t.m.scrap || !src?.alive || src === t || t.hand.length < 2) return; const cs = await G.chooseCards(t, {title: `“塔”：弃置两张手牌，令${src.n}失去 1 点体力？`, list: t.hand, min: 2, max: 2, opt: true, ai: () => G.att(t, src) >= .8 && (t.hand.length >= 5 || src.hp <= 1) ? G.cheap(t, t.hand).slice(0, 2) : []}); if (cs.length < 2) return; await G.discard(t, cs); await G.loseHp(src, 1, t); }}
], {max: 6});

add('shigong', '石拱', '抬锚汉子', '辅', '048', 4, '站我后头，浪打不着你。', [
  {id: 'brace', n: '守护', tag: '触发', d: '结束阶段开始时，你可以弃置两张手牌，令你和一名其他角色各获得1点护盾值。',
    async end(G, p) {
      const l = any(G, p); if (p.hand.length < 2 || !l.length || !p.alive || G.over) return; const pal = () => G.pals(p).find(t => l.includes(t) && t.shield < 5);
      const got = await G.chooseGive(p, {title: '「守护」：弃置两张手牌，令你和一名其他角色各获得 1 点护盾？', list: p.hand, to: l, n: 2, opt: true, say: '弃#，选中@。', ai: () => { const c = G.cheap(p, p.hand).slice(0, 2), t = pal(); return t && p.hand.length >= 3 && c.every(x => G.val(p, x) < 4) ? [c, t] : null; }}); if (!got) return;
      const [cs, t] = got; await G.skill(p, '守护', '', [t]); await G.discard(p, cs); G.help(p, t, .8); await G.addShield(p, 1); if (!await G.spared(t, p, '守护')) await G.addShield(t, 1); if (G.has(p, 'heave')) await charge(G, p, 'force', 4);
    }},
  {id: 'heave', tank: ['force', 4], n: '狂兽', tag: '蓄力技', d: '蓄力技（0/4），当你造成伤害、受到伤害或发动〖守护〗后，你获得1点蓄力点。出牌阶段限一次，你可以消耗4点蓄力点，将护盾值增加至3点，本阶段你使用【突袭】无距离限制且可多使用一张【突袭】，并于此阶段结束时将角色牌翻面。',
    async onDeal(G, p) { await charge(G, p, 'force', 4); }, async onDamaged(G, p) { await charge(G, p, 'force', 4); }, badge: p => ['蓄力', p.v.force || 0], say: p => `蓄力 ${p.v.force || 0}/4：满 4 点可以发动「狂兽」，护盾增加到 3 点，【突袭】无距离限制且能多用一张`,
    act: {why: (G, p) => p.t.heave ? USED : `要攒满 4 点蓄力，现在有 ${p.v.force || 0} 点`, can: (G, p) => p.v.force >= 4 && !p.t.heave, async run(G, p) { p.t.heave = 1; p.v.force = 0; await G.skill(p, '狂兽'); await G.addShield(p, 3, Math.max(3, p.shield)); p.t.far = 1; p.t.moreHit = (p.t.moreHit || 0) + 1; await G.did(p, '突袭次数 +1，不限距离', 'help'); },
      /* 代价是跳过下个回合：手里有打得中的突袭，或者快撑不住了才用 */
      ai: (G, p) => (p.hp + p.shield <= 2 || shots(G, p, any(G, p)).length) && {score: 57}},
    async playEnd(G, p) { if (p.t.heave) await G.turnOver(p); }}
]);

add('leidatong', '雷大筒', '满城烟火', '战', '049', 5, '捂耳朵。', [
  {id: 'fuse', once: 'fuse', keep: ['prevent', 'afterUse', 'turnStart'], renew(G, p) { if (p.v.fuse === 1) p.v.refuse = 1; else p.v.fuse = 0; }, n: '霸王', tag: '限定技', d: '限定技，回合结束时，你可以弃置所有手牌和装备牌。若如此做，直到你的下个回合开始，你防止会令你进入濒死状态的伤害，且其他角色于其回合内使用的牌结算结束后，若此牌在弃牌堆中，其将之扣置于其角色牌上，称为“霸王”。你的下个回合开始时，你对攻击范围内的所有其他角色各造成2点伤害。你计算与其他角色的距离-X（X为其“霸王”标记数）。',
    async turnEnd(G, p, q) { const n = G.cards(p).length; if (q !== p || p.v.fuse || !await G.yes(p, `发动「霸王」，弃置全部 ${n} 张牌？（每局一次）`, () => { let s = 0; for (const t of G.others(p)) { const a = G.att(p, t); s += Math.sign(a) * (Math.abs(a) >= .8 ? 1 : .3); } return s >= 1 && n <= 4 && G.round >= 2 || p.hp <= 1; })) return;
      p.v.fuse = 1; await G.skill(p, '霸王', '弃置所有牌', [], 'once'); await G.discard(p, G.cards(p)); },
    async prevent(G, p, n) { if (p.v.fuse === 1 && p.hp + p.shield - n <= 0) { G.log(`${G.nm(p)}的「霸王」防止了伤害`); await G.note(p, '霸王', '防止伤害'); return true; } },
    async afterUse(G, p, q, c) { if (p.v.fuse === 1 && q !== p && q.alive && G.cur === q && !q.t.extra && G.disc.includes(c)) { G.disc.splice(G.disc.indexOf(c), 1); (q.m.king = q.m.king || []).push(c); await G.did(q, '扣 1 张“霸王”', 'gold', true); } }, near: (G, p, t) => t.m.king?.length || 0,
    async turnStart(G, p) { if (p.v.fuse !== 1) return; p.v.fuse = p.v.refuse ? 0 : 2; p.v.refuse = 0; const l = G.others(p).filter(t => G.inR(p, t)); await G.skill(p, '霸王', '波及' + (l.map(t => t.n).join('、') || '无人'), l); for (const t of await G.hitBy(l, p, '霸王')) await G.damage(t, 2, p, {wide: true}); },
    live: (G, p) => p.v.fuse === 1}
]);

add('lugeng', '陆更', '守夜更夫', '战', '005', 4, '灯灭一盏，就再点一盏。', [
  {id: 'duo', n: '一念', tag: '锁定技', d: '锁定技，游戏开始时，你获得2枚“光”和1枚“暗”。你每造成1点伤害，将1枚“光”转化为“暗”；你每于弃牌阶段外弃置一张牌，将1枚“暗”转化为“光”。',
    start(G, p) { p.v.light = 2; p.v.dark = 1; }, async onDeal(G, p, t, n) { const k = Math.min(n, p.v.light); p.v.light -= k; p.v.dark += k; if (k) { await G.note(p, '一念', `${k} 枚“光”转化为“暗”`); await G.did(p, `${k} 枚“光”变“暗”`); } }, async onDiscard(G, p, n) { const k = Math.min(n, p.v.dark); p.v.dark -= k; p.v.light += k; if (k) { await G.note(p, '一念', `${k} 枚“暗”转化为“光”`); await G.did(p, `${k} 枚“暗”变“光”`); } }, badge: p => [`光${p.v.light ?? 0}`, `暗${p.v.dark ?? 0}`], say: p => `${p.v.light ?? 0} 枚“光”、${p.v.dark ?? 0} 枚“暗”：出牌阶段开始时，“光”多得到「辉耀」，否则得到「暗影」`},
  {id: 'form', n: '神魔', tag: '锁定技', d: '锁定技，出牌阶段开始时，若你的“光”数大于“暗”数，你获得〖辉耀〗，否则你获得〖暗影〗，均持续至此阶段结束。',
    async playStart(G, p) { if (p.v.light > p.v.dark) { p.t.glow = p.v.light - 1; p.t.far = 1; await G.skill(p, '神魔', '获得〖辉耀〗'); await G.did(p, '得〖辉耀〗', 'help'); } else { p.t.shade = p.v.dark; await G.skill(p, '神魔', '获得〖暗影〗'); await G.did(p, '得〖暗影〗', 'help'); } }},
  {id: 'glow', n: '辉耀', tag: '衍生技', d: '锁定技，你使用【突袭】无距离限制且可以多使用X张【突袭】（X为你获得此技能时的“光”数−1）。', moreHit: (G, p) => p.t.glow || 0},
  {id: 'shade', n: '暗影', tag: '衍生技', d: '出牌阶段限一次，你可以弃置一至X张【突袭】，摸等量的牌并回复1点体力（X为你获得此技能时的“暗”数）。',
    act: {why: (G, p) => p.t.shaded ? USED : p.t.shade > 0 ? '没有【突袭】可以弃' : '没有“暗”', can: (G, p) => p.t.shade > 0 && !p.t.shaded && p.hand.some(c => c.k === 'hit'), cards: {min: 1, max: (G, p) => p.t.shade, f: (G, p, c) => c.k === 'hit'},
      async run(G, p, cs) { p.t.shaded = 1; await G.skill(p, '暗影'); await G.discard(p, cs); await G.draw(p, cs.length); await G.heal(p, 1); },
      ai(G, p) { const l = p.hand.filter(c => c.k === 'hit'), use = G.foes(p, near(G, p)).length ? 1 : 0; if (p.hp < p.max) return {score: l.length > use ? 57 : 20, cards: l.slice(0, Math.max(1, Math.min(p.t.shade, l.length - use)))}; return l.length > use && {score: 13, cards: l.slice(0, Math.min(p.t.shade, l.length - use))}; }}}
]);

add('shenxian', '沈线', '牵丝傀儡师', '法', '010', 3, '受伤的是它，疼的是我。', [
  {id: 'bare', n: '雌雄', tag: '锁定技', d: '锁定技，若你的武器栏未被废除且为空，你视为装备【双股刃】。你与其他角色视为异性。',
    range: (G, p) => p.eq.w || p.ban.w ? 0 : 1, noEquip: (G, p, c) => KINDS[c.k].slot === 'w', allSex: () => true, async onAim(G, p, t) { if (p.eq.w || p.ban.w) return; await G.note(p, '雌雄', '视为装备【双股刃】', [t]); await G.twinAsk(p, t); }},
  {id: 'twin', n: '比翼', tag: '触发', d: '出牌阶段限一次，当你使用【突袭】或普通锦囊牌（【借桨】除外）指定唯一目标后，你可以弃置一张与此牌颜色不同的手牌，为此牌额外指定一个目标。',
    async extra(G, p, k, c, ts) { if (p.t.twin || G.cur !== p || k === 'borrow') return; const good = /dig|lantern|market|salve/.test(k), l = p.hand.filter(x => red(x) !== red(c)), o = (k === 'dig' || k === 'market' ? any(G, p) : G.spec(p, c, k).list).filter(t => t !== ts[0]); if (!l.length || !o.length) return;
      const got = await G.chooseGive(p, {title: `「比翼」：弃置一张${red(c) ? '黑' : '红'}色手牌，为【${KINDS[k].n}】额外指定一个目标？`, list: l, to: o, opt: true, say: '弃置#，额外指定@。', ai: () => { const x = G.cheap(p, l)[0], t = good ? o.filter(t => G.att(p, t) <= -.8)[0] : G.foes(p, o)[0]; return t && G.val(p, x) < 5.3 ? [x, t] : null; }}); if (!got) return;
      const [d, t] = got; p.t.twin = 1; await G.skill(p, '比翼', '额外指定' + t.n, [t]); await G.discard(p, [d]); return [t]; }},
  {id: 'double', n: '护主', tag: '触发', d: '当你于回合外受到伤害时，你可以选择一项，防止此伤害：\n①弃置一张装备牌并废除对应的装备栏；\n②失去〖雌雄〗或〖比翼〗。',
    async prevent(G, p, n) { if (G.cur === p) return; const e = G.cards(p).filter(c => KINDS[c.k].type === 'e' && !p.ban[KINDS[c.k].slot]), die = p.hp + p.shield - n <= 0, o = []; if (e.length) o.push(['e', '弃置一张装备牌并废除其栏位']); for (const s of p.sk) if (s.id === 'twin' || s.id === 'bare') o.push([s.id, `失去〖${s.n}〗`]); if (!o.length) return;
      const k = await G.choose(p, `「护主」：选择一项，防止这 ${n} 点伤害？`, o, () => !die && n < 2 && p.hp > 2 ? null : e.length ? 'e' : G.has(p, 'twin') ? 'twin' : 'bare', true); if (!k) return;
      if (k === 'e') { const [c] = await G.chooseCards(p, {title: '「护主」：弃置哪张装备牌？', list: e, min: 1, ai: () => [G.cheap(p, e)[0]]}); const s = KINDS[c.k].slot; await G.skill(p, '护主', `废除${CD.SLOTS[s]}栏`); await G.discard(p, [c]); if (p.eq[s]) await G.discard(p, [p.eq[s]]); p.ban[s] = 1; await G.did(p, `${CD.SLOTS[s]}栏废除`, 'harm'); } else { const s = p.sk.find(s => s.id === k); p.sk = p.sk.filter(x => x !== s); await G.skill(p, '护主', `失去〖${s.n}〗`); await G.did(p, `失去〖${s.n}〗`, 'harm'); } return true; }}
]);

// 「盾甲」两项各自能打到的人：第一项由 t 出手，第二项由 p 出手
const gateAims = (G, p, t) => [G.others(p).filter(x => x !== t && !G.lone(x, t) && G.inR(p, x)), G.others(t).filter(x => x !== p && !G.lone(x, p) && G.can(p, x) && G.inR(t, x))];
add('yanguan', '严关', '不闭之门', '辅', '027', 4, '过这道门，先过我。', [
  {id: 'gate', n: '盾甲', tag: '主动', d: '出牌阶段限一次，你可以弃置一张牌，然后令一名其他角色选择一项：\n①视为对你攻击范围内的一名其他角色使用一张【突袭】（无距离限制）；\n②令你视为对其攻击范围内的一名其他角色使用一张【突袭】（无距离限制）。\n以此法使用的【突袭】由你指定目标，且不计入使用次数。',
    act: {why: (G, p) => p.t.gate ? USED : G.cards(p).length ? NOBODY : '没有牌可以弃', can: (G, p) => !p.t.gate && G.cards(p).length > 0, targets: {min: 1, max: 1, f: (G, p, t) => t !== p && G.can(p, t) && gateAims(G, p, t).some(l => l.length)},
      async run(G, p, cs, ts) { const t = ts[0], [c] = await G.chooseCards(p, {title: `「盾甲」：弃置一张牌，然后由${t.n}选择`, list: G.cards(p), min: 1, max: 1, opt: true, ai: () => G.cheap(p, p.hand.length ? p.hand : G.cards(p)).slice(0, 1)}); if (!c) return; // 弃牌前还能反悔，不算用过
        p.t.gate = 1; await G.skill(p, '盾甲', '由' + t.n + '选择', ts); await G.discard(p, [c]); if (!p.alive || !t.alive || G.over || await G.spared(t, p, '盾甲')) return; const [a, b] = gateAims(G, p, t), o = []; if (a.length) o.push([1, `你对${p.n}攻击范围内的一人使用【突袭】，由${p.n}指定目标`]); if (b.length) o.push([2, `${p.n}对你攻击范围内的一人使用【突袭】，由${p.n}指定目标`]); if (!o.length) return;
        // 目标归严关定：和严关不对付的，选最不伤自己人的一项；否则选能打到自己敌人的一项
        const k = await G.choose(t, `${p.n}的「盾甲」：选择一项`, o, () => { const v = l => l.map(x => G.att(t, x)); return !a.length ? 2 : !b.length ? 1 : G.att(t, p) >= .8 ? (Math.min(...v(a)) >= Math.min(...v(b)) ? 1 : 2) : Math.max(...v(a)) >= Math.max(...v(b)) ? 1 : 2; }), src = k === 1 ? t : p;
        const x = await G.chooseTarget(p, k === 1 ? `「盾甲」：令${t.n}对谁使用【突袭】？` : '「盾甲」：对谁使用【突袭】？', k === 1 ? a : b, l => G.foes(p, l.filter(x => G.soft(src, x)))[0] || G.foes(p, l)[0] || l.slice().sort((a, b) => G.att(p, b) - G.att(p, a))[0]); G.log(`${G.nm(src)}视为对${G.nm(x)}使用【突袭】`); await G.ev('skill', {p: src, n: '盾甲', ts: [x]}); await G.attack(src, [x], {tag: p, far: true}); },
      // 先找两项都能打到敌人的；同伴会挑能打到敌人的那项，有一项就行
      ai(G, p) { const x = G.cheap(p, p.hand)[0]; if (!x || G.val(p, x) >= 7) return; const f = G.foes(p, G.others(p).filter(t => G.soft(p, t))), l = any(G, p).map(t => [t, gateAims(G, p, t).filter(l => l.length)]).filter(([t, ls]) => ls.length && (G.att(p, t) <= -.8 ? ls.some(l => l.some(x => f.includes(x))) : ls.every(l => l.some(x => f.includes(x))))).sort((a, b) => G.att(p, a[0]) - G.att(p, b[0])); return l.length && {score: 53, targets: [l[0][0]]}; }}, badge: p => ['蓄力', p.v.guard || 0], say: p => `蓄力 ${p.v.guard || 0}/2：受到伤害时可以用「天地」消耗，减少这次伤害`},
  {id: 'wall', tank: ['guard', 2], n: '天地', tag: '蓄力技', d: '蓄力技（0/2），当以〖盾甲〗使用的【突袭】造成伤害后，你获得1点蓄力值。当你受到伤害时，你可以消耗X点蓄力值，令此伤害-X。若此伤害因此减至0，此伤害结算结束时，你可以再消耗1点蓄力值，视为对一名与你距离1以内的其他角色使用一张【突袭】。',
    async soften(G, p, n) { const m = Math.min(n, p.v.guard || 0); if (!m) return 0; const x = await G.choose(p, `「天地」：你将受到 ${n} 点伤害，消耗几点蓄力值？`, Array.from({length: m}, (_, i) => [i + 1, `消耗 ${i + 1} 点，伤害 -${i + 1}`]), () => m, true); if (!x) return 0; p.v.guard -= x; await G.skill(p, '天地', `伤害 -${x}`); await G.did(p, `伤害 −${x}`, 'help'); return x; },
    async softened(G, p) { if (!p.v.guard) return; const l = G.others(p).filter(t => G.dist(p, t) <= 1 && !G.lone(t, p)); const t = await G.chooseTarget(p, '「天地」：再消耗 1 点蓄力值，视为对距离 1 以内的一人使用【突袭】？', l, l => prey(G, p, l)[0], true); if (t) { p.v.guard--; await G.skill(p, '天地', '反击', [t]); await G.attack(p, [t]); } }}
]);

add('luoqi', '骆七', '夜市庄家', '法', '029', 3, '下注前，先看看谁在坐庄。', [
  {id: 'table', n: '纱缚', tag: '触发', d: '每轮限一次，其他角色的出牌阶段开始时，你可以与其拼点。若你赢，其获得你的拼点牌，然后你选择一名除其以外的角色，本阶段其使用牌或发动技能时只能选择其自身或该角色为目标；若你没赢，本阶段其使用【突袭】或指定唯一目标的普通锦囊牌时，可以额外指定你为目标。',
    async seePlay(G, p, q) { const up = p.v.bet === 'lost'; if (q === p || (p.r.table || 0) >= (up ? 2 : 1) || !p.hand.length || !q.hand.length) return;
      const top = Math.max(...p.hand.filter(c => G.val(p, c) < 7).map(c => c.h), 0); if (!await G.yes(p, `对${q.n}发动「纱缚」，与其拼点？`, () => G.att(p, q) >= .8 && top + (up ? 3 : 0) >= 7 && (p.hand.length > 1 || !p.v.bet))) return;
      p.r.table = (p.r.table || 0) + 1; await G.skill(p, '纱缚', '与' + q.n + '拼点', [q]); if (await G.spared(q, p, '纱缚') || !p.hand.length || !q.hand.length) return; const r = await G.contest(p, q), a = G.lastA;
      if (r > 0) { const i = G.disc.indexOf(a); if (i >= 0) { G.disc.splice(i, 1); G.give(q, a); G.log(`${G.nm(q)}获得${G.cn(a)}`); await G.got(q, 1); } const l = G.others(q); const x = await G.chooseTarget(p, `「纱缚」：${q.n}本阶段只能以自己和谁为目标？`, l, l => G.foes(p, l.filter(z => z !== p))[0] || l.filter(z => z !== p).sort((a, b) => G.att(p, b) - G.att(p, a))[0] || l[0]); if (!x) return; q.t.only = [q, x]; G.log(`${G.nm(q)}本阶段只能以自己和${G.nm(x)}为目标`); await G.did(q, `只能以自己和${x.n}为目标`, 'harm'); } else { q.t.openTo = p; await G.did(q, `可额外指定${p.n}为目标`, 'help'); }
      for (const z of [p, q]) if (z.alive) await G.each(z, 'contested'); }},
  {id: 'stake', quest: 'bet', n: '心无', tag: '使命技', d: '使命技，每轮限一次，当你拼点结束后，你可以摸X张牌，然后失去1点体力（X为你当前的体力值）。\n成功：准备阶段，若你的体力值为1，你回复1点体力，此后你跳过判定阶段和弃牌阶段。\n失败：当你进入濒死状态时，你回复1点体力，此后〖纱缚〗改为每轮限两次，且你拼点的点数+3（至多为K）。',
    async contested(G, p) { if (p.v.bet || p.r.stake || p.hp < 1) return; if (!await G.yes(p, `「心无」：摸 ${p.hp} 张牌，然后失去 1 点体力？`, () => p.hp >= 2)) return; p.r.stake = 1; await G.skill(p, '心无'); await G.draw(p, p.hp); await G.loseHp(p, 1); },
    async prep(G, p) { if (!p.v.bet && p.hp === 1) { p.v.bet = 'won'; await G.skill(p, '心无', '使命成功', [], 'won'); await G.heal(p, 1); } },
    async onDying(G, p) { if (!p.v.bet) { p.v.bet = 'lost'; p.hp++; await G.skill(p, '心无', '使命失败，回复 1 点体力', [], 'lost'); await G.did(p, '+1', 'help'); await G.did(p, '拼点 +3', 'help'); } }, contestUp: (G, p) => p.v.bet === 'lost' ? 3 : 0,
    noDiscard: (G, p) => p.v.bet === 'won', noJudge: (G, p) => p.v.bet === 'won'}
]);

add('songxiao', '宋箫', '潮上箫声', '法', '030', 3, '一曲吹完，船也该到岸了。', [
  {id: 'note', n: '惊鸿', tag: '触发', d: '当你使用或打出的牌结算结束后，进入弃牌堆前，你可以将之置于角色牌上，称为“音”（至多四张）。',
    async keepCard(G, p, c) { p.v.yin = p.v.yin || []; if (p.v.yin.length >= 4 || !await G.yes(p, `「惊鸿」：将${G.cn(c)}作为“音”？（已有 ${p.v.yin.length} 张：${p.v.yin.map(x => SUITS[x.s]).join('') || '无'}）`, () => true)) return; p.v.yin.push(c); G.log(`${G.nm(p)}将${G.cn(c)}作为“音”`); await G.note(p, '惊鸿', '收为“音”', [], c); await G.did(p, '收 1 张“音”', 'help'); return true; }, badge: p => p.v.yin?.length ? ['音', p.v.yin.map(c => SUITS[c.s]).join('')] : null, say: p => `${p.v.yin.length} 张“音”（${p.v.yin.map(c => SUITS[c.s]).join('')}）：「长恨」可以移去花色不同的几张来发动`, stash: p => ['音', p.v.yin, true]},
  {id: 'elegy', n: '长恨', tag: '主动', d: '出牌阶段限一次，你可以移去一至三张花色各不相同的“音”，选择一项（X为你移去的“音”数）：\n①视为对至多X名其他角色使用一张【鼓噪】；\n②视为对至多X名角色使用一张【放灯】。此牌结算结束后，若有其他角色因此回复过体力，你将角色牌翻面。\n若你以此法移去了三张“音”，你摸一张牌。',
    act: {why: (G, p) => p.t.elegy ? USED : '还没有“音”', can: (G, p) => !p.t.elegy && p.v.yin?.length > 0,
      async run(G, p) { const me = G.att, hurt = () => G.alive().filter(t => t.hp < t.max && !G.barred(t, p, 'lantern') && (t === p || G.can(p, t))), uniq = [...new Map(p.v.yin.map(c => [c.s, c])).values()], cs = [];
        cs.push(...await G.chooseCards(p, {title: '「长恨」：移去一至三张花色各不相同的“音”', list: p.v.yin, kin: p.v.yin.map(c => c.s), min: 1, max: 3, ai: () => uniq.slice(0, 3)}));
        p.t.elegy = 1; for (const c of cs) { p.v.yin.splice(p.v.yin.indexOf(c), 1); G.disc.push(c); } await G.did(p, `移去 ${cs.length} 张“音”`, 'gold'); const X = cs.length, foes = any(G, p).filter(t => !G.barred(t, p, 'din')), o = []; if (foes.length) o.push([1, `对至多 ${X} 名其他角色使用【鼓噪】`]); if (hurt().length) o.push([2, `对至多 ${X} 名角色使用【放灯】`]); if (!o.length) return;
        const k = await G.choose(p, '「长恨」：选择一项', o, () => p.hp <= 1 && hurt().includes(p) || !G.foes(p, foes).length ? (hurt().length ? 2 : 1) : 1), l = k === 1 ? foes : hurt();
        const ts = await G.chooseTargets(p, {title: `「长恨」：选择至多 ${X} 名角色`, list: l, sole: true, min: 1, max: X, ai: () => k === 1 ? (G.foes(p, l).length ? G.foes(p, l).slice(0, X) : [l[0]]) : l.includes(p) ? [p] : G.pals(p).filter(t => l.includes(t)).concat(l).slice(0, 1)}); await G.skill(p, '长恨', `视为使用【${k === 1 ? '鼓噪' : '放灯'}】`, ts); const hp = ts.map(t => t.hp); await G.tactic(p, null, k === 1 ? 'din' : 'lantern', ts);
        if (k === 2 && ts.some((t, i) => t !== p && t.hp > hp[i]) && p.alive) await G.turnOver(p); if (X === 3) await G.draw(p, 1); },
      ai(G, p) { const n = new Set(p.v.yin.map(c => c.s)).size, f = G.foes(p, any(G, p)).length; return (p.hp <= 1 && {score: 86}) || (f && n >= 3 && {score: 58}) || (f && n >= 2 && p.v.yin.length >= 4 && {score: 20}); }}}
]);

add('ruanxiang', '阮香', '胭脂巷主', '法', '031', 3, '试试这一盒，只收你一点点。', [
  {id: 'charm', n: '魅力', tag: '主动', d: '出牌阶段限一次，你可以交给一名其他角色一张手牌，令其选择一项：\n①本阶段其不能响应你对其使用的下一张【突袭】；\n②令你获得其两张牌（其手牌与装备区的牌合计至少两张方可选）。',
    pref: (G, p, t) => p.t.charm === t ? 4 : 0,
    act: {why: (G, p) => p.t.charmed ? USED : NOCARD, can: (G, p) => !p.t.charmed && p.hand.length > 0, cards: {min: 1, max: 1, f: () => true}, targets: {min: 1, max: 1, f: (G, p, t) => t !== p && G.can(p, t)},
      async run(G, p, cs, ts) { p.t.charmed = 1; const t = ts[0]; await G.skill(p, '魅力', '交给' + t.n + '一张手牌', ts); if (await G.spared(t, p, '魅力')) return; await G.steal(t, p, cs[0]); await G.got(t, 1); const k = await G.choose(t, `${p.n}的「魅力」：选择一项`, [[1, `本阶段不能响应${p.n}对你的下一张【突袭】`], ...G.cards(t).length >= 2 ? [[2, `令${p.n}获得你的两张牌`]] : []], () => G.att(t, p) <= -.8 ? 2 : t.hp > 2 || !G.inR(p, t) ? 1 : 2);
        if (k === 1) { p.t.charm = t; G.log(`${G.nm(t)}不能响应下一张【突袭】`); await G.did(t, '不能响应下一张突袭', 'harm'); G.harm(p, t, .4); return; } G.harm(p, t, .4); await G.takeSome(p, t, 2, n => `「魅力」：获得${t.n}的${n}张牌`, c => G.steal(p, t, c)); G.log(`${G.nm(p)}获得${G.nm(t)}的两张牌`); await G.ev('move', {from: t, to: p, n: 2}); },
      ai(G, p) { const h = shots(G, p).filter(c => G.usable(p, c)), c = G.cheap(p, p.hand.filter(c => !h.includes(c) || h.length > 1))[0], e = h.find(x => x !== c), t = e ? prey(G, p, near(G, p), e)[0] : p.v.heart?.length && prey(G, p, any(G, p), p.v.heart[0])[0]; return t && c && G.val(p, c) < 6 && {score: 57.5, cards: [c], targets: [t]}; }}},
  {id: 'heart', n: '失心', tag: '触发', d: '弃牌阶段开始时，若你于本回合内未造成伤害且“心”的数量小于2，你可以摸两张牌，然后将一张手牌扣置于角色牌上，称为“心”。\n出牌阶段，你可以将一张“心”当无距离限制的【突袭】使用，此【突袭】不计入使用次数。',
    async preDiscard(G, p) { p.v.heart = p.v.heart || []; if (p.t.dealt || p.v.heart.length >= 2 || !await G.yes(p, '「失心」：摸两张牌，然后扣置一张手牌作为“心”？', () => true)) return; await G.skill(p, '失心'); await G.draw(p, 2); const [c] = await G.chooseCards(p, {title: '「失心」：扣置一张手牌作为“心”', list: p.hand, min: 1}); if (c) { await G.take(p, c, true); p.v.heart.push(c); await G.did(p, '扣 1 张“心”', 'gold'); } }, badge: p => p.v.heart?.length ? ['心', p.v.heart.length] : null, say: p => `${p.v.heart.length} 张扣着的“心”：「失心」可以拿来当【突袭】用，没有距离限制`, stash: p => ['心', p.v.heart],
    act: {hit: true, why: (G, p) => '还没有“心”', can: (G, p) => p.v.heart?.length > 0, targets: {min: 1, max: (G, p) => 1 + G.sum(p, 'hitTargets'), f: (G, p, t) => t !== p && G.can(p, t)},
      async run(G, p, cs, ts) { const [c] = await G.chooseCards(p, {title: '「失心」：使用哪张“心”？', list: p.v.heart, min: 1, ai: () => [p.v.heart[0]]}); p.v.heart.splice(p.v.heart.indexOf(c), 1); await G.skill(p, '失心', '', ts); await G.use(p, c, ts, {as: 'hit', conv: true, free: true, far: true}); },
      ai(G, p) { const c = p.v.heart[0], l = prey(G, p, any(G, p), c), t = l.includes(p.t.charm) ? p.t.charm : l[0]; return t && {score: 56.7, targets: [t]}; }}}
]);

add('niudun', '牛敦', '炉火铁匠', '战', '051', 4, '烫手的活，才叫活。', [
  {id: 'burn', n: '舍生', tag: '触发', d: '出牌阶段限一次，当你使用【突袭】指定唯一目标后，你可以失去1点体力，令此【突袭】伤害+1。',
    async onAim(G, p, t, ts, plus) { if (p.t.burn || G.cur !== p || ts.length !== 1 || !await G.yes(p, `「舍生」：失去 1 点体力，令对${ts[0].n}的【突袭】伤害 +1？`, () => (p.hp > 2 || p.hp > 1 && (!p.v.just || p.v.heat)) && G.att(p, t) >= .8 && (t.hand.length <= 2 || t.hp + t.shield <= 2))) return; p.t.burn = 1; await G.skill(p, '舍生', '', ts); plus.dmg++; await G.did(t, '伤害 +1', 'harm'); await G.loseHp(p, 1); }},
  {id: 'just', once: 'just', n: '正义', tag: '限定技', d: '限定技，当你进入濒死状态时，你可以将体力回复至1点并获得3枚“热”。当你使用【突袭】时或成为【突袭】的目标后，若你有“热”，你移去1枚“热”并回复1点体力。',
    async onDying(G, p) { if (p.v.just || !await G.yes(p, '「正义」：将体力回复至 1 点并获得 3 枚“热”？（每局一次）', () => true)) return; p.v.just = 1; G.feat(p, 'just'); p.v.heat = 3; p.hp = 1; await G.skill(p, '正义', '体力回复至 1 点', [], 'once'); await G.did(p, '体力回到 1', 'help'); await G.did(p, '“热” +3', 'help'); },
    async heatUp(G, p) { if (!p.v.heat) return; p.v.heat--; await G.skill(p, '正义', '移去 1 枚“热”'); await G.did(p, '“热” −1', 'gold'); await G.heal(p, 1); }, async onHitUse(G, p) { await this.heatUp(G, p); return 0; }, async aimed(G, p) { await this.heatUp(G, p); }, badge: p => p.v.heat ? ['热', p.v.heat] : null, say: p => `${p.v.heat} 枚“热”：使用【突袭】或成为【突袭】的目标后，移去 1 枚并回复 1 点体力`}
]);

add('bixiang', '毕响', '车队鞭手', '射', '006', 4, '别吵，让我响完！', [
  {id: 'flare', tank: ['flare', 3], n: '炽热', tag: '蓄力技', d: '蓄力技（0/3），你每造成1点伤害，获得1点蓄力值。每名角色的回合开始时，你可以消耗3点蓄力值，摸三张牌。',
    async onDeal(G, p, t, n) { await charge(G, p, 'flare', 3, n); }, badge: p => ['蓄力', p.v.flare || 0], say: p => `蓄力 ${p.v.flare || 0}/3：满 3 点后，任何人的回合开始时可以发动「炽热」，摸三张牌`,
    async seeStart(G, p, q) { if ((p.v.flare || 0) < 3 || !await G.yes(p, `「炽热」：消耗 3 点蓄力值，摸三张牌？（${q === p ? '你' : q.n}的回合开始）`, () => true)) return; p.v.flare -= 3; await G.skill(p, '炽热', '消耗 3 点蓄力值'); await G.draw(p, 3); }},
  {id: 'volley', n: '飞炮', tag: '触发', d: '当其他角色于你的回合外受到伤害后，若伤害来源不为你，你可以对其使用一张无距离限制的【突袭】。',
    async seeDamage(G, p, t, src) { if (t === p || src === p || G.cur === p || !t.alive || !G.can(p, t) || G.lone(t, p)) return;
      const c = await G.respond(p, `「飞炮」：${t.n}受到伤害，对其使用一张【突袭】？`, c => G.kind(p, c) === 'hit', l => { const a = CD.armor(t), ok = l.filter(c => p.eq.w?.k === 'blade' || !(a === 'cape' && !c.nat && p.eq.w?.k !== 'fan' || a === 'wood' && !red(c))); return G.att(p, t) >= .8 && ok.length ? G.cheap(p, ok)[0] : null; });
      if (c && t.alive) { await G.skill(p, '飞炮', '', [t]); await G.use(p, c, [t], {as: 'hit', free: true, far: true}); } }}
]);

/* 「梦蝶」能移动 q 区域内的哪些牌：[牌, 能移到的人, 位置]。装备要对应的栏位空着，延时锦囊要没有同名的，手牌去谁的手里都行 */
const drifts = (G, q) => { const o = G.others(q); return [...q.hand.map(c => [c, o, 'hand']), ...Object.entries(q.eq).filter(([, c]) => c).map(([s, c]) => [c, o.filter(t => !t.eq[s] && !t.ban[s]), s]), ...q.judge.map(j => [j.c, o.filter(t => !t.judge.some(x => jk(x) === jk(j))), 'judge'])].filter(x => x[1].length); };
/* 电脑想怎么移：同伴的延时锦囊移给敌人；敌人的牌拿给自己，自己放不下的装备给同伴。返回 [牌（手牌写 'hand'）, 移给谁, 值几分] */
const drift = (G, p, q) => { const l = drifts(G, q), pal = q === p || G.att(p, q) <= -.8, r = [];
  for (const [c, to, at] of l) { if (at === 'judge') { const k = jk(q.judge.find(j => j.c === c)), t = pal && k !== 'storm' && G.foes(p, to).sort((a, b) => G.moot(a, k) - G.moot(b, k))[0]; if (t) r.push([c, t, 9]); }
    else if (!pal && G.att(p, q) >= .8) { const t = to.includes(p) ? p : to.find(t => G.att(p, t) <= -.8); if (t && at === 'hand') r.push(['hand', t, 6]); else if (t && !(c.k === 'robe' && q.hp < q.max)) r.push([c, t, 4 + CD.EQV[c.k]]); } }
  return r.sort((a, b) => b[2] - a[2])[0]; };
add('ancheng', '安澄', '醒茶掌柜', '辅', '007', 4, '喝完这杯，再说累不累。', [
  {id: 'dream', n: '梦蝶', tag: '触发', d: '每轮限一次，一名角色的回合开始时，你可以弃置一张牌，然后选择一项：\n①移动其区域内的一张牌至合法位置。\n②令其获得1点护盾。\n背水：减1点体力上限。',
    async seeStart(G, p, q) {
      const own = G.cards(p); if (p.r.dream || !own.length) return; const who = q === p ? '你' : q.n, pal = q === p || G.att(p, q) <= -.8, best = () => drift(G, p, q);
      const [d] = await G.chooseCards(p, {title: `「梦蝶」：弃置一张牌，移动${who}的一张牌，或令${who}获得 1 点护盾？（${who}的回合开始）`, list: own, min: 1, max: 1, opt: true, ai: () => { const x = G.cheap(p, p.hand)[0], b = best(); if (!x) return [];
        /* 这一轮后面还有同伴困在延时锦囊里，就留给他 */ if (!(b?.[2] >= 9) && G.alive().some(t => t.i > q.i && (t === p || G.att(p, t) <= -.8) && drift(G, p, t)?.[2] >= 9)) return []; const v = b ? b[2] : pal && q.shield < 5 && (q !== p || p.hand.length > p.hp) ? 4 : 0; return G.val(p, x) < v ? [x] : []; }}); if (!d) return;
      p.r.dream = 1; await G.note(p, '梦蝶', '弃置一张牌', [q]); await G.discard(p, [d]); if (!p.alive || !q.alive || G.over) return;
      const can = drifts(G, q).length, k = await G.choose(p, '「梦蝶」：选择一项', [...can ? [[1, `移动${who}区域内的一张牌`]] : [], [2, `令${who}获得 1 点护盾`], ...can ? [[3, '背水：减 1 点体力上限，两项都执行']] : []], () => { const b = best(); return !b ? 2 : pal && q.shield < 5 && p.max > 3 && p.hp < p.max - 1 ? 3 : 1; });
      await G.skill(p, '梦蝶', k === 1 ? `移动${who}的一张牌` : k === 2 ? `令${who}获得护盾` : '背水：减 1 点体力上限，两项都执行', [q]); if (k === 3) { await G.loseMax(p); if (!p.alive || G.over) return; } if (await G.spared(q, p, '梦蝶')) return;
      if (k !== 2) { const l = drifts(G, q), b = best(), t0 = `「梦蝶」：移动${who}的哪张牌？`, hand = q.hand.slice(); let c;
        if (l.length) { if (q === p) [c] = await G.chooseCards(p, {title: t0, list: l.map(x => x[0]), min: 1, ai: () => [b ? b[0] : G.cheap(p, l.map(x => x[0]))[0]]});
          else { const eq = l.filter(x => x[2] !== 'hand').map(x => x[0]); c = await G.ask(p, {t: 'pick', title: t0, who: q, eq, hand: hand.length, ai: () => b ? b[0] : hand.length ? 'hand' : eq[0]}); if (!c || c === 'hand') c = hand[G.R() * hand.length | 0] || eq[0]; } }
        const x = l.find(x => x[0] === c); if (x) { const [, to, at] = x, name = at === 'hand' ? '一张手牌' : G.cn(c), t = await G.chooseTarget(p, `「梦蝶」：把${at === 'hand' ? '这张手牌' : G.cn(c)}移给谁？`, to, l => b && l.includes(b[1]) ? b[1] : at === 'judge' ? G.foes(p, l)[0] || l[0] : l.includes(p) ? p : G.pals(p).find(t => l.includes(t)) || l[0]);
          if (!await G.spared(t, p, '梦蝶')) { const j = q.judge.find(j => j.c === c); if (q !== p) { if (j) G.help(p, q, .8); else G.harm(p, q, .5); } if (t !== p) { if (j) G.harm(p, t, .7); else G.help(p, t, .4); }
            await G.take(q, c, true); G.log(`${G.nm(p)}把${G.nm(q)}的${name}移到${G.nm(t)}的${j ? '判定区' : at === 'hand' ? '手牌' : '装备区'}`); if (j) t.judge.push(j); else if (at === 'hand') G.give(t, c); else t.eq[at] = c; await G.ev(j ? 'mark' : 'move', j ? {p: t} : {from: q, to: t, n: 1, by: p}); } } }
      if (k !== 1 && q.alive && !G.over) { if (q !== p) G.help(p, q, .5); await G.addShield(q, 1); }
    }},
  {id: 'awaken', once: 'woke', n: '天人', tag: '限定技', d: '限定技，出牌阶段，你可以弃置一至四张手牌并选择等量的角色，令其各复原角色牌并获得1点护盾，然后你获得这些角色判定区里的所有牌。',
    act: {why: (G, p) => p.v.woke ? '这一局已经用过' : NOCARD, can: (G, p) => !p.v.woke && p.hand.length > 0, cards: {min: 1, max: (G, p) => Math.min(4, G.alive().length), f: () => true}, targets: {min: (G, p, cs) => cs.length, max: (G, p, cs) => cs.length, f: () => true},
      async run(G, p, cs, ts) {
        ts = ts.slice(); p.v.woke = 1; await G.skill(p, '天人', `弃置 ${cs.length} 张手牌`, ts, 'once'); await G.discard(p, cs); if (!p.alive || G.over) return;
        for (const t of ts.slice()) { if (t !== p) G.help(p, t, .8); if (!t.alive || await G.spared(t, p, '天人')) { ts.splice(ts.indexOf(t), 1); continue; } t.link = false; if (t.stun) await G.turnOver(t); else await G.ev('mark', {p: t}); await G.addShield(t, 1); }
        for (const t of ts) { const l = t.judge.slice(); for (const j of l) await G.steal(p, t, j.c); const n = l.filter(j => !j.c.ghost).length; if (n) await G.ev('move', {from: t, to: p, n}); else if (l.length) await G.ev('mark', {p: t}); } },
      /* 护盾值 4 分，翻回正面、拿走延时锦囊更值；本来就要弃掉的牌不算代价。一局一次，凑够分数才用 */
      ai(G, p) { const w = t => (t.shield < 5 ? 6 : 0) + (t.stun ? 10 : 0) + (t.link ? 1 : 0) + t.judge.filter(j => jk(j) !== 'storm' && !G.moot(t, jk(j))).length * 9, l = [p, ...G.pals(p)].map(t => [t, w(t)]).sort((a, b) => b[1] - a[1]), hand = G.cheap(p, p.hand), over = p.hand.length - G.handLimit(p), cs = [], ts = []; let v = 0;
        for (let i = 0; i < Math.min(4, l.length, hand.length); i++) { const x = l[i][1] - (i < over ? 0 : G.val(p, hand[i])); if (x <= 0) break; v += x; cs.push(hand[i]); ts.push(l[i][0]); }
        return v >= (G.round >= 2 ? 4 : 8) ? {score: 5, cards: cs, targets: ts} : null; }}}
]);

/* 田格「落子」和「天元」（star 为真）共用：换着颜色用牌后三选一 */
const alternate = (G, p, c) => p.t.last && red(c) !== (p.t.last === '红') ? 30 : 0;
async function place(G, p, was, now, star, c) {
  if (G.cur !== p || !was || was === now) return; const nm = star ? '天元' : '落子', linked = () => G.order(p).filter(t => t.link && !(star && t === p)), free = () => any(G, p).filter(t => !t.link), face = star || !p.stun, o = [[1, star ? '摸一张牌' : '摸一张，弃一张']];
  if (free().length) o.push([2, star ? '横置一人' : '横置一人，其摸一张']); if (face && linked().length) o.push([3, `${linked().map(t => t.n).join('、')}各受 1 点伤害，${star ? '然后重置' : '你翻面'}`]);
  const k = await G.choose(p, `「${nm}」：换了颜色，选择一项${face || !linked().length ? '' : '（你已翻面，不能选造成伤害）'}`, o, () => {
    const net = linked().reduce((n, t) => n + (t === p ? -1.5 - (p.hp <= 1 ? 9 : 0) : G.att(p, t) >= .8 ? t.hp <= 1 ? 2 : 1 : G.att(p, t) <= -.8 ? t.hp <= 1 ? -4 : -1.2 : -.1), 0), f = G.foes(p, free()).length, more = p.hand.some(c => G.usable(p, c) && G.kind(p, c) !== 'poison' && red(c) !== (now === '红'));
    if (star) return net >= 2 || (net >= 1 && !(f && more)) ? 3 : f && more ? 2 : 1; return face && net >= 2 ? 3 : f && more && p.hand.filter(c => G.usable(p, c) && G.kind(p, c) !== 'poison').length >= Math.ceil(2 - net) && f >= Math.ceil(2 - net) ? 2 : 1; }, true); if (!k) return;
  if (k === 1) { await G.skill(p, nm, '摸一张牌'); await G.draw(p, 1); if (!star && p.alive && !G.over) await G.discard(p, await G.chooseCards(p, {title: '「落子」：弃置一张牌', list: G.cards(p), min: 1})); }
  if (k === 2) { const t = await G.chooseTarget(p, `「${nm}」：横置谁？`, free(), l => G.foes(p, l)[0] || l[0]); await G.skill(p, nm, `横置${t.n}`, [t]); if (!await G.spared(t, p, nm)) { t.link = true; G.harm(p, t, .5); await G.ev('mark', {p: t}); if (!star) await G.draw(t, 1); } }
  if (k === 3) { let l = linked(); await G.skill(p, nm, '波及' + l.map(t => t.n).join('、'), l); l = await G.hitBy(l, p, nm); for (const t of l) await G.damage(t, 1, p, {wide: true});
    if (star) for (const t of l) { if (t.alive) t.link = false; await G.ev('mark', {p: t}); } else if (p.alive) await G.turnOver(p); }
  if (star || p.v.fate || !p.alive || G.over) return; p.v.stones = (p.v.stones || 0) + 1; G.feat(p, 'stones'); await G.did(p, '“子” +1', 'help'); if (p.v.stones < 10) return;
  p.v.stones = 0; p.v.fate = 'won'; p.t.wonBy = c; p.sk = p.sk.filter(s => s.id !== 'stone'); await G.skill(p, '无悔', '使命成功，失去〖落子〗，获得〖天元〗', [], 'won'); await G.did(p, '得〖天元〗', 'help'); await G.draw(p, 3);
}
add('tiange', '田格', '画街人', '法', '008', 3, '你已经站在我的格子里了。', [
  {id: 'stone', n: '落子', tag: '触发', d: '你的回合内，当你使用一张与本回合上一张你使用的牌颜色不同的牌后，你可以选择一项：\n①摸一张牌，然后弃置一张牌。\n②横置一名其他角色的角色牌，然后令其摸一张牌。\n③若你的角色牌正面朝上，对所有角色牌横置的角色各造成1点伤害，然后将你的角色牌翻面。',
    used: (G, p, c, k, was, now) => place(G, p, was, now, false, c), orderBonus: alternate, badge: p => p.v.fate ? null : ['落子', p.v.stones || 0], say: p => `${p.v.stones || 0}/10 枚“落子”：每发动一次「落子」得 1 枚，满 10 枚「无悔」成功`},
  {id: 'resolve', quest: 'fate', n: '无悔', tag: '使命技', d: '使命技，你每发动一次〖落子〗，获得1枚“落子”。\n成功：当你的“落子”数达到10时，你移去所有“落子”，摸三张牌，失去〖落子〗并获得〖天元〗。\n失败：当你进入濒死状态时，你移去所有“落子”，将体力回复至1点，然后摸两张牌。',
    async onDying(G, p) { if (p.v.fate) return; p.v.fate = 'lost'; p.v.stones = 0; p.hp = 1; await G.skill(p, '无悔', '使命失败，体力回复至 1 点', [], 'lost'); await G.did(p, '体力回到 1', 'help'); await G.draw(p, 2); }},
  {id: 'tengen', n: '天元', tag: '衍生技', d: '（使命成功后获得）你的回合内，当你使用一张与本回合上一张你使用的牌颜色不同的牌后，你可以选择一项：\n①摸一张牌。\n②横置一名其他角色的角色牌。\n③对所有角色牌横置的其他角色各造成1点伤害，然后重置这些角色的角色牌。',
    used: (G, p, c, k, was, now) => p.v.fate === 'won' && p.t.wonBy !== c ? place(G, p, was, now, true) : null, orderBonus: (G, p, c) => G.has(p, 'stone') ? 0 : alternate(G, p, c)}
], {sex: 'f'});

const GUESS = [['b', '基本牌'], ['t', '锦囊牌'], ['e', '装备牌']], dry = t => !(t.stun && t.sk.some(s => s.lone)) && !t.judge.some(j => /fog|famine/.test(jk(j)));
add('lupiao', '芦漂', '打水漂的姑娘', '法', '032', 3, '一、二、三……你数到几了？', [
  {id: 'drift', n: '凝泪', tag: '触发', d: '当一名角色的【困雾】判定结果为♥或【断炊】判定结果为♣时，你可以将该延时锦囊牌移至另一名角色的判定区里，然后摸一张牌。',
    async seePass(G, p, q, c, k) { const l = G.alive().filter(t => t !== q && !t.judge.some(j => jk(j) === k)); if (!l.length) return;
      const t = await G.chooseTarget(p, `「凝泪」：把${q === p ? '你' : q.n}的【${KINDS[k].n}】移到谁的判定区？你摸一张牌。`, l, l => { const f = G.foes(p, l); return f.find(t => !G.moot(t, k)) || f[0]; }, true); if (!t || await G.spared(t, p, '凝泪')) return; t.judge.push({c, k}); await G.skill(p, '凝泪', `把【${KINDS[k].n}】移到${t.n}的判定区`, [t]); G.harm(p, t, .7); await G.did(t, '放进判定区', 'harm'); await G.ev('mark', {p: t}); await G.draw(p, 1); return true; }},
  {id: 'riddle', n: '泪如', tag: '主动', d: '出牌阶段限一次，你可以从牌堆底摸一张牌，然后将一张手牌背面向上置于桌面上，令一名判定区里没有【困雾】和【断炊】的其他角色猜测此牌的颜色和类别，然后展示此牌。若其猜对：\n①零项：你将此牌当【困雾】对其使用。\n②一项：你将此牌当无距离限制的【断炊】对其使用。\n③两项：其获得此牌。',
    act: {why: (G, p) => p.t.riddle ? USED : '其他人的判定区里都有【困雾】或【断炊】', can: (G, p) => !p.t.riddle && any(G, p).some(dry),
      async run(G, p) { p.t.riddle = 1; await G.skill(p, '泪如', '从牌堆底摸一张牌'); await G.draw(p, 1, false, true); if (!p.alive || G.over || !p.hand.length) return;
        const rare = c => G.val(p, c) + (KINDS[c.k].type === 'b' ? 1.5 : 0) - (c.k === 'poison' ? 9 : 0), l = any(G, p).filter(dry), got = await G.chooseGive(p, {title: '「泪如」：扣下一张手牌，让谁来猜？', list: p.hand, to: l, say: '扣下#，让@猜。', ai: () => [p.hand.slice().sort((a, b) => rare(a) - rare(b))[0], (f => f.find(t => !G.moot(t)) || f[0])(G.foes(p, l)) || l[0]]}); if (!got) return;
        const [c, t] = got; await G.skill(p, '泪如', `扣下一张手牌，让${t.n}猜`, [t]); if (await G.spared(t, p, '泪如')) return; await G.take(p, c, true); await G.did(p, '扣下 1 张', 'gold');
        const g = await G.choose(t, `${p.n}的「泪如」：猜扣下的牌是什么颜色、什么类别`, ['红', '黑'].flatMap((x, i) => GUESS.map(([k, n]) => [i + k, `${x}色${n}`])), () => { return (G.R() < .5 ? 0 : 1) + 'b'; });
        const n = (g[0] === (red(c) ? '0' : '1')) + (g[1] === GUESS.find(([k]) => k === (KINDS[c.k].type === 'd' ? 't' : KINDS[c.k].type))[0]); G.log(`${G.nm(t)}猜${g[0] === '0' ? '红' : '黑'}色${GUESS.find(([k]) => k === g[1])[1]}，扣下的是${G.cn(c)}，猜对${['零', '一', '两'][n]}项`); await G.ev('show', {p, c});
        if (n === 2) { G.give(t, c); G.log(`${G.nm(t)}获得${G.cn(c)}`); await G.ev('move', {from: p, to: t, n: 1, gift: true}); } else await G.use(p, c, [t], {as: n ? 'famine' : 'fog', conv: true, far: true}); },
      ai: (G, p) => G.foes(p, any(G, p).filter(t => dry(t) && !G.moot(t))).length && {score: 72}}}
], {sex: 'f'});

add('daiduo', '戴舵', '两面舵手', '法', '034', 4, '潮变了，我也该变了。', [
  {id: 'trail', n: '追芒', tag: '触发', d: '当你使用【突袭】时，你可以移去任意名其他角色各1枚“印”，令这些角色也成为此【突袭】的目标（无距离限制）。',
    async onHitUse(G, p, ts, all) { const l = any(G, p).filter(t => t.m.seal && !ts.includes(t)); if (!l.length) return 0;
      const xs = await G.chooseTargets(p, {title: '「追芒」：移去谁的“印”，令其也成为这张【突袭】的目标？', list: l, min: 1, max: l.length, opt: true, ai: () => G.foes(p, l.filter(t => G.soft(p, t)))}); if (!xs.length) return 0; for (const t of xs) t.m.seal = 0; ts.push(...xs); all.far.push(...xs); await G.skill(p, '追芒', xs.map(t => t.n).join('、') + '也成为目标', xs); for (const t of xs) await G.did(t, '移去“印”', 'gold'); return 0; }},
  {id: 'lurk', n: '潜游', tag: '触发', d: '当你对其他角色造成伤害后，若其没有“印”，其获得1枚“印”。否则，若你与其距离为1以内，你可以移去其1枚“印”，回复1点体力。',
    async onDeal(G, p, t) { if (!t.alive || t === p) return; if (!t.m.seal) { t.m.seal = 1; G.log(`${G.nm(t)}获得 1 枚“印”`); await G.did(t, '得 1 枚“印”', 'harm'); await G.ev('mark', {p: t}); return; }
      if (p.hp >= p.max || G.dist(p, t) > 1 || !await G.yes(p, `「潜游」：移去${t.n}的“印”，回复 1 点体力？`, () => true)) return; t.m.seal = 0; await G.skill(p, '潜游', `移去${t.n}的“印”`, [t]); await G.did(t, '移去“印”', 'gold'); await G.heal(p, 1); }},
  {id: 'flashback', once: 'back', n: '回溯', tag: '限定技', d: '限定技，当你进入濒死状态时，你可以将体力回复至1点，然后移去场上所有“印”，每移去1枚“印”，你回复1点体力并摸一张牌。',
    async onDying(G, p) { if (p.v.back) return; const l = G.alive().filter(t => t.m.seal), n = l.length; if (!await G.yes(p, `「回溯」：体力回复至 1 点，再移去场上 ${n} 枚“印”，回复 ${n} 点体力并摸 ${n} 张牌？（每局一次）`, () => n > 0 || !p.hand.some(c => /soup|edge/.test(G.kind(p, c))))) return;
      p.v.back = 1; p.hp = 1; for (const t of l) t.m.seal = 0; await G.skill(p, '回溯', n ? `移去 ${n} 枚“印”` : '体力回复至 1 点', l, 'once'); await G.did(p, '体力回到 1', 'help'); for (const t of l) await G.did(t, '移去“印”', 'gold'); await G.heal(p, n); await G.draw(p, n); }}
]);

add('jitong', '纪桐', '油伞匠', '射', '037', 4, '伞撑开了，你省点力气。', [
  {id: 'grove', n: '树神', tag: '触发', d: '当你使用【突袭】对其他角色造成伤害后，你可以进行判定，若结果为♣，视为对其使用一张【突袭】（此【突袭】不能触发〖树神〗）；否则，你获得此判定牌。',
    async onHit(G, p, t, o) { if (o?.plain || t === p || !await G.yes(p, `「树神」：进行判定？♣视为再对${t.n}使用一张【突袭】，其他花色获得判定牌。`, () => true)) return; await G.skill(p, '树神'); const c = await G.flip(p, '树神'); if (G.over) return;
      if (c.s === 3) { if (t.alive && !G.lone(t, p)) { G.log(`${G.nm(p)}视为对${G.nm(t)}使用【突袭】`); await G.ev('skill', {p, n: '树神', ts: [t]}); await G.attack(p, [t], {plain: true}); } return; }
      const i = G.disc.indexOf(c); if (i < 0) return; G.disc.splice(i, 1); G.give(p, c); G.log(`${G.nm(p)}获得${G.cn(c)}`); await G.got(p, 1); }},
  {id: 'breeze', n: '风来', tag: '锁定技', d: '锁定技，其他角色使用的普通【突袭】对你无效。',
    immune: (G, p, src, nat) => src !== p && !nat}
], {sex: 'f'});

add('guying', '谷应', '传话人', '辅', '038', 3, '他说……我再替他说一遍！', [
  {id: 'waves', n: '逐浪', tag: '触发', d: '每轮开始时，你可以选择一种本局游戏未以此法选择过的花色。本轮内，当一名角色使用或打出该花色的牌后，你可以令其摸一张牌（每轮每名角色限一次）。',
    badge: p => p.r.suit >= 0 ? ['浪', SUITS[p.r.suit]] : null, say: p => `「逐浪」本轮选了${SUITS[p.r.suit]}：有人使用或打出这种花色的牌后，可以令其摸一张牌`,
    async roundStart(G, p) { const l = [0, 1, 2, 3].filter(s => p.v.free || !p.v.sung?.includes(s)); if (!l.length) return; const n = s => p.hand.filter(c => c.s === s).length;
      const s = await G.choose(p, '「逐浪」：本轮选择哪种花色？', l.map(s => [s, SUITS[s]]), () => l.slice().sort((a, b) => n(b) - n(a))[0], true); if (s == null) return; p.r.suit = s; (p.v.sung = p.v.sung || []).push(s); p.r.sung = []; await G.skill(p, '逐浪', '本轮选择' + SUITS[s]); await G.did(p, `选定${SUITS[s]}`, 'gold'); },
    async seeUsed(G, p, q, c) { if (c.s !== p.r.suit || !q.alive || p.r.sung.includes(q.i)) return; const k = await G.choose(p, `「逐浪」：${q === p ? '你' : q.n}用了${SUITS[c.s]}牌，令${q === p ? '自己' : '其'}摸一张牌？`, [[1, '摸一张牌'], ...(q === p ? [] : [[2, `本轮不再问${q.n}`]])], () => q === p || G.att(p, q) <= -.8 ? 1 : null, true); if (!k) return;
      p.r.sung.push(q.i); if (k === 2) return; await G.skill(p, '逐浪', `令${q.n}摸一张牌`, [q]); if (await G.spared(q, p, '逐浪')) return; if (q !== p) G.help(p, q, .5); await G.draw(q, 1); }},
  {id: 'song', once: 'sang', n: '天籁', tag: '限定技', d: '限定技，一名其他角色的回合开始时，你可以令其选择一项：\n①重置其已发动过的一个限定技。\n②将其蓄力值增加至上限。\n③将手牌摸至体力上限。\n然后，修改〖逐浪〗，将“本局游戏未以此法选择过的花色”改为“花色”。',
    async seeTurn(G, p, q) { if (q === p || p.v.sang) return; const n = Math.max(0, q.max - q.hand.length), used = q.sk.filter(s => s.once && q.v[s.once]), low = q.sk.filter(s => s.tank && (q.v[s.tank[0]] || 0) < s.tank[1]), gap = low.reduce((n, s) => n + s.tank[1] - (q.v[s.tank[0]] || 0), 0), w = [used.length ? 2.6 : 0, gap * .9, n], top = Math.max(...w);
      if (!await G.yes(p, `「天籁」：令${q.n}选择一项？${used.length ? '重置一个限定技；' : ''}${low.length ? '加满蓄力值；' : ''}摸 ${n} 张牌。之后「逐浪」可以重复选花色。（每局一次）`, () => G.att(p, q) <= -.8 && (top >= 3 || (top >= 1 && (p.hp <= 1 || p.v.sung?.length >= 4))))) return;
      p.v.sang = 1; p.v.free = 1; await G.skill(p, '天籁', `由${q.n}选择`, [q], 'once'); G.help(p, q, .8); const o = []; if (used.length) o.push([1, '重置一个已发动过的限定技']); if (low.length) o.push([2, '将蓄力值增加至上限']); o.push([3, `将手牌摸至体力上限（摸 ${n} 张）`]);
      const k = await G.spared(q, p, '天籁') ? 0 : await G.choose(q, `${p.n}的「天籁」：选择一项`, o, () => w.indexOf(top) + 1 || 3);
      if (k === 1) { const s = used.length > 1 ? used[await G.choose(q, '「天籁」：重置哪个限定技？', used.map((s, i) => [i, s.n]), () => 0)] : used[0]; if (s.renew) s.renew(G, q); else q.v[s.once] = 0; G.log(`${G.nm(q)}的「${s.n}」可以再次发动`); await G.did(q, `「${s.n}」可再发动`, 'help'); }
      if (k === 2) { for (const s of low) q.v[s.tank[0]] = s.tank[1]; G.log(`${G.nm(q)}的蓄力值加满`); await G.did(q, '蓄力加满', 'help'); await G.ev('mark', {p: q}); } if (k === 3) await G.draw(q, n);
      p.sk = p.sk.map(s => s.id === 'waves' ? {...s, d: s.d.replace('本局游戏未以此法选择过的花色', '花色')} : s); }}
], {sex: 'f'});

/* 翟升的三种标记：显示的字、凑成两枚时获得的技能、对【突袭】的效果 */
const FORM = {fire: ['火', '掌火', '多选一个目标'], water: ['水', '司雨', '造成伤害后回 1 点体力'], wind: ['风', '驾风', '可以弃掉目标一张牌']};
const twin = p => p.v.shape?.length === 2 && p.v.shape[0] === p.v.shape[1] ? p.v.shape[0] : null;
add('zhaisheng', '翟升', '沙丘滑翔人', '射', '035', 3, '再等等……就是现在！', [
  {id: 'shape', n: '藏形', tag: '触发', d: '游戏开始时，你获得1枚“火”。你的回合开始时，你选择并获得1枚“火”“水”或“风”（至多两枚，超出时移去最早获得的一枚）。根据此次获得的标记，本回合你使用的【突袭】获得对应效果：\n火：你可以额外指定一名目标。\n水：此【突袭】结算结束后，若此【突袭】造成过伤害，你回复1点体力。\n风：当此【突袭】指定目标后，你可以弃置其一张牌。\n若你拥有两枚相同的标记，你获得对应技能直到你的下回合开始（“火”对应〖掌火〗，“水”对应〖司雨〗，“风”对应〖驾风〗）。',
    start(G, p) { p.v.shape = ['fire']; },
    async turnStart(G, p) {
      const old = p.v.shape || [], last = old[old.length - 1];
      const k = await G.choose(p, `「藏形」：选一种标记，本回合的【突袭】获得它的效果（现有：${old.map(k => FORM[k][0]).join('、') || '无'}）`, Object.entries(FORM).map(([k, [m, gift, say]]) => [k, `${m}：${say}${k === last ? `，凑成两枚得〖${gift}〗` : ''}`]), () => {
        const reach = d => prey(G, p, any(G, p)).filter(t => G.dist(p, t) + (twin(p) === 'wind' ? 1 : 0) <= G.range(p) + d), f = reach(0), far = reach(1), same = k => k === last;
        const v = {fire: (f.length > 1 ? 1 : 0) + (same('fire') ? .9 : 0), water: (p.hp < p.max ? 1.1 : 0) + (same('water') ? .8 : 0), wind: ((same('wind') ? far : f).some(t => G.cards(t).length) ? .7 : .2) + (same('wind') ? f.length ? .4 : .9 : 0)};
        return Object.keys(v).sort((a, b) => v[b] - v[a])[0]; });
      p.v.shape = [...old, k].slice(-2); p.t.shape = k; await G.skill(p, '藏形', `获得“${FORM[k][0]}”${twin(p) ? `和〖${FORM[k][1]}〗` : ''}`); await G.did(p, `得“${FORM[k][0]}”`, 'help'); if (twin(p)) await G.did(p, `得〖${FORM[k][1]}〗`, 'help'); },
    hitTargets: (G, p) => p.t.shape === 'fire' ? 1 : 0,
    async hitDone(G, p, hurt) { if (p.t.shape === 'water' && hurt && p.hp < p.max) { await G.skill(p, '藏形', '“水”'); await G.heal(p, 1); } },
    async onAim(G, p, t) { if (p.t.shape !== 'wind' || !G.cards(t).length || !await G.yes(p, `「藏形」：弃置${t.n}的一张牌？`, () => G.att(p, t) >= .8)) return; await G.skill(p, '藏形', '“风”', [t]); await G.discard(t, [await G.pickFrom(p, t, `「藏形」：弃置${t.n}的哪张牌？`)], false, p); },
    badge: p => ['形', (p.v.shape || []).map(k => FORM[k][0]).join('')], say: p => `「藏形」的标记：${(p.v.shape || []).map(k => `“${FORM[k][0]}”`).join('')}${twin(p) ? `，两枚相同，得到「${FORM[twin(p)][1]}」` : '，两枚相同时得到对应的技能'}`},
  {id: 'ember', n: '掌火', tag: '衍生技', d: '你的回合结束时，你可以令一名本回合受到过你伤害的角色失去1点体力。',
    onDeal(G, p, t) { (p.t.burnt = p.t.burnt || []).push(t); },
    async turnEnd(G, p, q) { if (q !== p || twin(p) !== 'fire') return; const t = await G.chooseTarget(p, '「掌火」：令谁失去 1 点体力？', G.others(p).filter(t => p.t.burnt?.includes(t)), l => G.foes(p, l).sort((a, b) => a.hp - b.hp)[0], true); if (t) { await G.skill(p, '掌火', '', [t]); if (!await G.spared(t, p, '掌火')) await G.loseHp(t, 1, p); } }},
  {id: 'rainy', n: '司雨', tag: '衍生技', d: '当你使用【突袭】时，你可以摸一张牌。',
    async onHitUse(G, p) { if (twin(p) === 'water' && await G.yes(p, '「司雨」：摸一张牌？', () => true)) { await G.skill(p, '司雨'); await G.draw(p, 1); } return 0; }},
  {id: 'gale', n: '驾风', tag: '衍生技', d: '锁定技，你计算与其他角色的距离−1，其他角色计算与你的距离+1。',
    near: (G, p) => twin(p) === 'wind' ? 1 : 0, far: (G, p) => twin(p) === 'wind' ? 1 : 0}
]);

add('yindi', '殷滴', '偷油贼', '刺', '052', 3, '就一滴，你不会发现的。', [
  {id: 'kiss', n: '死吻', tag: '锁定技', d: '锁定技，你于回合外使用的【突袭】伤害+1。当你于回合内使用第一张【突袭】时，你将手牌补充至体力上限。',
    async onHitUse(G, p) { if (G.cur !== p) { await G.skill(p, '死吻', '伤害 +1'); await G.did(p, '伤害 +1', 'help'); return 1; } if (p.t.kiss) return 0; p.t.kiss = 1; const n = p.max - p.hand.length; if (n > 0) { await G.skill(p, '死吻', `摸 ${n} 张牌`); await G.draw(p, n); } return 0; }},
  {id: 'ambush', n: '幻舞', tag: '隐匿技', d: '隐匿技，当你于其他角色的回合登场后，你可以视为对该角色使用一张无距离限制的【突袭】。',
    async debut(G, p) { const q = G.cur; if (!q || q.t.extra || q === p || !q.alive || !G.can(p, q) || !await G.yes(p, `「幻舞」：视为对${q.n}使用一张【突袭】？`, () => G.att(p, q) >= .8 && lands(p, q))) return; await G.skill(p, '幻舞', '', [q]); await G.attack(p, [q], {far: true}); }}
], {sex: 'f'});

add('wuqiao', '乌橇', '盐橇手', '射', '018', 3, '追得上再说。', [
  {id: 'swift', n: '疾射', tag: '触发', d: '当你使用【突袭】指定一名角色为目标后，你可以摸一张牌，若其角色牌上没有“砂”，你将一张手牌置于其角色牌上，称为“砂”。你计算与其他角色的距离−X（X为场上“砂”的数量），有“砂”的角色计算与你的距离+1。',
    near: (G, p) => G.ps.filter(t => t.m.sand).length, far: (G, p, from) => from.m.sand ? 1 : 0, pref: (G, p, t) => t.m.sand ? 0 : 1,
    async onAim(G, p, t) { if (!await G.yes(p, `「疾射」：摸一张牌${t.m.sand ? '' : `，再放一张手牌在${t.n}的角色牌上作为“砂”`}？`, () => true)) return; await G.skill(p, '疾射', '', [t]); await G.draw(p, 1); if (t.m.sand || !p.alive || !t.alive || G.over) return;
      const [c] = await G.chooseCards(p, {title: `「疾射」：把哪张手牌放在${t.n}那里作为“砂”？`, list: p.hand, min: 1}); if (!c) return; await G.take(p, c, true); t.m.sand = c; G.log(`${G.nm(p)}把${G.cn(c)}放在${G.nm(t)}处作为“砂”`); await G.did(t, '放上“砂”', 'harm'); await G.ev('mark', {p: t}); if (c.k === 'poison') await G.bane(p, [c]); }},
  {id: 'dune', n: '黑砂', tag: '觉醒技', d: '觉醒技，你的回合开始时，若所有其他角色的角色牌上均有“砂”，你加1点体力上限，回复1点体力，然后获得〖流砂〗。',
    async turnStart(G, p) { if (p.v.dune || !G.others(p).every(t => t.m.sand)) return; p.v.dune = 1; p.max++; await G.skill(p, '黑砂', '觉醒，加 1 点体力上限，获得〖流砂〗', [], 'wake'); await G.did(p, '体力上限 +1', 'help'); await G.did(p, '得〖流砂〗', 'help'); await G.heal(p, 1); }, badge: p => p.v.dune ? ['觉醒', ''] : null, say: p => '「黑砂」已觉醒，得到「流砂」'},
  {id: 'quicksand', n: '流砂', tag: '衍生技', d: '出牌阶段，你可以获得一名其他角色角色牌上的“砂”，然后对其造成1点伤害。',
    act: {why: (G, p) => p.v.dune ? '没有人有“砂”' : '要等「黑砂」觉醒', can: (G, p) => !!p.v.dune && any(G, p).some(t => t.m.sand), targets: {min: 1, max: 1, f: (G, p, t) => t !== p && !!t.m.sand && G.can(p, t)},
      async run(G, p, cs, ts) { const t = ts[0], c = t.m.sand; await G.skill(p, '流砂', '', ts); if (await G.spared(t, p, '流砂')) return; t.m.sand = null; G.give(p, c); G.log(`${G.nm(p)}获得${G.cn(c)}`); await G.got(p, 1); await G.damage(t, 1, p); },
      ai(G, p) { const t = G.foes(p, any(G, p).filter(t => t.m.sand)).sort((a, b) => a.hp + a.shield - b.hp - b.shield)[0]; return t && {score: 58, targets: [t]}; }}}
], {sex: 'f'});

add('ronghui', '荣晖', '逃学少爷', '战', '019', 4, '看清楚了吗？那我再来一遍。', [
  {id: 'dust', n: '归尘', tag: '锁定技', d: '锁定技，当你受到伤害时，你防止此伤害，将伤害来源的一张牌置于你的角色牌上，称为“星削”（若没有伤害来源或其没有牌，则改为将牌堆顶的一张牌置于你的角色牌上）。当你造成伤害后，你可以将一张“星削”移出游戏。当你杀死一名角色后，你获得所有“星削”。你的回合结束时或当你的角色牌翻面后，你将所有“星削”置入弃牌堆，然后失去等量的体力。',
    async prevent(G, p, n, src) { const s = p.v.stars = p.v.stars || [], t = src?.alive && G.cards(src).length ? src : null; if (t) await G.skill(p, '归尘', '防止伤害', [t]);
      if (!t || await G.spared(t, p, '归尘')) { if (!G.need(1)) return true; const c = G.top(); s.push(c); await G.skill(p, '归尘', `防止伤害，牌堆顶的${G.cn(c)}成为“星削”`); await G.did(p, '得 1 张“星削”', 'gold'); return true; } /* 对方取消了也用牌堆顶，“星削”一张不少 */
      const c = t === p ? (await G.chooseCards(p, {title: '「归尘」：把自己的哪张牌作为“星削”？', list: G.cards(p), min: 1}))[0] : await G.pickFrom(p, t, `「归尘」：把${t.n}的哪张牌作为“星削”？`); if (!c) return true; if (t !== p) G.harm(p, t, .3);
      const hid = t.hand.includes(c); await G.take(t, c, true); s.push(c); G.log(`${G.nm(t)}的${G.cn(c)}成为“星削”（共 ${s.length} 张）`); await G.ev('move', {from: t, to: p, n: 1}); await G.did(p, '得 1 张“星削”', 'gold'); if (hid && c.k === 'poison') await G.bane(t, [c]); return true; },
    async onDeal(G, p) { const l = p.v.stars || []; if (!l.length) return; const [c] = await G.chooseCards(p, {title: '「归尘」：将一张“星削”移出游戏？', list: l, min: 1, max: 1, opt: true, ai: () => G.cheap(p, l).slice(0, 1)}); if (!c) return; l.splice(l.indexOf(c), 1); G.away(c); await G.skill(p, '归尘', `将${G.cn(c)}移出游戏`); await G.did(p, '1 张“星削”移出游戏', 'gold'); },
    async seeDie(G, p, t, src) { const s = p.v.stars; if (src !== p || !s?.length) return; p.v.stars = []; s.forEach(c => G.give(p, c)); await G.skill(p, '归尘', `获得全部 ${s.length} 张“星削”`); await G.got(p, s.length); },
    async fall(G, p) { const s = p.v.stars; if (!s?.length) return; p.v.stars = []; G.disc.push(...s); await G.skill(p, '归尘', `${s.length} 张“星削”落尽`); await G.did(p, `弃 ${s.length} 张“星削”`, 'harm'); await G.loseHp(p, s.length); },
    async turnEnd(G, p, q) { if (q === p) await this.fall(G, p); }, async turned(G, p) { await this.fall(G, p); }, badge: p => p.v.stars?.length ? ['星削', p.v.stars.length] : null, say: p => `${p.v.stars.length} 张“星削”：回合结束或翻面后全部弃掉，失去等量的体力`, stash: p => ['星削', p.v.stars, true]}
]);

/* 电脑排“傀”的顺序：别人回合里用得出去的放前面，用不了的垫底；保命的牌留在手里，不超过手牌上限。一轮最多用掉“其他人数”那么多张，再多扣几张备选就够，全囤着会把牌堆抽干 */
const CAST = ['soup', 'dig', 'market', 'snatch', 'toss', 'fog', 'famine', 'hit', 'duel', 'tide', 'din', 'salve', 'blaze', 'borrow', 'lantern', 'cable', 'edge'];
function rehearse(G, p) {
  const at = c => { const k = G.kind(p, c), s = KINDS[k].slot; return s ? !p.eq[s] || CD.EQV[k] > CD.EQV[p.eq[s].k] ? -1 : 99 : k === 'soup' && p.hp >= p.max ? 99 : CAST.includes(k) ? CAST.indexOf(k) : 99; };
  const safe = G.cheap(p, p.hand.filter(c => /dodge|clear|soup/.test(c.k) && at(c) === 99)).reverse().slice(0, G.handLimit(p)); const l = p.hand.filter(c => !safe.includes(c)).sort((a, b) => at(a) - at(b)), a = G.alive().length === 2 && G.aiPlay(p, l), i = a && a.card && !G.sole(a.targets) ? l.indexOf(a.card) : -1;
  if (i > 0) l.unshift(l.splice(i, 1)[0]); return l; /* 只剩两人时，最上面的一张马上就能用：挑现在用得出去的 */
}
/* 「秘操」：使用最上方的“傀”。q 是正在结束出牌阶段的人，距离从那里算；自己的结束阶段没有 q，照常算 */
async function pull(G, p, q) { const c = p.v.dolls?.[0]; if (!c || p.v.still) return; p.via = q;
  try { const k = G.kind(p, c); if (k === 'poison' || !G.usable(p, c)) return; const sp = G.spec(p, c, k), say = `「秘操」：${q ? `${q.n}的出牌阶段结束` : '你的结束阶段开始'}，使用最上方的“傀”${G.cn(c)}`, plan = () => G.aiPlay(p, [c]); let ts;
    if (sp.auto) { if (!await G.yes(p, say + '？', () => k === 'edge' || !!plan().card, KINDS[k].d)) return; ts = sp.list; }
    else { ts = await G.chooseTargets(p, {title: `${say}，选择目标。${q ? `距离从${q.n}那里算。` : ''}`, list: sp.list, sole: true, min: Math.max(1, sp.min), max: sp.max, opt: true, ai: () => k === 'cable' ? G.foes(p, sp.list).filter(t => !t.link).slice(0, 2) : plan().targets || []}); if (!ts.length) return; }
    p.v.dolls.shift(); await G.skill(p, '秘操', '使用最上方的“傀”'); await G.use(p, c, ts, {free: true}); } finally { p.via = null; } }
add('jiazhen', '贾真', '替身戏子', '刺', '016', 3, '你问的是哪一个我？', [
  {id: 'understudy', n: '秘影', tag: '锁定技', d: '锁定技，你跳过出牌阶段。弃牌阶段开始时，你可以将任意张手牌以任意顺序背面向上置于角色牌上，称为“傀”。你的回合开始时，你获得所有“傀”。',
    noPlay: () => true, badge: p => p.v.dolls?.length ? ['傀', p.v.dolls.length] : null, say: p => `${p.v.dolls.length} 张扣着的“傀”：别人的出牌阶段结束时，「秘操」可以使用最上方的一张；只剩两人时，自己的结束阶段也可以`, stash: p => ['傀（左边的在最上方）', p.v.dolls],
    async preDiscard(G, p) { const cs = await G.chooseCards(p, {title: '「秘影」：把任意张手牌扣下作为“傀”？先点的在最上方，先用。', list: p.hand, min: 1, max: p.hand.length, opt: true, order: true, ai: () => rehearse(G, p).slice(0, G.others(p).length + 4)}); if (!cs.length) return; for (const c of cs) await G.take(p, c, true); p.v.dolls = [...(p.v.dolls || []), ...cs]; await G.skill(p, '秘影', `扣下 ${cs.length} 张“傀”`); await G.did(p, `扣 ${cs.length} 张“傀”`, 'gold'); },
    async turnStart(G, p) { const l = p.v.dolls; if (!l?.length) return; p.v.dolls = []; l.forEach(c => G.give(p, c)); await G.skill(p, '秘影', `收回 ${l.length} 张“傀”`); await G.got(p, l.length, '收回'); }},
  {id: 'puppet', keep: ['turnStart'], n: '秘操', tag: '触发', d: '其他角色的出牌阶段结束时，你可以使用最上方的一张“傀”。你以此法使用牌时，以该角色为起点计算距离。其他角色的弃牌阶段结束时，你可以将其于此阶段弃置的一张仍在弃牌堆里的牌背面向上置于“傀”的最下方。结束阶段开始时，若场上仅剩两名角色，你可以使用最上方的一张“傀”。',
    turnStart(G, p) { p.v.still = 0; }, badge: p => p.v.still ? ['秘操', '失效'] : null, say: p => '「秘操」失效，到自己的下回合开始为止',
    async seePlayEnd(G, p, q) { if (q !== p) await pull(G, p, q); }, async end(G, p) { if (G.alive().length === 2) await pull(G, p, null); },
    async seeDrop(G, p, q, cs) { if (q === p || p.v.still) return; const l = cs.filter(c => G.disc.includes(c)); if (!l.length) return;
      const [c] = await G.chooseCards(p, {title: `「秘操」：把${q.n}弃掉的一张牌放到“傀”的最下方？`, list: l, min: 1, max: 1, opt: true, ai: () => { const x = l.filter(c => c.k !== 'poison'); return x.length ? [G.cheap(p, x).pop()] : []; }}); if (!c) return;
      G.disc.splice(G.disc.indexOf(c), 1); (p.v.dolls ||= []).push(c); await G.skill(p, '秘操', `把${G.cn(c)}放到“傀”的最下方`); await G.did(p, '收 1 张“傀”', 'gold'); }},
  {id: 'scatter', n: '秘散', tag: '触发', d: '当其他角色使用牌或发动技能指定你为目标时，若你有“傀”，你可以令〖秘操〗失效直到你的下回合开始，获得所有“傀”，然后取消你作为此牌或技能的目标。',
    async evade(G, p, src, what) { const l = p.v.dolls, card = KINDS[what]; if (!l?.length || !await G.yes(p, `「秘散」：${src.n}的${card ? `【${card.n}】` : `「${what}」`}以你为目标。收回 ${l.length} 张“傀”并取消？「秘操」会失效到你的下回合。`, () => {
        if (G.att(p, src) <= -.8 && !/^(hit|duel|din|tide|blaze|霸王|落子|天元)$/.test(what) || /^(lantern|dig|market|salve|fog|cable|borrow|storm)$/.test(what)) return false; const few = l.length <= 1, dodge = p.hand.some(c => c.k === 'dodge');
        if (/^(hit|tide)$/.test(what)) return !dodge && (p.hp <= 2 || few); if (/^(duel|din|blaze)$/.test(what)) return p.hp <= 1 || few; return p.hp <= (what === '霸王' ? 2 : 1) || few && what !== 'snatch' && what !== 'toss'; })) return;
      p.v.still = 1; p.v.dolls = []; l.forEach(c => G.give(p, c)); await G.skill(p, '秘散', `收回 ${l.length} 张“傀”，不再是目标`); await G.got(p, l.length, '收回'); await G.did(p, '不再是目标', 'help'); return true; }}
]);

add('cuidou', '崔豆', '炒豆摊主', '射', '036', 3, '刚出锅的，接着！', [
  {id: 'popper', n: '火炮', tag: '主动', d: '你可以将一张【闪身】当无距离限制的【突袭】使用或打出。当你以此法使用的【突袭】造成伤害后，你亮出牌堆顶的三张牌，获得其中所有非【突袭】的基本牌，将其余的牌置入弃牌堆。',
    asHit: (G, p, c) => c.k === 'dodge' ? '火炮' : null,
    act: {hit: true, why: (G, p) => (p.t.hits || 0) >= G.hitLimit(p) ? G.whyHit(p) : '没有【闪身】', can: (G, p) => (p.t.hits || 0) < G.hitLimit(p) && p.hand.some(c => c.k === 'dodge'), cards: {min: 1, max: 1, f: (G, p, c) => c.k === 'dodge'}, targets: {min: 1, max: (G, p) => 1 + G.sum(p, 'hitTargets'), f: (G, p, t) => t !== p && G.can(p, t)},
      async run(G, p, cs, ts) { await G.skill(p, '火炮', '', ts); await G.use(p, cs[0], ts, {as: 'hit', conv: true, far: true}); },
      ai(G, p) { const l = p.hand.filter(c => c.k === 'dodge'); if (l.length < 2 && p.hp <= 1) return null; const c = l.find(c => prey(G, p, any(G, p), c).length); return c && {score: 55, cards: [c], targets: [prey(G, p, any(G, p), c)[0]]}; }},
    async onHit(G, p, t, o) { if (o?.cards?.length !== 1 || o.cards[0].k !== 'dodge' || !G.need(3)) return; const l = [G.top(), G.top(), G.top()], got = l.filter(c => KINDS[c.k].type === 'b' && c.k !== 'hit'); await G.skill(p, '火炮', '亮出' + l.map(c => G.cn(c)).join('、')); for (const c of l) await G.ev('show', {p, c});
      G.disc.push(...l.filter(c => !got.includes(c))); for (const c of got) G.give(p, c); if (got.length) { G.log(`${G.nm(p)}获得${got.map(c => G.cn(c)).join('、')}`); await G.got(p, got.length); } }},
  {id: 'blast', n: '火力', tag: '触发', d: '每回合限一次，当你使用【突袭】指定唯一目标后，你可以选择一项：\n①弃置一张锦囊牌，令此【突袭】伤害+1。\n②弃置一张基本牌，弃置其两张牌。\n背水：失去1点体力。',
    async onAim(G, p, t, ts, plus) { if (p.t.blast || ts.length !== 1) return; const trick = () => p.hand.filter(c => /[td]/.test(KINDS[c.k].type)), base = () => p.hand.filter(c => KINDS[c.k].type === 'b'), a = trick().length, b = base().length && G.cards(t).length, o = [];
      if (a) o.push([1, '弃一张锦囊牌，伤害 +1']); if (b) o.push([2, `弃一张基本牌，弃掉${t.n}两张牌`]); if (a && b) o.push([3, '背水：失去 1 点体力，两项都执行']); if (!o.length) return; const low = l => { const c = G.cheap(p, l)[0]; return c ? G.val(p, c) : 99; };
      const k = await G.choose(p, `「火力」：对${t.n}的【突袭】选择一项？`, o, () => { if (G.att(p, t) < .8) return null; const x = a && low(trick()) < 6, y = b && low(base()) < 5.2; return x && y && p.hp > 2 && t.hp <= 2 ? 3 : x && (t.hp <= 2 || !y) && CD.armor(t) !== 'robe' ? 1 : y ? 2 : null; }, true); if (!k) return;
      p.t.blast = 1; await G.skill(p, '火力', ['', '伤害 +1', `弃掉${t.n}两张牌`, '背水'][k], [t]); if (k === 3) await G.loseHp(p, 1);
      if (!p.alive) return; const A = k !== 2 ? trick() : [], B = k !== 1 ? base() : [], l = [...A, ...B], x = !!A.length + !!B.length; if (!x) return; /* 背水要弃的两张一次选完 */
      await G.discard(p, await G.chooseCards(p, {title: `「火力」：弃置${x === 2 ? '一张锦囊牌和一张基本牌' : A.length ? '哪张锦囊牌？' : '哪张基本牌？'}`, list: l, kin: l.map(c => A.includes(c) ? 1 : 2), min: x, max: x, ai: () => [A, B].filter(l => l.length).map(l => G.cheap(p, l)[0])}));
      if (A.length) { plus.dmg++; await G.did(t, '伤害 +1', 'harm'); } if (B.length) await G.takeSome(p, t, 2, n => `「火力」：弃掉${t.n}的${n}张牌`, c => G.discard(t, [c], false, p)); }}
]);

mark('hawk', {bad: true, tag: () => '鹰', say: () => '「飞鹰」扣着的“鹰”：放“鹰”的角色计算与其的距离视为 1'});
/* ---------- 扶桑一族 ---------- */
/* 同族：角色牌上写着同一个 clan。官方规则里“同族角色”包括自己，写“其他同族角色”时才不包括。没登场的蒙面人不算 */
const kin = (G, p) => G.order(p).filter(q => q.h.clan && q.h.clan === p.h.clan);
const reach = (G, q) => G.others(q).filter(t => G.can(q, t) && !G.lone(t, q) && (G.boundless(q) || G.inR(q, t)));
/* 电脑看这张突袭会不会被防具挡掉 */
const FUSANG = {id: 'fusang', n: '扶桑', tag: '宗族技', d: '宗族技，出牌阶段结束时，若你于本回合内：\n①造成过伤害，你可以摸一张牌，然后将一张手牌扣置于你的角色牌上，称为“援”；\n②未造成过伤害，你可以将一张手牌交给一名其他同族角色，视为其使用一张【突袭】，此【突袭】的目标由你指定。\n当你成为【突袭】的目标后，你可以观看所有同族角色的“援”，然后可以获得其中一张牌。',
    badge: p => p.v.aid?.length ? ['援', p.v.aid.length] : null, say: p => `${p.v.aid.length} 张扣着的“援”：同族角色成为【突袭】的目标后，可以观看并拿走一张`, stash: p => ['援', p.v.aid],
    async playEnd(G, p) {
      if (p.t.did) {
        if (!await G.yes(p, '「扶桑」：摸一张牌，再把一张手牌扣在自己的角色牌上作为“援”？', () => true)) return; await G.skill(p, '扶桑', '摸一张牌，扣下一张“援”'); await G.draw(p, 1); if (!p.alive || G.over) return;
        const [c] = await G.chooseCards(p, {title: '「扶桑」：把哪张手牌扣下作为“援”？同族角色成为【突袭】的目标后可以拿走', list: p.hand, min: 1, ai: () => [p.hand.find(c => c.k === 'dodge') || G.cheap(p, p.hand)[0]]}); if (!c) return;
        await G.take(p, c, true); (p.v.aid ||= []).push(c); G.log(`${G.nm(p)}扣下一张“援”（共 ${p.v.aid.length} 张）`); await G.did(p, '扣 1 张“援”'); await G.ev('mark', {p}); return;
      }
      const l = kin(G, p).filter(q => q !== p && reach(G, q).length); if (!p.hand.length || !l.length) return;
      /* 电脑：交给不是敌人的同族，而且其打得到自己的敌人；牌不能太贵 */
      const prize = q => G.foes(p, reach(G, q).filter(t => t !== p && G.soft(q, t)))[0], low = G.cheap(p, p.hand)[0];
      const got = await G.chooseGive(p, {title: '「扶桑」：把一张手牌交给一名同族角色，视为其使用一张【突袭】？目标由你指定。', list: p.hand, to: l, opt: true, ai: () => { const q = l.filter(q => G.att(p, q) < .8 && prize(q) && G.val(p, low) < (G.att(p, q) <= -.8 ? 6 : 4.3)).sort((a, b) => G.att(p, a) - G.att(p, b))[0]; return q && [low, q]; }}); if (!got) return;
      const [c, q] = got; await G.skill(p, '扶桑', `交给${q.n}一张手牌`, [q]); if (await G.spared(q, p, '扶桑')) return; await G.steal(q, p, c); await G.ev('move', {from: p, to: q, n: 1, gift: true});
      const a = reach(G, q), t = a.length && await G.chooseTarget(p, `「扶桑」：视为${q.n}对谁使用【突袭】？`, a, l => prize(q) || l.slice().sort((a, b) => G.att(p, b) - G.att(p, a))[0]); if (!t) return; G.log(`${G.nm(q)}视为对${G.nm(t)}使用【突袭】`); await G.attack(q, [t], {by: p});
    },
    async aimed(G, p, src) {
      const l = kin(G, p).flatMap(q => (q.v.aid || []).map(c => [c, q])); if (!l.length) return; const cs = l.map(x => x[0]);
      const [c] = await G.chooseCards(p, {title: `「扶桑」：你成为${src.n}的【突袭】的目标。这些是同族角色的“援”，获得其中一张？`, list: cs, by: l.map(x => x[1] === p ? '你' : x[1].n), min: 1, max: 1, opt: true, ai: () => { const ok = cs.filter(c => c.k !== 'poison'), d = !p.hand.some(c => c.k === 'dodge') && ok.find(c => c.k === 'dodge'); if (d) return [d]; const own = c => l.find(x => x[0] === c)[1], a = c => own(c) === p ? 0 : G.att(p, own(c)), free = p.hand.some(c => c.k === 'dodge') ? ok.filter(c => a(c) > -.8) : ok; const foe = free.filter(c => a(c) >= .8); return G.cheap(p, foe.length ? foe : free).slice(-1); }}); if (!c) return;
      const q = l.find(x => x[0] === c)[1]; q.v.aid.splice(q.v.aid.indexOf(c), 1); G.give(p, c); await G.skill(p, '扶桑', `获得${q === p ? '自己' : q.n}的一张“援”`, q === p ? [] : [q]); await G.got(p, 1);
    }};

add('yuexian', '越舷', '跳帮手', '战', '053', 4, '就你了，别看别人。', [
  {id: 'riposte', n: '空明', tag: '触发', d: '每回合限一次，当其他角色使用的【突袭】结算结束后，若你不是此【突袭】的目标且该角色在你的攻击范围内，你可以对其使用一张【突袭】。',
    async hitEnd(G, p, q, ts) { if (p.t.riposte || q === p || ts.includes(p) || !q.alive || !G.inR(p, q) || !G.can(p, q) || G.lone(q, p)) return;
      const c = await G.respond(p, `「空明」：${q.n}的【突袭】结算完了，对其使用一张【突袭】？`, c => G.isHit(p, c), l => { const ok = l.filter(c => G.soft(p, q, c.nat) && lands(p, q, c)); return G.att(p, q) >= .8 && ok.length ? G.cheap(p, ok)[0] : null; });
      if (!c || !q.alive) return; p.t.riposte = 1; await G.skill(p, '空明', '', [q]); await G.use(p, c, [q], {as: 'hit', free: true}); }},
  {id: 'duelist', n: '一决', tag: '觉醒技', d: '觉醒技，准备阶段，若你于本局游戏内累计造成过至少6点伤害，你摸三张牌，弃置装备区里的所有牌，然后回复X点体力并获得〖二天〗（X为你以此法弃置的牌数）。',
    badge: p => p.v.twain ? ['觉醒', ''] : ['一决', `${Math.min(6, p.v.did || 0)}/6`], say: p => p.v.twain ? '「一决」已觉醒，得到「二天」' : `「一决」：累计造成了 ${Math.min(6, p.v.did || 0)}/6 点伤害，满 6 点后在准备阶段觉醒`,
    async prep(G, p) { if (p.v.twain || (p.v.did || 0) < 6) return; p.v.twain = 1; G.feat(p, 'awake'); await G.skill(p, '一决', '觉醒，获得〖二天〗', [], 'wake'); await G.did(p, '得〖二天〗', 'help'); await G.draw(p, 3); if (!p.alive || G.over) return; const l = G.eqs(p); await G.discard(p, l); await G.heal(p, l.length); }},
  {id: 'twosky', n: '二天', tag: '衍生技', d: '锁定技，当你使用的【突袭】结算结束后，若此牌：\n①造成过伤害，你亮出牌堆顶的X+2张牌（X为你已损失的体力值），获得其中的非装备牌，将其余的牌置入弃牌堆。每以此法置入弃牌堆一张装备牌，你回复1点体力；\n②未造成伤害，你使用的下一张【突袭】无视目标角色的防具且不可被响应。',
    badge: p => p.v.sure ? ['二天', '必中'] : null, say: p => '「二天」：下一张【突袭】无视防具，且不能被响应',
    async onHitUse(G, p, ts, all) { if (p.v.sure) { p.v.sure = 0; all.pierce = all.mute = true; await G.note(p, '二天', '无视防具，不可被响应', ts); for (const t of ts) await G.did(t, '无视防具，不能响应', 'harm'); } return 0; },
    async hitEnd(G, p, q, ts, hurt) { if (q !== p || !p.v.twain) return; if (!hurt) { p.v.sure = 1; await G.note(p, '二天', '下一张【突袭】无视防具，不可被响应'); await G.did(p, '下张突袭无视防具、不可响应', 'help'); return; }
      const n = p.max - p.hp + 2; if (!G.need(n)) return; const l = Array.from({length: n}, () => G.top()), got = l.filter(c => KINDS[c.k].type !== 'e'), eq = n - got.length; await G.skill(p, '二天', '亮出' + l.map(c => G.cn(c)).join('、')); await G.ev('pool', {p, cs: l.slice(), n: '二天'});
      G.disc.push(...l.filter(c => !got.includes(c))); for (const c of got) G.give(p, c); if (got.length) { G.log(`${G.nm(p)}获得${got.map(c => G.cn(c)).join('、')}`); await G.got(p, got.length); } await G.heal(p, eq); }},
  FUSANG
], {clan: '扶桑'});

add('miniang', '蜜娘', '摘崖蜜的', '刺', '054', 3, '从上头来的，才甜。', [
  {id: 'hawk', n: '飞鹰', tag: '主动', d: '出牌阶段限一次，你可以将一张手牌扣置于一名没有“鹰”的其他角色的角色牌上，称为“鹰”。你计算与有“鹰”的角色的距离视为1。',
    flat: (G, p, t) => !!t.m.hawk,
    act: {why: (G, p) => p.t.hawk ? USED : !p.hand.length ? NOCARD : NOBODY, can: (G, p) => !p.t.hawk && p.hand.length > 0, cards: {min: 1, max: 1, f: () => true}, targets: {min: 1, max: 1, f: (G, p, t) => t !== p && !t.m.hawk && G.can(p, t)},
      async run(G, p, cs, ts) { const t = ts[0]; p.t.hawk = 1; await G.skill(p, '飞鹰', `扣一张手牌在${t.n}处`, ts); if (await G.spared(t, p, '飞鹰')) return; await G.take(p, cs[0], true); t.m.hawk = cs[0]; G.harm(p, t, .4); await G.did(t, '扣 1 张“鹰”', 'harm'); await G.ev('mark', {p: t}); },
      /* 留着突袭接着打；没有突袭时，手牌超过上限才放 */
      ai(G, p) { const t = G.foes(p, any(G, p).filter(t => !t.m.hawk && G.soft(p, t)))[0], hits = p.hand.filter(c => G.isHit(p, c)), go = hits.length && (p.t.hits || 0) < G.hitLimit(p), c = G.cheap(p, p.hand.filter(c => hits.length > 1 || !hits.includes(c))).filter(c => G.val(p, c) < 7)[0]; return t && c && (go || p.hand.length > G.handLimit(p)) && {score: go ? 57 : 9, cards: [c], targets: [t]}; }}},
  {id: 'honeyblade', n: '流刀', tag: '触发', d: '当你使用【突袭】指定有“鹰”的角色为目标时，你令其选择一项：\n①交给你一张非基本牌，然后获得“鹰”，此【突袭】对其造成的伤害+1；\n②交给你一张基本牌，然后获得“鹰”，此【突袭】不可被其响应或取消；\n③你将角色牌翻面并将“鹰”移出游戏，此【突袭】对其造成的伤害+1且不可被其响应或取消。',
    async aiming(G, p, t, ts, plus) { const h = t.m.hawk; if (!h) return; const type = c => KINDS[G.has(t, 'butterfly') ? G.kind(t, c) : c.k].type, all = G.cards(t), a = all.filter(c => type(c) !== 'b'), b = all.filter(c => type(c) === 'b'), o = [];
      if (a.length) o.push([1, `交给${p.n}一张非基本牌，获得“鹰”，伤害 +1`]); if (b.length) o.push([2, `交给${p.n}一张基本牌，获得“鹰”，不能响应也不能取消`]); o.push([3, `${p.n}翻面，“鹰”移出游戏，伤害 +1，不能响应也不能取消`]); await G.skill(p, '流刀', `由${t.n}选择`, [t]);
      const k = await G.choose(t, `${p.n}的「流刀」：选择一项`, o, () => { /* 按要掉的血、交出的牌和对方翻面的好处算 */
        const low = l => l.length ? G.val(t, G.cheap(t, l)[0]) * .35 : 0, cost = (n, sure) => { const x = !sure && t.hand.some(c => c.k === 'dodge') ? .15 : 1; return n * x * 2.2 + (n >= t.hp + t.shield ? 9 * x : 0); }, foe = G.att(t, p) > -.8 ? 1 : -1;
        const v = {1: cost(2) + low(a) - 1.4, 2: cost(1, true) + low(b) - 1.4, 3: cost(2, true) - (p.stun ? -4 : 4) * foe}; return o.map(x => x[0]).sort((x, y) => v[x] - v[y])[0]; });
      if (k === 3) { G.log(`${G.nm(t)}选择令${G.nm(p)}翻面，“鹰”移出游戏`); t.m.hawk = null; G.away(h, p); await G.did(t, '“鹰”移出游戏'); await G.ev('mark', {p: t}); await G.turnOver(p); }
      else { const l = k === 1 ? a : b, [c] = await G.chooseCards(t, {title: `「流刀」：把哪张${k === 1 ? '非基本牌' : '基本牌'}交给${p.n}？`, list: l, min: 1, ai: () => [G.cheap(t, l)[0]]}); G.log(`${G.nm(t)}交给${G.nm(p)}一张${k === 1 ? '非' : ''}基本牌，获得“鹰”`); await G.steal(p, t, c); await G.ev('move', {from: t, to: p, n: 1}); t.m.hawk = null; G.give(t, h); await G.got(t, 1); await G.ev('mark', {p: t}); }
      if (k !== 2) { plus.dmg++; await G.did(t, '伤害 +1', 'harm'); } if (k !== 1) { plus.mute = plus.lock = true; await G.did(t, '不能响应，不能取消', 'harm'); } }},
  FUSANG
], {sex: 'f', clan: '扶桑'});

add('dengyidao', '邓一刀', '剖鱼人', '战', '055', 4, '一刀就够。', [
  {id: 'swallow', keep: ['near', 'far', 'turnStart', 'playEnd'], n: '燕返', tag: '主动', d: '出牌阶段限一次，你可以失去1点体力并摸两张牌，然后选择一项：\n①本阶段你计算与其他角色的距离−1，且你可以多使用一张【突袭】；\n②直到你的下回合开始，其他角色计算与你的距离+1；\n背水：失去1点体力。',
    near: (G, p) => p.t.swift ? 1 : 0, far: (G, p) => p.v.mist ? 1 : 0, turnStart(G, p) { p.v.mist = 0; }, playEnd(G, p) { p.t.swift = 0; }, badge: p => p.v.mist ? ['燕返', '+1'] : null, say: p => '「燕返」：别人计算与自己的距离 +1，到自己的下回合开始为止',
    act: {why: () => USED, can: (G, p) => !p.t.swallow,
      async run(G, p) { p.t.swallow = 1; await G.skill(p, '燕返', '失去 1 点体力，摸两张牌'); await G.loseHp(p, 1); if (!p.alive || G.over) return; await G.draw(p, 2); if (!p.alive || G.over) return;
        const k = await G.choose(p, '「燕返」：选择一项', [[1, '本阶段你到别人的距离 -1，可以多使用一张【突袭】'], [2, '到你的下回合开始，别人到你的距离 +1'], [3, '背水：再失去 1 点体力，两项都执行']], () => {
          const hits = p.hand.filter(c => G.isHit(p, c)).length, f = prey(G, p, any(G, p)), now = f.some(t => G.inR(p, t)), soon = f.some(t => G.dist(p, t) - 1 <= G.range(p)); if (p.hp >= 3 || p.hp === 2 && (p.v.snow || 0) >= 2) return 3; return hits > 1 && soon || hits && soon && !now ? 1 : 2; });
        if (k === 3) { await G.note(p, '燕返', '背水：再失去 1 点体力，两项都执行'); if (G.has(p, 'snow')) await charge(G, p, 'snow', 4, 2); await G.loseHp(p, 1); if (!p.alive || G.over) return; }
        if (k !== 2) { p.t.swift = 1; p.t.moreHit = (p.t.moreHit || 0) + 1; await G.did(p, '突袭次数 +1，距离 −1', 'help'); } if (k !== 1) { p.v.mist = 1; await G.did(p, '别人到其距离 +1', 'help'); } await G.ev('mark', {p}); },
      ai: (G, p) => (p.hp > 2 || p.hp === 2 && p.hand.some(c => c.k === 'soup')) && shots(G, p, any(G, p).filter(t => G.dist(p, t) - 1 <= G.range(p))).length && {score: 89}}},
  {id: 'snow', tank: ['snow', 4], n: '细雪', tag: '蓄力技', d: '蓄力技（0/4），当你发动〖燕返〗的背水选项时，你获得2点蓄力值；当你使用的【突袭】造成伤害后，你获得1点蓄力值。\n结束阶段，你可以消耗4点蓄力值，进行四次判定。每次判定结果为红色，你回复1点体力；为黑色，你摸一张牌。',
    badge: p => ['蓄力', p.v.snow || 0], say: p => `蓄力 ${p.v.snow || 0}/4：满 4 点后，结束阶段可以发动「细雪」，判定四次来回复体力或摸牌`, async onHit(G, p) { await charge(G, p, 'snow', 4); },
    async end(G, p) { if ((p.v.snow || 0) < 4 || !await G.yes(p, '「细雪」：消耗 4 点蓄力值，进行四次判定？红色回复 1 点体力，黑色摸一张牌。', () => true)) return; p.v.snow = 0; await G.skill(p, '细雪', '消耗 4 点蓄力值，判定四次');
      for (let i = 0; i < 4 && p.alive && !G.over; i++) { const c = await G.flip(p, '细雪'); if (G.over) return; if (red(c)) await G.heal(p, 1); else await G.draw(p, 1); } }},
  FUSANG
], {clan: '扶桑'});

/* 「忍蜂」算距离时临时加上的：[蓝甩, 从谁那里算, 加几] */
let sway = null;
add('lanshuai', '蓝甩', '甩鱼娘', '法', '056', 3, '接不住？那就挨着！', [
  {id: 'wasps', n: '忍蜂', tag: '触发', d: '当你使用锦囊牌后，你可以摸一张牌，然后将一张牌置于你的角色牌上，称为“蜂”。\n你可以于以下时机移去X张“蜂”：\n①摸牌阶段开始时，本回合你计算与其他角色的距离−X。若所有其他角色均在你的攻击范围内，你摸X张牌；\n②当你成为其他角色使用的【突袭】或有距离限制的锦囊牌的目标时，若其计算与你的距离+X后不能指定你为此牌的目标，则取消之并摸X张牌。',
    badge: p => p.v.bees?.length ? ['蜂', p.v.bees.length] : null, say: p => `${p.v.bees.length} 张“蜂”：「忍蜂」可以移去几张，摸牌阶段用来拉近距离，成为目标时用来拉远距离`, stash: p => ['蜂', p.v.bees, true], near: (G, p) => p.t.bees || 0, far: (G, p, from) => sway && sway[0] === p && sway[1] === from ? sway[2] : 0,
    async used(G, p, c, k) { if (!/[td]/.test(KINDS[k].type) || !await G.yes(p, '「忍蜂」：摸一张牌，再把一张牌放在角色牌上作为“蜂”？', () => true)) return; await G.skill(p, '忍蜂', '摸一张牌，放一张“蜂”'); await G.draw(p, 1); if (!p.alive || G.over) return;
      const [x] = await G.chooseCards(p, {title: '「忍蜂」：把哪张牌放在角色牌上作为“蜂”？手牌、装备都可以', list: G.cards(p), min: 1, ai: () => { const l = G.cheap(p, p.hand); return [l.find(c => c.k !== 'poison') || l[0] || G.eqs(p)[0]]; }}); if (!x) return; await G.take(p, x); if (!p.alive) { G.disc.push(x); return; } (p.v.bees ||= []).push(x); G.log(`${G.nm(p)}把${G.cn(x)}作为“蜂”（共 ${p.v.bees.length} 张）`); await G.did(p, '放 1 张“蜂”'); await G.ev('mark', {p}); },
    async shed(G, p, cs) { for (const c of cs) { p.v.bees.splice(p.v.bees.indexOf(c), 1); G.disc.push(c); } },
    async drawStart(G, p) { const n = p.v.bees?.length; if (!n) return; const all = x => { p.t.bees = x; const r = G.others(p).every(t => G.inR(p, t)); p.t.bees = 0; return r; }, full = Array.from({length: n}, (_, i) => i + 1).find(all);
      const cs = await G.chooseCards(p, {title: `「忍蜂」：移去几张“蜂”？移去几张，本回合你到别人的距离就减几。${full ? `移去至少 ${full} 张，所有人都在你的攻击范围内，再摸同样多的牌。` : '现在全移去，也不能让所有人都在攻击范围内，不会摸牌。'}`, list: p.v.bees, min: 1, max: n, opt: true, ai: () => { const l = G.cheap(p, p.v.bees); return full ? l.slice(0, full) : p.hand.some(c => G.kind(p, c) === 'hit') && !prey(G, p, near(G, p)).length && prey(G, p, any(G, p)).some(t => G.dist(p, t) - 1 <= G.range(p)) ? l.slice(0, 1) : []; }}); if (!cs.length) return;
      await this.shed(G, p, cs); p.t.bees = cs.length; const hit = G.others(p).every(t => G.inR(p, t)); await G.skill(p, '忍蜂', `移去 ${cs.length} 张“蜂”，距离 -${cs.length}${hit ? `，摸 ${cs.length} 张牌` : ''}`); await G.did(p, `到别人的距离 −${cs.length}`, 'help'); if (hit) await G.draw(p, cs.length); },
    /* 成为目标时：距离加上 X 以后，对方就不能选自己了，才能取消。这张牌本来就没有距离限制，或距离“视为 1”时，加多少都没用 */
    async evade(G, p, src, what, far) { const n = p.v.bees?.length, from = src.via || src; if (!n || far || !/^(hit|snatch|famine)$/.test(what)) return;
      const out = x => { sway = [p, from, x]; const r = what === 'hit' ? !G.inR(src, p) : G.dist(src, p) > 1; sway = null; return r; }, need = Array.from({length: n}, (_, i) => i + 1).find(out); if (!need) return;
      const cs = await G.chooseCards(p, {title: `「忍蜂」：${src.n}的【${KINDS[what].n}】以你为目标。移去至少 ${need} 张“蜂”，取消并摸同样多的牌？`, list: p.v.bees, min: need, max: n, opt: true, ai: () => what === 'snatch' && G.att(p, src) <= -.8 && p.judge.length ? [] : G.cheap(p, p.v.bees).slice(0, need)}); if (!cs.length) return;
      await this.shed(G, p, cs); await G.skill(p, '忍蜂', `移去 ${cs.length} 张“蜂”，不再是目标`); await G.did(p, '不再是目标', 'help'); await G.draw(p, cs.length); return true; }},
  {id: 'butterfly', n: '花蝶', tag: '锁定技', d: '锁定技，你的火【突袭】均视为【照影】。',
    as: (G, p, c) => c.k === 'hit' && c.nat === 'F' ? 'blaze' : null},
  FUSANG
], {sex: 'f', clan: '扶桑'});

/* 伍样：势力在五种之间变来变去，每种势力只有一个技能生效。TURN 是「流影」按类别变成什么势力，第三项是电脑多喜欢变过去 */
const FIVE = ['战', '刺', '法', '射', '辅'], TURN = {b: ['基本牌', '战'], t: ['锦囊牌', '法'], e: ['装备牌', '射']}, sort = c => ({b: 'b', e: 'e'})[KINDS[c.k].type] || 't';
/* 电脑打伍样：射、辅两个势力只会互相变，进去就出不来，也不靠伤害摸牌。前三轮留在战、刺、法里靠伤害摸牌；从第四轮起，或只剩 2 点体力以下，才往射、辅走 */
const settle = (G, p) => p.hp <= 2 || G.round >= 4;
const gears = p => p.hand.filter(c => sort(c) === 'e'); // 重铸只能用手牌
/* 「流矢」：最不心疼的一张装备，和敌人身上最想拿的装备 */
const spare = (G, p) => gears(p).map(c => [G.val(p, c), c]).sort((a, b) => a[0] - b[0])[0][1];
const loot = (G, p) => G.foes(p, any(G, p)).flatMap(t => G.eqs(t)).sort((a, b) => CD.EQV[b.k] - CD.EQV[a.k]);
/* 「流辉」：现在有目标可选的普通锦囊牌，[代号, 能选谁]。【拨雾】在别人用锦囊时才问 */
const wild = (G, p) => Object.keys(KINDS).filter(k => KINDS[k].type === 't' && k !== 'clear').map(k => [k, G.spec(p, p.hand[0], k)]).filter(x => x[1].list.length);
/* 电脑拿所有手牌换哪种锦囊最划算，不划算就返回空。反正要弃的牌不算成本。能造成伤害的变成刺，加 6；其他的变成辅，加 4，前期反而减 2 */
function shine(G, p) {
  if (!p.hand.length) return null; const bad = p.hand.filter(c => c.k === 'poison').length; if (bad && bad >= p.hp) return null; let best = null; const put = (v, k, ts) => { v += /^(din|tide|duel)$/.test(k) ? 6 : settle(G, p) ? 4 : -2; if (!best || v > best.v) best = {v, k, ts}; }, sway = l => l.reduce((a, t) => a + Math.max(-2, Math.min(2, G.att(p, t))), 0);
  for (const [k, sp] of wild(G, p)) { const f = sp.auto ? [] : G.foes(p, sp.list), t = f[0];
    if (k === 'dig') put(9, k, sp.list); else if (k === 'market') put(4, k, sp.list); else if (/^(din|tide)$/.test(k)) put(sway(sp.list.filter(t => CD.armor(t) !== 'cape')) * 2.2, k, sp.list); else if (k === 'lantern') put(-sway(sp.list.filter(t => t !== p)) * 2 + (p.hp < p.max ? p.hp < 3 ? 6 : 3 : 0), k, sp.list);
    else if (k === 'salve') { if (p.hp < p.max) put(p.hp < 3 ? 9.5 : 4, k, [p]); } else if (k === 'snatch') { const x = f.find(t => G.cards(t).length); if (x) put(8.5, k, [x]); } else if (k === 'toss') { const x = f.find(t => G.cards(t).length); if (x) put(5, k, [x]); }
    else if (k === 'duel') { const x = f.find(t => !t.veil && t.hand.length < 2); if (x) put(x.hp + x.shield < 2 ? 13 : 6.5, k, [x]); } }
  const cost = G.cheap(p, p.hand).slice(-Math.max(1, G.handLimit(p))).reduce((a, c) => a + Math.max(1, G.val(p, c)), 0); return best && best.v > cost ? best : null;
}
add('wuyang', '伍样', '百工学徒', '战', '057', 4, '今天我干哪一行？', [
  {id: 'myriad', n: '万象', tag: '限定技', once: 'myriad', d: '限定技，其他角色的回合开始时，你可以复原你的角色牌，然后将势力变更为任意一个其他势力。',
    turned(G, p) { p.r.hush = 0; },
    async seeStart(G, p, q) {
      if (q === p || p.v.myriad || p.r.hush) return; const now = CD.facOf(p), v = await G.choose(p, `「万象」：复原角色牌并变更势力？你现在是${now}势力。（${q.n}的回合开始）`, [...FIVE.filter(f => f !== now).map(f => [f, '变成' + f]), ['no', '本轮不再问']], () => {
        if (!settle(G, p)) return p.stun ? now === '法' ? '战' : '法' : null; if (now === '辅') return p.stun ? '战' : null; return p.stun || p.hp <= 1 || now === '射' && !gears(p).length ? '辅' : null; }, true);
      if (v === 'no') p.r.hush = 1; if (!v || v === 'no') return; p.v.myriad = 1; await G.skill(p, '万象', `复原角色牌，变成${v}势力`, [], 'once');
      if (p.link) { p.link = false; await G.ev('mark', {p}); } if (p.stun) await G.turnOver(p); await G.turnTo(p, v); }},
  {id: 'windedge', n: '流锋', tag: '势力技', fac: '战', d: '战势力技，当你造成或受到伤害后，你可以摸X张牌，然后将势力变更为刺（X为此次伤害值）。',
    /* 和「流影」都在造成伤害后发动，看的是伤害发生时的势力，一次伤害只结算其中一个。p.t.edged 记这次伤害时是不是战势力 */
    async onDeal(G, p, t, n) { p.t.edged = CD.facOf(p) === '战'; await this.onDamaged(G, p, n); },
    async onDamaged(G, p, n) { if (CD.facOf(p) !== '战') return; if (!await G.yes(p, `发动「流锋」：摸 ${n} 张牌，变成刺势力？`, () => true)) return; await G.skill(p, '流锋', `摸 ${n} 张牌`); await G.draw(p, n); await G.turnTo(p, '刺'); }},
  {id: 'shadeflow', n: '流影', tag: '势力技', fac: '刺', d: '刺势力技，每回合限一次，当你造成伤害后，你可以亮出牌堆顶的三张牌，选择一项：\n①获得其中一种类别的所有牌，并根据此类别变更势力（基本牌——战，锦囊牌——法，装备牌——射）；\n②获得所有牌，然后将角色牌翻面。\n将其余的牌置入弃牌堆。',
    async onDeal(G, p, t, n) {
      if (CD.facOf(p) !== '刺' || p.t.edged || p.t.shade || !await G.yes(p, '发动「流影」：亮出牌堆顶的三张牌？', () => true)) return; p.t.shade = 1; if (!G.need(3)) return;
      const cs = [G.top(), G.top(), G.top()], of = k => cs.filter(c => sort(c) === k), worth = l => l.reduce((a, c) => a + Math.max(0, G.val(p, c)), 0); await G.skill(p, '流影', '亮出' + cs.map(c => G.cn(c)).join('、')); await G.ev('open'); await G.ev('pool', {p, cs: cs.slice(), n: '流影'});
      const l = Object.keys(TURN).filter(k => of(k).length), v = await G.choose(p, '「流影」：选择一项', [...l.map(k => [k, `${TURN[k][0]} ${of(k).length} 张，变成${TURN[k][1]}`]), ['all', `全部获得，${p.stun ? '翻回正面' : '翻面'}`]], () => {
        const late = settle(G, p), add = {b: 2.5, t: late ? 0 : 2, e: late ? 1 : -4}, best = l.map(k => [worth(of(k)) + add[k], k]).sort((a, b) => b[0] - a[0])[0];
        G.hint(late ? '该守了：可以进射、辅，也舍得翻面全拿' : '前期留在战、刺、法里打伤害，少拿装备牌'); return worth(cs) + (p.stun ? 7 : !late ? -8 : p.v.myriad ? -3 : 1) > best[0] ? 'all' : best[1]; });
      const got = v === 'all' ? cs : of(v); G.disc.push(...cs.filter(c => !got.includes(c))); G.log(`${G.nm(p)}获得${got.map(c => G.cn(c)).join('、')}`); for (const [i, c] of got.entries()) { G.give(p, c); await G.ev('take', {p, c, left: got.length - 1 - i}); } await G.ev('shut');
      if (v === 'all') await G.turnOver(p); else await G.turnTo(p, TURN[v][1]); }},
  {id: 'lumen', n: '流辉', tag: '势力技', fac: '法', d: '法势力技，若你有手牌，你可以将所有手牌当任意一张普通锦囊牌使用。此牌结算结束后，若此牌造成过伤害，你将势力变更为刺，否则变更为辅。',
    async clearAll(G, p, what, how, ai, poll) { // 所有手牌当【拨雾】用
      const cs = p.hand.slice(); if (CD.facOf(p) !== '法' || !cs.length || !await G.ask(p, {t: 'yes', title: `${what}${how}，发动「流辉」：把 ${cs.length} 张手牌当【拨雾】使用？`, poll, none: false, ai: () => settle(G, p) && cs.length < 3 && ai()})) return;
      await G.skill(p, '流辉', `${cs.length} 张手牌当【拨雾】`); return Object.assign(cs, {by: '流辉', after: () => G.turnTo(p, '辅')}); },
    act: {why: () => NOCARD, can: (G, p) => CD.facOf(p) === '法' && p.hand.length > 0,
      async run(G, p) {
        const n = p.hand.length, all = wild(G, p), best = shine(G, p), k = await G.ask(p, {t: 'option', title: `「流辉」：把 ${n} 张手牌当哪种锦囊牌使用？`, opts: all.map(([k]) => [k, KINDS[k].n]), kinds: true, opt: true, none: null, ai: () => best ? best.k : null}); if (!k) return;
        const sp = all.find(x => x[0] === k)[1], ts = sp.auto ? sp.list : await G.chooseTargets(p, {title: `「流辉」：把 ${n} 张手牌当【${KINDS[k].n}】，对谁使用？`, list: sp.list, sole: true, min: 1, max: sp.max, opt: true, ai: () => best?.ts || []}); if (!ts.length) return;
        await G.skill(p, '流辉', `${n} 张手牌当【${KINDS[k].n}】`, ts); const hurt = await G.merge(p, p.hand.slice(), k, ts, '流辉'); await G.turnTo(p, hurt ? '刺' : '辅'); },
      ai: (G, p) => shine(G, p) && {score: 22}}},
  {id: 'recast', n: '流矢', tag: '势力技', fac: '射', d: '射势力技，出牌阶段，你可以重铸一张装备牌，然后你可以获得一名其他角色装备区里的一张牌，最后将势力变更为辅。',
    act: {why: () => '手牌里没有装备牌', can: (G, p) => CD.facOf(p) === '射' && gears(p).length > 0,
      async run(G, p) {
        const [c] = await G.chooseCards(p, {title: '「流矢」：重铸哪张手牌里的装备牌？', list: gears(p), min: 1, max: 1, opt: true, ai: () => [spare(G, p)]}); if (!c) return; await G.skill(p, '流矢', `重铸${G.cn(c)}`); await G.did(p, '重铸 1 张', 'gold'); await G.take(p, c); G.disc.push(c); await G.draw(p, 1); if (!p.alive || G.over) return;
        const own = new Map(any(G, p).flatMap(t => G.eqs(t).map(c => [c, t]))), l = [...own.keys()], [x] = await G.chooseCards(p, {title: '「流矢」：获得一名其他角色装备区里的一张牌？', list: l, by: l.map(c => own.get(c).n), min: 1, max: 1, opt: true, ai: () => loot(G, p).slice(0, 1)});
        if (x) { const t = own.get(x); G.harm(p, t, .6); await G.skill(p, '流矢', `获得${t.n}的${G.cn(x)}`, [t]); if (!await G.spared(t, p, '流矢')) { await G.steal(p, t, x); await G.ev('move', {from: t, to: p, n: 1}); } } await G.turnTo(p, '辅'); },
      ai(G, p) { const c = spare(G, p), x = loot(G, p)[0]; return 5.5 + (x ? CD.EQV[x.k] + 1.5 : 0) > G.val(p, c) && {score: p.eq[KINDS[c.k].slot] ? 91 : 83}; }}},
  {id: 'starlit', n: '流光', tag: '势力技', fac: '辅', d: '辅势力技，当你成为其他角色使用牌的目标后，你可以摸两张牌并展示之，若这两张牌花色相同，你回复1点体力。然后将势力变更为射。',
    async marked(G, p, src, k) {
      if (CD.facOf(p) !== '辅' || !await G.yes(p, `你成为${src.n}的【${KINDS[k].n}】的目标，发动「流光」：摸两张牌并展示？`, () => true)) return; await G.skill(p, '流光', '摸两张牌并展示'); const cs = await G.draw(p, 2); if (cs.length < 2 || !p.alive || G.over) return;
      G.log(`${G.nm(p)}展示${cs.map(c => G.cn(c)).join('、')}`); for (const c of cs) await G.ev('show', {p, c}); if (cs[0].s === cs[1].s) await G.heal(p, 1); await G.turnTo(p, '射'); }}
]);

/* 季齿的“械”：牌放在 t.m.mech 里，at 说明在哪（写法见 engine.js 的 mech）。slots 是还放得下的地方：只是指示物，别的牌和技能都拿不走、弃不掉。判定区 1 张、角色牌上 2 张、装备栏共 3 张且要空着 */
const slots = (G, t) => { const n = at => G.mech(t, at).length, eq = 'wapm'.split(''), o = []; if (!n('j')) o.push('j'); if (n('h') < 2) o.push('h'); if (eq.reduce((a, s) => a + n(s), 0) < 3) o.push(...eq.filter(s => !t.eq[s] && !t.ban[s])); return o; };
/* 把 c 放到 t 那里，具体放哪由 p 选；写了 at 就放回那里 */
async function fitIn(G, p, t, c, at) {
  const l = slots(G, t); if (!l.length) return false; const best = () => l.find(s => s === 'w' || s === 'a') || (l.includes('h') ? 'h' : l.find(s => s !== 'j') || 'j'), to = at || await G.choose(p, `「械」${G.cn(c)}：放在${t.n}的哪里？`, l.map(s => [s, SPOT[s] + ({j: '（可换判定牌）', h: '（手牌上限 -1）'}[s] || '（视为废除）')]), () => t.judge.some(j => jk(j) !== 'storm') && l.includes('j') ? 'j' : best());
  t.m.mech = [...G.mech(t), {c, at: to}]; if (CD.SLOTS[to]) t.ban[to] = 'mech'; if (!at) G.harm(p, t, .3); G.log(`${G.nm(p)}把${G.cn(c)}作为“械”放在${G.nm(t)}的${SPOT[to]}`); await G.note(p, '仆从', `“械”放在${SPOT[to]}`, [t], c); await G.did(t, to === 'h' ? '手牌上限 −1' : to === 'j' ? '判定区放 1 张“械”' : `${SPOT[to]}被占`, 'harm'); return true;
}
/* 电脑：“械”放给谁。每个敌人先有一张，「磁场」才挡得住；must 为真时一定要选一个 */
function plant(G, p, l, must) { const w = t => { const a = G.att(p, t); return a <= -.3 ? a * 4 : a * 1.5 + (G.mech(t).length ? -G.mech(t).length * .6 : 3) + (G.inR(t, p) ? 1 : 0) + G.R() * .5; }, r = l.filter(t => slots(G, t).length).map(t => [w(t), t]).sort((a, b) => b[0] - a[0])[0]; return r && (must || r[0] > -1) ? [r[1]] : null; }
/* 电脑：从同伴身上，或从有两张以上的人身上，移一张给还没有“械”的敌人。返回 [牌, 给谁] */
function shift(G, p) { const to = G.foes(p, G.others(p).filter(t => !G.mech(t).length && slots(G, t).length))[0], from = G.others(p).filter(t => G.mech(t).length > (G.att(p, t) <= -.8 ? 0 : 1)).sort((a, b) => G.att(p, a) - G.att(p, b))[0]; return to && from ? [G.mech(from)[0].c, to] : null; }
/* 用完一张突袭或锦囊，季齿不是目标，就可以扔掉自己区域内的一张“械” */
async function shed(G, p, q, ts) {
  const l = G.mech(q); if (q === p || !q.alive || !l.length || ts.includes(p)) return; const full = q.hand.length > G.handLimit(q), gear = s => q.hand.some(c => KINDS[c.k].slot === s);
  const [c] = await G.chooseCards(q, {title: `${p.n}的「仆从」：这张牌没有以${p.n}为目标，扔掉自己的一张“械”？`, list: l.map(x => x.c), by: l.map(x => SPOT[x.at]), min: 1, max: 1, opt: true, ai: () => [(l.find(x => gear(x.at)) || full && l.find(x => x.at === 'h') || l.find(x => x.at === 'j' && q.judge.length) || l.find(x => x.at !== 'j') || l[0]).c]}); if (!c) return;
  G.disc.push(G.unmech(q, c)); G.log(`${G.nm(q)}扔掉“械”${G.cn(c)}`); await G.note(q, '仆从', '扔掉一张“械”', [], c); await G.did(q, '扔掉 1 张“械”', 'gold');
}
add('jichi', '季齿', '机巧工头', '法', '002', 3, '去吧，小的们，开工。', [
  {id: 'minion', n: '仆从', tag: '触发', d: '当你弃置或打出的手牌、你的拼点牌或判定牌进入弃牌堆前，你可以将之作为“械”置于一名其他角色的判定区（上限1）、角色牌上（上限2）或空置的装备栏内（装备区上限3）。当一名其他角色死亡时，若其死亡前区域内有“械”，你亮出牌堆顶的三张牌，将之作为“械”放置。\n当其他角色使用的【突袭】或锦囊牌结算结束后，若你未成为此牌的目标，其可以将其区域内的一张“械”置入弃牌堆。',
    async salvage(G, p, cs, why) { // 牌还没进弃牌堆：挑出来当“械”
      const l = G.others(p); if (!l.some(t => slots(G, t).length)) return; let pick = cs, first = null; const ai = c => plant(G, p, l)?.[0];
      if (cs.length > 1) { pick = await G.chooseCards(p, {title: `「仆从」：把哪几张${why}的牌作为“械”，放到其他角色那里？`, list: cs, min: 1, max: cs.length, opt: true, ai: () => plant(G, p, l) ? cs : []}); if (!pick.length) return; }
      const kept = []; for (const c of pick) { const ok = l.filter(t => t.alive && slots(G, t).length); if (!ok.length || !p.alive || G.over) break;
        const t = await G.chooseTarget(p, `「仆从」：把${why}的${G.cn(c)}作为“械”，放到谁那里？`, ok, ai, true); if (!t) continue; if (!first) { first = t; await G.skill(p, '仆从', pick.length > 1 ? `放置 ${pick.length} 张“械”` : '放置“械”', [t]); }
        if (await G.spared(t, p, '仆从')) continue; if (await fitIn(G, p, t, c)) kept.push(c); }
      return kept; },
    async seeDie(G, p, t) {
      if (t === p || !t.hadMech || !G.need(3)) return; const cs = [G.top(), G.top(), G.top()]; await G.skill(p, '仆从', '亮出' + cs.map(c => G.cn(c)).join('、')); await G.ev('open'); await G.ev('pool', {p, cs: cs.slice(), n: '仆从'}); await G.ev('shut');
      for (const c of cs) { const l = G.others(p).filter(t => slots(G, t).length), t = !G.over && p.alive && l.length ? await G.chooseTarget(p, `「仆从」：把${G.cn(c)}作为“械”，放到谁那里？`, l, l => plant(G, p, l, true)?.[0]) : null; if (!t || await G.spared(t, p, '仆从') || !await fitIn(G, p, t, c)) G.disc.push(c); } },
    async hitEnd(G, p, q, ts) { await shed(G, p, q, ts); }, async trickEnd(G, p, q, k, ts) { await shed(G, p, q, ts); },
    /* 季齿出局，场上的“械”没了着落，全进弃牌堆 */
    async gone(G) { for (const t of G.alive()) for (const x of G.mech(t).slice()) G.disc.push(G.unmech(t, x.c)); }},
  {id: 'aloft', n: '空中', tag: '主动', d: '出牌阶段，你可以任意移动场上的“械”。“械”根据所在位置具有以下效果：\n①判定区：其判定牌生效前，你可以打出此“械”代替之；\n②角色牌：其手牌上限-X（X为其角色牌上的“械”数）；\n③装备栏：此栏视为已废除。',
    async rejudge(G, p, q, c, why) {
      const [x] = G.mech(q, 'j'); if (!x) return; const good = c => why === KINDS.fog.n ? c.s === 0 : why === KINDS.famine.n ? c.s === 3 : why === KINDS.storm.n ? !(c.s === 2 && c.h >= 2 && c.h <= 9) : why === KINDS.mirror.n ? red(c) : null, now = good(c), then = good(x.c);
      if (!await G.yes(p, `「空中」：${q.n}的「${why}」判定牌是${SUITS[c.s]}${CD.rank(c.h)}，打出“械”${G.cn(x.c)}代替？`, () => now !== then && (then ? G.att(p, q) <= -.8 : G.att(p, q) >= .8))) return;
      await G.skill(p, '空中', `换掉${q.n}的判定牌`, [q]); if (await G.spared(q, p, '空中')) return; if (good(x.c) === false) G.harm(p, q, .6); else if (then && !now) G.help(p, q, .6); G.unmech(q, x.c); await G.played(p, x.c, x.c.k, [], true); await G.done(p, x.c, x.c.k, null, true); return x.c; },
    act: {why: () => '场上还没有“械”', can: G => G.alive().some(t => G.mech(t).length),
      async run(G, p) {
        const all = G.alive().flatMap(t => G.mech(t).map(x => [x.c, t, x.at])), best = shift(G, p), [c] = await G.chooseCards(p, {title: '「空中」：移动哪张“械”？', list: all.map(x => x[0]), by: all.map(x => `${x[1].n}·${SPOT[x[2]]}`), min: 1, max: 1, opt: true, ai: () => best ? [best[0]] : []}); if (!c) return;
        const [, t, at] = all.find(x => x[0] === c), l = G.alive().filter(q => slots(G, q).length), q = await G.chooseTarget(p, `「空中」：把${G.cn(c)}移到谁那里？`, l, () => best?.[1], true); if (!q) return; p.t.shift = (p.t.shift || 0) + 1; await G.skill(p, '空中', `移动${t.n}的“械”`, q === t ? [t] : [t, q]);
        for (const x of new Set([t, q])) if (x !== p && await G.spared(x, p, '空中')) return; G.unmech(t, c); if (!await fitIn(G, p, q, c)) await fitIn(G, p, t, c, at); },
      ai(G, p) { return (p.t.shift || 0) < 3 && shift(G, p) && {score: 62}; }}},
  {id: 'magnet', n: '磁场', tag: '触发', d: '当你成为其他角色使用牌的目标时，若其区域内有“械”，你可以将其区域内的所有“械”移出游戏，取消之。',
    async evade(G, p, src, what) {
      const l = G.mech(src); if (!KINDS[what] || !l.length || !await G.yes(p, `「磁场」：把${src.n}区域内的 ${l.length} 张“械”移出游戏，取消对你的【${KINDS[what].n}】？`, () => !/^(lantern|salve|dig|market)$/.test(what) && G.att(p, src) > -.8 && !(what === 'cable' || what === 'blaze' && p.hp > 2) && !(p.hp > 1 && l.length > 1 && (what === 'hit' || what === 'tide') && p.hand.some(c => G.kind(p, c) === 'dodge')))) return;
      for (const x of l.slice()) G.away(G.unmech(src, x.c)); await G.skill(p, '磁场', `移去 ${l.length} 张“械”，取消【${KINDS[what].n}】`, [src]); await G.did(src, `移去 ${l.length} 张“械”`, 'gold'); await G.did(p, '不再是目标', 'help'); return true; }}
], {sex: 'f'});

/* 古菇「诊断」：现在几级，能拿来付的牌，电脑付哪几张，电脑给谁敷药 */
const grade = p => p.v.grade || 1;
const fee = (G, p) => { const l = G.cards(p), g = grade(p); return g === 1 ? [0, 2].every(s => l.some(c => c.s === s)) ? l.filter(c => c.s === 0 || c.s === 2) : [] : g === 2 ? l.filter(red) : l; };
const cost = (G, p) => { const w = c => c.k === 'poison' ? p.hp > 1 ? 1 : 99 : G.val(p, c) + (p.hand.includes(c) ? 0 : 2), l = fee(G, p).sort((a, b) => w(a) - w(b)); return grade(p) === 1 ? [l.find(c => c.s === 0), l.find(c => c.s === 2)].filter(Boolean) : l.slice(0, 1); };
const wounded = (G, p, l) => { const o = l.filter(t => t === p || G.att(p, t) <= -.8).sort((a, b) => a.hp - b.hp); return o.includes(p) && p.hp <= 2 ? p : o[0]; };
add('gugu', '古菇', '尝菌人', '法', '042', 3, '这朵能吃。大概。', [
  {id: 'diagnose', n: '诊断', tag: '升级技', d: '升级技，出牌阶段限一次，你可以弃置一张♥牌和一张♠牌（2级改为弃置一张红色牌，3级改为弃置一张牌，4级改为摸一张牌），然后选择一项：\n①视为对一名角色使用一张【敷药】；\n②令一名其他角色获得弃牌堆中的一张【毒菇】。\n当一名角色因【毒菇】失去体力或因你使用的【敷药】弃置【毒菇】后，此技能升一级（至多4级）。',
    badge: p => ['诊断', grade(p) + '级'], say: p => `「诊断」现在是 ${grade(p)} 级，最高 4 级`, async seeBane(G, p) { await this.up(G, p); }, async salved(G, p) { await this.up(G, p); },
    async up(G, p) { if (grade(p) >= 4) return; p.v.grade = grade(p) + 1; G.log(`${G.nm(p)}的「诊断」升到 ${p.v.grade} 级`); await G.note(p, '诊断', `升到 ${p.v.grade} 级`); await G.did(p, `「诊断」升到 ${p.v.grade} 级`, 'help'); },
    act: {why: (G, p) => p.t.diagnose ? USED : ['', '要有一张♥牌和一张♠牌', '没有红色牌', '没有牌可弃'][grade(p)], can: (G, p) => !p.t.diagnose && (grade(p) === 4 || fee(G, p).length > 0),
      async run(G, p) {
        const g = grade(p), hurt = () => G.alive().filter(t => t.hp < t.max && !G.lone(t, p, 'salve') && (t === p || G.can(p, t))), bad = () => G.disc.filter(c => c.k === 'poison');
        if (g < 4) {
          if (!hurt().length && !bad().length && !p.hand.some(c => c.k === 'poison') && !await G.yes(p, '「诊断」：现在没有人受伤，弃牌堆里也没有【毒菇】，弃了牌两项都选不了。仍然发动？', () => false)) return;
          const list = fee(G, p), n = g === 1 ? 2 : 1, cs = await G.chooseCards(p, {title: `「诊断」${g} 级：弃置${['', '一张♥牌和一张♠牌', '一张红色牌', '一张牌'][g]}`, list, kin: g === 1 ? list.map(c => c.s) : undefined, min: n, max: n, opt: true, ai: () => cost(G, p)}); if (cs.length < n) return;
          p.t.diagnose = 1; await G.skill(p, '诊断', `弃置${cs.map(c => G.cn(c)).join('、')}`); await G.discard(p, cs);
        } else { p.t.diagnose = 1; await G.skill(p, '诊断', '摸一张牌'); await G.draw(p, 1); }
        if (!p.alive || G.over) return; const o = []; if (hurt().length) o.push([1, `对一人使用【${KINDS.salve.n}】`]); if (bad().length && any(G, p).length) o.push([2, `令一人获得【${KINDS.poison.n}】`]); if (!o.length) return;
        const w = wounded(G, p, hurt()), k = await G.choose(p, '「诊断」：选择一项', o, () => !bad().length || !any(G, p).length ? 1 : !hurt().length ? 2 : w && (w.hp <= 2 || !G.foes(p, any(G, p)).length) ? 1 : 2);
        if (k === 1) { const t = await G.chooseTarget(p, `「诊断」：对谁使用【${KINDS.salve.n}】？`, hurt(), l => w || l[0]); await G.skill(p, '诊断', `视为使用【${KINDS.salve.n}】`, [t]); await G.tactic(p, null, 'salve', [t]); return; }
        const t = await G.chooseTarget(p, `「诊断」：让谁获得弃牌堆里的【${KINDS.poison.n}】？`, any(G, p), l => G.foes(p, l)[0] || l.slice().sort((a, b) => G.att(p, b) - G.att(p, a))[0]); await G.skill(p, '诊断', `交给${t.n}【${KINDS.poison.n}】`, [t]); if (await G.spared(t, p, '诊断')) return;
        const list = bad(), [c] = await G.chooseCards(p, {title: `「诊断」：把弃牌堆里的哪张【${KINDS.poison.n}】给${t.n}？`, list, min: 1, max: 1, ai: () => [list.find(c => !c.gift) || list[0]]}), i = G.disc.indexOf(c); if (i < 0 || !t.alive) return; G.disc.splice(i, 1); G.give(t, c); G.harm(p, t, .6); G.log(`${G.nm(t)}从弃牌堆获得${G.cn(c)}`); await G.ev('gift', {p, to: t, c}); },
      ai(G, p) {
        const g = grade(p), w = wounded(G, p, G.alive().filter(t => t.hp < t.max && !G.lone(t, p, 'salve') && (t === p || G.can(p, t)))), f = G.disc.some(c => c.k === 'poison') && G.foes(p, any(G, p)).length; if (g === 4) return {score: 93}; if (!w && !f) return null;
        const cs = cost(G, p); if (!cs.length) return null; const v = cs.reduce((a, c) => a + (c.k === 'poison' ? 0 : G.val(p, c)), 0), gain = w ? w.hp <= 1 ? 12 : w === p ? 8 : 6.5 : 6; return v < gain && {score: w && w.hp <= 1 ? 89 : 46}; }}},
  {id: 'malice', n: '恶德', tag: '锁定技', d: '锁定技，当你死亡时，将牌堆中所有【暖汤】替换为等量不可赠予的【毒菇】。',
    async gone(G, p) { let n = 0; G.deck = G.deck.map(c => c.k === 'soup' ? (n++, CD.baned(c)) : c); await G.skill(p, '恶德', `牌堆里的 ${n} 张【${KINDS.soup.n}】变成【${KINDS.poison.n}】`); await G.did(p, `牌堆 ${n} 张暖汤变毒菇`, 'harm'); }}
]);

add('houyuan', '候远', '测距人', '射', '058', 3, '三千一百步。别动。', [
  {id: 'steady', n: '瞄准', tag: '触发', d: '出牌阶段结束时，若你本回合未使用过【突袭】，你可以将角色牌翻面并摸三张牌。你的角色牌背面朝上时，你不能成为【突袭】或锦囊牌的唯一目标。',
    lone: true, onHitUse(G, p) { p.t.shot = 1; return 0; },
    async playEnd(G, p) { if (p.t.shot || !await G.yes(p, `「瞄准」：角色牌${p.stun ? '翻回正面' : '翻面'}并摸三张牌？`, () => true)) return; await G.skill(p, '瞄准', '翻面，摸三张牌'); await G.turnOver(p); await G.draw(p, 3); },
    /* 电脑：只有一下就能打倒人时才用突袭，否则留着等翻面。只剩一个从不出牌的对手时，「狂风」等不到机会，翻面只会互相耗着，就照常打 */
    holdHit: (G, p) => !p.t.shot && !(G.alive().length === 2 && G.any(G.others(p)[0], 'noPlay')) && !G.foes(p, near(G, p)).some(t => t.hp + t.shield <= 1)},
  {id: 'gust', keep: ['seePlayEnd', 'seeDie'], n: '狂风', tag: '触发', d: '其他角色的出牌阶段开始时，你可以将一张手牌扣置于角色牌上，称为“弹”。当其于此阶段使用第一张非转化的牌时，你展示“弹”并将其置入弃牌堆，依次执行以下符合条件的效果：\n①若“弹”与此牌花色相同，你对其造成1点伤害并摸一张牌；\n②若“弹”与此牌点数之差的绝对值不大于2，你复原角色牌并摸两张牌。\n此阶段结束时，你将剩余的“弹”置入弃牌堆。',
    badge: p => p.v.shell ? ['弹', 1] : null, say: p => '「狂风」扣着的“弹”：当前回合的角色这个阶段使用第一张非转化的牌时展示，花色相同或点数接近就生效', stash: p => ['弹', p.v.shell ? [p.v.shell] : []],
    async seePlay(G, p, q) {
      if (q === p || !q.alive || p.v.shell || !p.hand.length) return; const a = G.att(p, q), mid = c => Math.min(13, c.h + 2) - Math.max(1, c.h - 2); // 有几种点数在 2 以内
      const [c] = await G.chooseCards(p, {title: `「狂风」：${q.n}的出牌阶段，扣置一张手牌作为“弹”？${p.stun ? '点数相差 2 以内就能翻回正面。' : ''}`, list: p.hand, min: 1, max: 1, opt: true, ai: () => {
        if (a <= -.8 && (!p.stun || q.hp <= 1)) return []; const l = p.hand.filter(c => c.k !== 'soup' || p.hp >= p.max).sort((a, b) => mid(b) * .8 - G.val(p, b) - mid(a) * .8 + G.val(p, a)), c = l[0]; return c && (p.stun || p.hand.length > 1 && G.val(p, c) < 5) ? [c] : []; }});
      if (!c) return; await G.take(p, c, true); p.v.shell = c; await G.skill(p, '狂风', '扣置一张“弹”', [q]); await G.did(p, '扣 1 张“弹”', 'gold'); },
    async fire(G, p, q, s, h) {
      const c = p.v.shell; p.v.shell = null; G.disc.push(c); await G.ev('show', {p, c}); G.log(`${G.nm(p)}展示“弹”${G.cn(c)}`); const same = c.s === s, close = Math.abs(c.h - h) <= 2; if (!same && !close) { await G.note(p, '狂风', '没打中', [q], c); await G.did(q, '没打中', 'gold'); return; }
      if (same) { await G.skill(p, '狂风', '花色相同，造成 1 点伤害', [q]); await G.damage(q, 1, p); await G.draw(p, 1); if (!p.alive || G.over) return; }
      if (close) { await G.skill(p, '狂风', '点数相近，复原角色牌，摸两张牌'); if (p.link) { p.link = false; await G.ev('mark', {p}); } if (p.stun) await G.turnOver(p); await G.draw(p, 2); } },
    /* 转化的牌（一张或几张当别的牌用）和“视为使用”的牌都不算，“弹”继续留着等第一张正常的牌 */
    async seeUse(G, p, q, c, k, resp, all, conv) { if (p.v.shell && q !== p && G.cur === q && G.ph === 'play' && !resp && !conv) await this.fire(G, p, q, c.s, c.h); },
    drop(G, p) { if (p.v.shell) { G.disc.push(p.v.shell); p.v.shell = null; } }, seePlayEnd(G, p) { this.drop(G, p); }, seeDie(G, p, t) { if (t === G.cur) this.drop(G, p); }}
]);

/* “灵”：扣在别人身上的牌，p.m.spirit */
mark('spirit', {tag: v => '灵 ' + v.length, say: v => `「独立」扣着的 ${v.length} 张“灵”：受到伤害时可以弃掉来减伤`});
const spirits = G => G.ps.filter(q => q.alive && q.m.spirit?.length);
const wipe = async G => { for (const q of spirits(G)) { G.log(`${G.nm(q)}的 ${q.m.spirit.length} 张“灵”进入弃牌堆：${q.m.spirit.map(c => G.cn(c)).join('、')}`); G.disc.push(...q.m.spirit); const n = q.m.spirit.length; q.m.spirit = null; await G.did(q, `弃 ${n} 张“灵”`, 'harm'); await G.ev('mark', {p: q}); } };
add('sufu', '苏扶', '搭肩人', '辅', '041', 2, '走吧，我搭着你呢。', [
  {id: 'fawn', n: '鹿灵', tag: '转换技', d: '转换技，阳：当你成为普通锦囊牌的目标时，你可以取消之并摸一张牌；阴：出牌阶段，你可以从弃牌堆中获得一张装备牌。',
    own: true,
    async evade(G, p, src, what) { if (p.v.fawn || KINDS[what]?.type !== 't') return; const K = KINDS[what];
      if (!await G.yes(p, `「鹿灵」：${src === p ? '你' : src.n}的【${K.n}】以你为目标，取消并摸一张牌？`, () => { const good = /dig|lantern|market|salve/.test(what), help = /snatch|toss/.test(what) && p.judge.length && G.att(p, src) <= -.8; G.hint(good || help ? '这张牌对自己有利，不取消' : '这张牌对自己不利，取消还能摸牌'); return !good && !help; })) return;
      p.v.fawn = 1; await G.skill(p, '鹿灵', `取消【${K.n}】，转为阴`); await G.did(p, '不再是目标', 'help'); await G.draw(p, 1); return true; },
    act: {why: (G, p) => p.v.fawn ? '弃牌堆里没有装备牌' : '现在是阳：成为普通锦囊牌的目标时才能发动', can: (G, p) => !!p.v.fawn && G.disc.some(c => KINDS[c.k].type === 'e'),
      async run(G, p) { const [c] = await G.chooseCards(p, {title: '「鹿灵」：从弃牌堆获得一张装备牌', list: G.disc.filter(c => KINDS[c.k].type === 'e'), min: 1, max: 1, ai: () => { const v = c => CD.EQV[c.k] - (p.eq[KINDS[c.k].slot] ? 1.5 : 0) + (KINDS[c.k].slot === 'a' ? .8 : 0); return [G.disc.filter(c => KINDS[c.k].type === 'e').sort((a, b) => v(b) - v(a))[0]]; }}); const i = G.disc.indexOf(c); if (i < 0) return;
        G.disc.splice(i, 1); p.v.fawn = 0; G.give(p, c); await G.skill(p, '鹿灵', `从弃牌堆获得${G.cn(c)}，转为阳`); await G.got(p, 1); },
      ai: () => ({score: 91})}, badge: p => ['鹿灵', p.v.fawn ? '阴' : '阳'], say: p => p.v.fawn ? '「鹿灵」现在是阴：出牌阶段可以从弃牌堆拿一张装备牌' : '「鹿灵」现在是阳：成为普通锦囊牌的目标时，可以取消并摸一张牌'},
  {id: 'ward', n: '独立', tag: '触发', d: '出牌阶段结束时，你可以将一至两张牌扣置于一名其他角色的角色牌上，称为“灵”。场上有“灵”时，你不能成为【突袭】的目标。当角色牌上有“灵”的角色受到伤害时，其可以将任意张“灵”置入弃牌堆，令此伤害减少等量的值。你的回合开始时，将所有“灵”置入弃牌堆。',
    async playEnd(G, p) { const l = G.others(p), all = G.cards(p); if (!l.length || !all.length) return;
      const cs = await G.chooseCards(p, {title: '「独立」：选一至两张牌，扣置到一名其他角色的角色牌上', list: all, min: 1, max: 2, opt: true, ai: () => { const x = G.cheap(p, p.hand.length ? p.hand : all); return x.slice(0, 2); }}); if (!cs.length) return;
      const t = await G.chooseTarget(p, `「独立」：把 ${cs.length} 张牌扣置给谁？其受到伤害时可以弃掉来减伤`, l, l => { const f = G.pals(p).filter(t => l.includes(t)); return f[0] || l.slice().sort((a, b) => G.att(p, a) - G.att(p, b))[0]; }); if (!t || await G.spared(t, p, '独立')) return;
      for (const c of cs) await G.take(p, c, true); (t.m.spirit ||= []).push(...cs); G.help(p, t, .6); await G.skill(p, '独立', `把 ${cs.length} 张牌扣置给${t.n}，称为“灵”`, [t]); await G.did(t, `扣 ${cs.length} 张“灵”`, 'help'); await G.ev('mark', {p: t}); },
    shut: (G, p, src, k) => k === 'hit' && spirits(G).length > 0,
    async seeHurt(G, p, t, n) { const l = t.m.spirit; if (!l?.length) return 0;
      const m = Math.min(n, l.length), x = await G.choose(t, `「独立」：你将受到 ${n} 点伤害，弃掉几张“灵”？（共 ${l.length} 张）`, Array.from({length: m}, (_, i) => [i + 1, `弃 ${i + 1} 张，伤害 -${i + 1}`]), () => { const keep = G.att(t, p) <= -.8 && t.hp + t.shield - n >= 2 && p.hp <= 1; G.hint(keep ? `${p.n}更危险，把“灵”留着护住其` : '用“灵”减伤'); return keep ? null : m; }, true); if (!x) return 0;
      const out = l.splice(0, x); if (!l.length) t.m.spirit = null; G.disc.push(...out); G.log(`${G.nm(t)}弃掉“灵”：${out.map(c => G.cn(c)).join('、')}`); await G.skill(p, '独立', `${t.n}弃 ${x} 张“灵”，伤害 -${x}`, [t]); await G.did(t, `弃 ${x} 张“灵”，伤害 −${x}`, 'help'); return x; },
    turnStart: G => wipe(G), gone: G => wipe(G)},
  {id: 'zephyr', n: '风飒', tag: '触发', d: '其他角色的回合开始时，若场上有“灵”，你可以将所有“灵”置入弃牌堆，然后摸等量的牌。',
    async seeStart(G, p, q) { const n = spirits(G).reduce((a, t) => a + t.m.spirit.length, 0); if (q === p || !n || !await G.yes(p, `「风飒」：${q.n}的回合开始，弃掉场上 ${n} 张“灵”，摸 ${n} 张牌？`, () => { /* 护到最后一个会行动的人再换牌 */ const l = G.others(p).filter(t => !t.stun); const last = l[l.length - 1] === q; G.hint(last ? '再不换，自己的回合开始时“灵”就白弃了' : '后面还有人行动，先留着“灵”护身'); return last; })) return;
      await G.skill(p, '风飒', `弃掉 ${n} 张“灵”，摸 ${n} 张牌`); await wipe(G); await G.draw(p, n); }}
], {sex: 'f'});

/* 「贯穿」能当突袭的牌：1 级只能用基本牌，2 级什么牌都行，装备也算 */
const pikes = (G, p) => p.v.lance === 2 ? G.cards(p) : p.hand.filter(c => KINDS[c.k].type === 'b');
add('fuzai', '傅再', '年年赶考的人', '刺', '060', 2, '没完呢，我再来一回。', [
  {id: 'lance', n: '贯穿', tag: '升级技', d: '升级技，出牌阶段限一次。\n1级：你可以将一张基本牌当【突袭】使用。当你使用的普通锦囊牌结算结束后，重置此技能的发动次数。\n2级：你可以将一张牌当【突袭】使用。当你使用的非基本牌结算结束后，重置此技能的发动次数。\n以此法使用的【突袭】不计入使用次数。',
    act: {hit: true, why: (G, p) => p.t.lance ? `已经用过，${p.v.lance === 2 ? '再使用一张非基本牌' : '再使用一张普通锦囊牌'}就能重置` : p.v.lance === 2 ? '没有牌' : '没有基本牌', can: (G, p) => !p.t.lance && !G.gag(p) && pikes(G, p).length > 0,
      /* 2 级有装备时先选目标，再从手牌和装备里一起选牌 */
      cards: {min: (G, p) => p.v.lance === 2 && G.eqs(p).length ? 0 : 1, max: (G, p) => p.v.lance === 2 && G.eqs(p).length ? 0 : 1, f: (G, p, c) => pikes(G, p).includes(c)}, targets: {min: 1, max: (G, p) => 1 + G.sum(p, 'hitTargets'), f: (G, p, t) => t !== p && G.can(p, t) && (G.boundless(p) || G.inR(p, t))},
      async run(G, p, cs, ts) { let c = cs[0];
        if (!c) { /* 拿来当突袭的武器、信物就不算数了，够不着的不让选 */ const l = pikes(G, p).filter(c => { const s = KINDS[c.k].slot; if (!s || p.eq[s] !== c) return true; p.eq[s] = null; const ok = G.boundless(p) || ts.every(t => G.inR(p, t)); p.eq[s] = c; return ok; });
          [c] = await G.chooseCards(p, {title: '「贯穿」：选一张牌当【突袭】使用', list: l, min: 1, max: 1, opt: true, ai: () => G.cheap(p, l.filter(c => c.k !== 'poison' && (p.hand.includes(c) || l.length < 3))).slice(0, 1)}); if (!c) return; }
        p.t.lance = 1; await G.skill(p, '贯穿', `${G.cn(c)}当【突袭】`, ts); await G.use(p, c, ts, {as: 'hit', conv: true, free: true}); },
      ai(G, p) { const lv = p.v.lance === 2, hits = p.hand.filter(c => c.k === 'hit'), spare = hits.length > 1 || (p.t.hits || 0) >= G.hitLimit(p), keep = c => c.k === 'poison' || c.k === 'soup' && p.hp <= 2 || c.k === 'dodge' && p.hp <= 1 && p.hand.length > 2, l = G.cheap(p, p.hand.filter(c => pikes(G, p).includes(c) && !keep(c)));
        const c = (spare && hits.find(c => prey(G, p, near(G, p), c).length)) || l.find(c => (c.k !== 'hit' || spare) && G.val(p, c) < 7 && prey(G, p, near(G, p), c).length), t = c && prey(G, p, near(G, p), c)[0]; if (!t) return null;
        const again = p.hand.some(x => x !== c && (lv ? KINDS[x.k].type !== 'b' : KINDS[x.k].type === 't') && G.usable(p, x)); return {score: again ? 96 : 56, cards: lv && G.eqs(p).length ? [] : [c], targets: [t]}; }},
    async used(G, p, c, k) { const y = KINDS[k].type; if (p.t.lance && (p.v.lance === 2 ? y !== 'b' : y === 't')) { p.t.lance = 0; await G.note(p, '贯穿', '次数重置'); await G.did(p, '可以再发动', 'help'); } }, badge: p => ['贯穿', (p.v.lance || 1) + ' 级'], say: p => `「贯穿」现在是 ${p.v.lance || 1} 级，最高 2 级`},
  {id: 'godhood', quest: 'zeal', n: '真神', tag: '使命技', d: '使命技，当你使用的【突袭】造成伤害后，你可以摸一张牌。\n成功：你的回合结束时，若你本回合使用过至少三张【突袭】，且其中至少两张对同一名角色造成过伤害，你将体力回复至体力上限，令〖贯穿〗升一级。\n失败：当你进入濒死状态时，你回复1点体力。当你脱离此次濒死状态后，你将角色牌翻至背面并获得〖敬畏〗。',
    onHitUse(G, p) { p.t.shots = (p.t.shots || 0) + 1; return 0; },
    async onHit(G, p, t) { const m = p.t.wounds ||= {}; m[t.i] = (m[t.i] || 0) + 1; if (p.v.zeal || !await G.yes(p, '「真神」：【突袭】造成了伤害，摸一张牌？', () => true)) return; await G.skill(p, '真神', '摸一张牌'); await G.draw(p, 1); },
    async turnEnd(G, p, q) { if (q !== p || p.v.zeal || (p.t.shots || 0) < 3 || !Object.values(p.t.wounds || {}).some(n => n >= 2)) return; p.v.zeal = 'won'; p.v.lance = 2; await G.skill(p, '真神', '使命成功，体力回满，「贯穿」升到 2 级', [], 'won'); await G.did(p, '「贯穿」升到 2 级', 'help'); await G.heal(p, p.max - p.hp); },
    async onDying(G, p) { if (p.v.zeal) return; p.v.zeal = 'lost'; p.v.fallen = 1; await G.skill(p, '真神', '使命失败，回复 1 点体力', [], 'lost'); await G.heal(p, 1); },
    async revived(G, p) { if (!p.v.fallen) return; p.v.fallen = 0; p.v.awe = 1; await G.skill(p, '真神', '翻至背面，获得「敬畏」'); await G.did(p, '得「敬畏」', 'help'); if (!p.stun) await G.turnOver(p); }},
  {id: 'awe', n: '敬畏', tag: '衍生技', d: '锁定技，你不能使用或打出牌，不能成为其他角色使用牌的目标，且防止你受到的所有伤害。其他角色的回合开始时，你观看其一张手牌。准备阶段，你失去此技能，将体力回复至体力上限并摸三张牌。',
    shut: (G, p) => !!p.v.awe, gag: (G, p) => !!p.v.awe,
    async prevent(G, p, n) { if (!p.v.awe) return; await G.note(p, '敬畏', '防止伤害'); G.log(`${G.nm(p)}的「敬畏」防止了 ${n} 点伤害`); return true; },
    async seeStart(G, p, q) { if (!p.v.awe || q === p || !q.hand.length) return; const c = q.hand[G.R() * q.hand.length | 0]; await G.skill(p, '敬畏', `观看${q.n}的一张手牌`, [q]); await G.did(q, '被看 1 张手牌', 'harm', true); await G.ask(p, {t: 'option', title: `「敬畏」：${q.n}的手牌里有${G.cn(c)}`, opts: [[1, '知道了']], opt: false, ai: () => 1, none: 1}); },
    async prep(G, p) { if (!p.v.awe) return; p.v.awe = 0; await G.skill(p, '敬畏', '失去此技能，体力回满，摸三张牌'); await G.did(p, '失去「敬畏」', 'gold'); await G.heal(p, p.max - p.hp); await G.draw(p, 3); }, badge: p => p.v.awe ? ['敬畏', '免伤'] : null, say: p => '「敬畏」：不能用牌，不会成为别人用牌的目标，防止受到的所有伤害，到自己的准备阶段为止'}
], {max: 4, sex: 'f'});

/* “伞”：在自己身上是 p.v.brolly，移到别人身上是 t.m.brolly = {c, p} */
mark('brolly', {tag: () => '伞', say: () => '「晚云」移来的“伞”，扣着：回合结束后被「霜叶」收走'});
const brolly = G => G.ps.some(q => q.v.brolly || q.m.brolly);
add('yinxuan', '尹旋', '抛帽卖艺人', '射', '012', 3, '帽子先去，我随后到。', [
  {id: 'parasol', n: '离伞', tag: '主动', d: '出牌阶段限一次，若场上没有“伞”，你可以将一张手牌扣置于你的角色牌上，称为“伞”（仅你可观看）。若你的角色牌上有“伞”，你计算与其他角色的距离-1，其他角色计算与你的距离+1。',
    act: {why: (G, p) => p.t.parasol ? '本阶段已经用过' : brolly(G) ? '场上已经有“伞”' : NOCARD, can: (G, p) => !p.t.parasol && p.hand.length > 0 && !brolly(G), cards: {min: 1, max: 1, f: () => true},
      async run(G, p, cs) { p.t.parasol = 1; await G.take(p, cs[0], true); p.v.brolly = cs[0]; await G.skill(p, '离伞', '扣下一张手牌作“伞”'); await G.did(p, '扣 1 张“伞”', 'gold'); await G.ev('mark', {p}); },
      /* ♣最适合当“伞”，「晚云」能拿它代替判定牌 */
      ai(G, p) { const v = c => c.k === 'poison' ? 0 : G.val(p, c) - (c.s === 3 ? 1.5 : 0), c = p.hand.slice().sort((a, b) => v(a) - v(b))[0]; return c && v(c) < 6 && {score: 62, cards: [c]}; }},
    near: (G, p) => p.v.brolly ? 1 : 0, far: (G, p) => p.v.brolly ? 1 : 0, badge: p => p.v.brolly ? ['伞', '距离±1'] : null, say: p => '一张扣着的“伞”：自己计算与别人的距离 -1，别人计算与自己的距离 +1', stash: p => ['伞', p.v.brolly ? [p.v.brolly] : [], false],
    async gone(G) { for (const q of G.ps) if (q.m.brolly) { G.disc.push(q.m.brolly.c); q.m.brolly = null; await G.ev('mark', {p: q}); } }},
  {id: 'dusk', n: '晚云', tag: '触发', d: '当你攻击范围内的一名其他角色成为【突袭】或锦囊牌的目标时，你可以将你角色牌上的“伞”移至其角色牌上，然后进行判定，若结果为♣，取消之。此判定牌生效前，你可以用“伞”代替之。',
    async seeAim(G, p, t, src, what) { const K = KINDS[what], c = p.v.brolly; if (!c || t === p || !K || !(what === 'hit' || /[td]/.test(K.type)) || !G.inR(p, t)) return;
      const a = G.att(p, t), good = /dig|lantern|market|salve/.test(what), want = good ? a >= .8 : a <= -.8;
      if (!await G.yes(p, `「晚云」：${src === p ? '你' : src.n}的【${K.n}】指向${t.n}。把“伞”${G.cn(c)}移过去并判定，♣就取消？`, () => { const go = want; G.hint(want ? '想替其取消' : go ? '取消不取消都行，图的是其回合结束后的额外出牌阶段' : '不想取消自己的牌'); return go; })) return;
      p.v.brolly = null; t.m.brolly = {c, p}; await G.skill(p, '晚云', `把“伞”移给${t.n}，进行判定`, [t]); await G.did(t, '放上“伞”'); await G.ev('mark', {p: t}); p.t.dusk = {t, want}; const f = await G.flip(p, '晚云'); delete p.t.dusk; if (G.over) return; if (f.s !== 3) { await G.did(p, '没有效果'); return; } G.log(`「晚云」取消了对${G.nm(t)}的【${K.n}】`); await G.ev('block', {p: t}); return true; },
    async rejudge(G, p, q, c, why) { const d = p.t.dusk, u = d?.t.m.brolly; if (why !== '晚云' || q !== p || !u || !await G.yes(p, `「晚云」：判定牌是${G.cn(c)}，用“伞”${G.cn(u.c)}代替？`, () => (c.s !== 3) === (u.c.s === 3) && (u.c.s === 3) === d.want && (d.t.hp <= 2 || G.cur === d.t && !d.want))) return; d.t.m.brolly = null; await G.did(d.t, '“伞”拿去改判'); await G.ev('mark', {p: d.t}); return u.c; }},
  {id: 'maple', n: '霜叶', tag: '触发', d: '一名角色的回合结束后，若其角色牌上有“伞”，你将之置入弃牌堆并摸一张牌，然后执行一个额外的出牌阶段。此阶段内，你与其他角色间的距离以该角色的座次计算。',
    async seeOut(G, p, q) { const c = q === p ? p.v.brolly : q.m.brolly?.c; if (!c) return; if (q === p) p.v.brolly = null; else q.m.brolly = null; G.disc.push(c); await G.skill(p, '霜叶', `收走${q === p ? '自己' : q.n}的“伞”${G.cn(c)}，摸一张牌，执行额外的出牌阶段`, q === p ? [] : [q]); await G.did(q, '“伞”收走'); await G.ev('mark', {p: q}); await G.draw(p, 1); await G.did(p, '额外出牌阶段', 'help'); await G.extraPlay(p, q); }}
], {sex: 'f'});

mark('roar', {bad: true, tag: () => '咆哮', say: () => '「咆哮」：本阶段首次造成的伤害 -1'});
add('ouhe', '欧嗬', '号子头', '辅', '028', 4, '嘿哟！跟我一道，嘿哟！', [
  {id: 'brawn', n: '强力', tag: '触发', d: '每轮限一次，当你或一名体力值不大于你的其他角色受到牌造成的伤害时，你可以弃置一张与此牌类别相同的牌，令此伤害-1。',
    async seeHurt(G, p, t, n, src, o) { if (p.r.brawn || !o.kind || t.veil || t !== p && t.hp > p.hp) return 0; const y = k => KINDS[k].type === 'd' ? 't' : KINDS[k].type, k = y(o.kind);
      const c = await G.respond(p, `「强力」：${t === p ? '你' : t.n}将受到【${KINDS[o.kind].n}】的 ${n} 点伤害，弃一张${{b: '基本', t: '锦囊', e: '装备'}[k]}牌，令伤害 -1？`, c => y(c.k) === k, l => { const x = G.cheap(p, l.filter(c => c.k !== 'poison'))[0], a = G.att(p, t); return x && (t === p ? p.hp <= n || G.val(p, x) < 6.5 : a <= -.8 && (t.hp <= n + 1 || G.val(p, x) < 5)) ? x : null; }); if (!c) return 0;
      p.r.brawn = 1; if (t !== p) G.help(p, t, .7); await G.skill(p, '强力', '伤害 -1', t === p ? [] : [t]); await G.discard(p, [c]); await G.did(t, '伤害 −1', 'help'); return 1; }},
  {id: 'roar', keep: ['roared'], n: '咆哮', tag: '触发', d: '其他角色的出牌阶段开始时，你可以交给其一张牌，令其本阶段首次造成的伤害-1。若你以此法减少了你以外的角色受到的伤害，你摸两张牌。',
    async seePlay(G, p, q) { if (q === p || !q.alive) return; const l = G.cards(p); const [c] = await G.chooseCards(p, {title: `「咆哮」：${q.n}的出牌阶段开始，交给其一张牌，令其本阶段首次造成的伤害 -1？`, list: l, min: 1, max: 1, opt: true, ai: () => { const x = G.cheap(p, p.hand)[0], foe = G.att(p, q) >= .8; G.hint(foe ? `${q.n}多半要打人，给张不值钱的牌` : `不把${q.n}当敌人，不给`); return foe && x && q.hand.length >= 3 && p.hand.length >= 2 && G.val(p, x) < 5 ? [x] : []; }}); if (!c || await G.spared(q, p, '咆哮')) return;
      await G.steal(q, p, c); q.m.roar = p; await G.skill(p, '咆哮', `交给${q.n}一张牌，其首次造成的伤害 -1`, [q]); await G.ev('move', {from: p, to: q, n: 1, gift: true}); await G.did(q, '首次伤害 −1', 'harm'); await G.ev('mark', {p: q}); },
    async roared(G, p, src, t) { if (t === p) return; await G.skill(p, '咆哮', `替${t.n}减伤，摸两张牌`, [t]); await G.draw(p, 2); }}
]);

/* 电脑拿哪张去弃：手牌超过上限时放宽一点，留住暖汤和闪身 */
const dregs = (G, p) => G.cheap(p, p.hand.filter(c => c.k !== 'poison' && !p.t.dug?.includes(c.s))).filter(c => G.val(p, c) < (p.hand.length > G.handLimit(p) ? 6.8 : 3.4))[0];
/* 「湮灭」亮出的牌能不能对 t 使用。突袭照常占用次数，次数用完就不能用；距离照算 */
const dredged = (G, p, c, t) => { const k = c.k, K = KINDS[k]; if (/^(poison|dodge|clear)$/.test(k) || G.gag(p) || !p.alive) return false; if (K.type === 'e') return t === p && !p.ban[K.slot]; if (k === 'soup') return t === p && p.hp < p.max; if (k === 'edge') return t === p && !p.t.edge; if (k === 'hit' && (p.t.hits || 0) >= G.hitLimit(p)) return false; return G.spec(p, c, k).list.includes(t); };
add('dinggou', '丁钩', '水巷钩手', '辅', '059', 4, '别动，钩住了。', [
  {id: 'dredge', n: '湮灭', tag: '主动', d: '出牌阶段，你可以弃置一张花色与本阶段以此法弃置的牌均不同的牌，然后选择一项：\n①选择一名角色，亮出牌堆底的一张牌，若你可以对其使用此牌，则你对其使用之，否则将此牌置入弃牌堆。\n②选择一名其他角色为目标并进行判定，若结果为♣，你视为对目标角色使用一张无距离限制的【突袭】，此【突袭】不计入使用次数；若结果为♠，你可以指定除你和目标角色外的一名角色，其可以对目标角色使用一张无距离限制的【突袭】。若判定牌与以此法弃置的牌花色相同，你获得之。',
    act: {why: (G, p) => G.cards(p).length ? '剩下的牌，花色本阶段都弃过了' : '没有牌可以弃', can: (G, p) => G.cards(p).some(c => !p.t.dug?.includes(c.s)),
      async run(G, p) { const [c] = await G.chooseCards(p, {title: '「湮灭」：弃置一张牌，花色要和本阶段弃过的不同', list: G.cards(p).filter(c => !p.t.dug?.includes(c.s)), min: 1, max: 1, opt: true, ai: () => { const x = dregs(G, p); return x ? [x] : []; }}); if (!c) return;
        (p.t.dug ||= []).push(c.s); await G.skill(p, '湮灭', `弃置${G.cn(c)}`); await G.discard(p, [c]); if (!p.alive || G.over) return;
        const f = () => prey(G, p, near(G, p))[0], k = G.others(p).length ? await G.choose(p, '「湮灭」：选择一项', [[1, '选一人，亮出牌堆底的牌，能用就对其使用'], [2, '选另一人判定：♣视为【突袭】，♠别人可出【突袭】']], () => f() || !G.foes(p, any(G, p)).length ? 1 : 2) : 1;
        if (k === 1) { const l = G.alive().filter(t => t === p || G.can(p, t)), t = await G.chooseTarget(p, '「湮灭」：选择一名角色，亮出牌堆底的牌', l, () => f() || p); if (await G.spared(t, p, '湮灭') || !G.need(1)) return;
          const x = G.low(), ok = dredged(G, p, x, t); await G.skill(p, '湮灭', `亮出牌堆底的${G.cn(x)}，${ok ? `对${t === p ? '自己' : t.n}使用` : '不能使用，进入弃牌堆'}`, t === p ? [] : [t]); await G.ev('show', {p, c: x}); if (ok) await G.use(p, x, [t], {free: x.k !== 'hit'}); else { G.disc.push(x); await G.did(t, '不能使用'); } return; }
        const l = any(G, p), t = await G.chooseTarget(p, '「湮灭」：选择一名其他角色为目标，进行判定', l, l => G.foes(p, l.filter(t => G.soft(p, t)))[0] || G.foes(p, l)[0] || l[0]); if (!t || await G.spared(t, p, '湮灭')) return; await G.skill(p, '湮灭', `以${t.n}为目标判定`, [t]);
        const r = await G.flip(p, '湮灭'); if (G.over) return; const i = r.s === c.s ? G.disc.indexOf(r) : -1; if (i >= 0) { G.disc.splice(i, 1); p.v.haul = r; } // 先拿在一边，免得中途洗回牌堆
        if (r.s === 3 && t.alive) { G.log(`${G.nm(p)}视为对${G.nm(t)}使用【突袭】`); await G.attack(p, [t], {far: true}); }
        else if (r.s === 2 && t.alive) { const l = G.others(p).filter(q => q !== t && !G.gag(q) && !G.lone(t, q)), q = await G.chooseTarget(p, `「湮灭」：判定为♠，让谁可以对${t.n}使用一张【突袭】？`, l, l => l.filter(q => G.att(p, q) <= -.8 && q.hand.length).sort((a, b) => b.hand.length - a.hand.length)[0] || l.slice().sort((a, b) => G.att(p, a) - G.att(p, b))[0], true);
          if (q && !await G.spared(q, p, '湮灭')) { const h = await G.respond(q, `${p.n}的「湮灭」：对${t.n}使用一张【突袭】？`, x => G.isHit(q, x), l => { const o = l.filter(x => G.soft(q, t, x.nat) && lands(q, t, x)); return G.att(q, t) >= .8 && o.length ? G.cheap(q, o)[0] : null; }); if (h) { await G.sayHit(q, h); await G.use(q, h, [t], {as: 'hit', free: true, far: true}); } else await G.conjureHit(q, [t], `${p.n}的「湮灭」：对${t.n}使用一张【突袭】？`, {far: true}); } }
        const got = p.v.haul; if (!got && r.s < 2) await G.did(p, '没有效果'); if (got) { p.v.haul = null; if (p.alive) { G.give(p, got); G.log(`花色相同，${G.nm(p)}获得${G.cn(got)}`); await G.got(p, 1); } else G.disc.push(got); } },
      ai(G, p) { const c = dregs(G, p); return c && G.foes(p, any(G, p)).length && {score: 11}; }}},
  {id: 'verdict', n: '制裁', tag: '锁定技', d: '锁定技，你死亡时，你对所有与你距离1以内的角色各造成1点伤害。',
    async gone(G, p) { const l = G.alive().filter(t => G.dist(t, p) <= 1); if (!l.length) return; await G.skill(p, '制裁', '距离 1 以内的角色各受到 1 点伤害', l); for (const t of await G.hitBy(l, p, '制裁')) if (!G.over) await G.damage(t, 1, p, {wide: true}); }}
]);

/* 燕急「天翔」：所有手牌放到牌堆顶，换一张视为使用或打出的基本牌。p.v.ph.soar 记本阶段用没用过 */
const canSoar = (G, p) => !p.v.ph?.soar && p.hand.length > 0 && !G.gag(p);
const natOf = k => /^hit[FT]$/.test(k) ? k[3] : null, hitName = k => (natOf(k) ? CD.NAT[natOf(k)] : '') + '突袭', HITS = ['hit', 'hitF', 'hitT'], ANY = {nat: 'F', s: 0};
const plusSoup = (G, p) => 1 + (G.has(p, 'dragoncry') && p.hp === 1 ? 1 : 0);
/* 出牌阶段能视为使用哪些：[[牌的代号, 能选的目标, 最多几个]]。【突袭】照常占次数、算距离 */
const soarKinds = (G, p) => { const o = [], sp = (p.t.hits || 0) < G.hitLimit(p) ? G.spec(p, null, 'hit') : null; if (sp?.list.length) o.push(...HITS.map(k => [k, sp.list, sp.max])); if (p.hp < p.max) o.push(['soup']); if (!p.t.edge) o.push(['edge']); return o; };
/* 电脑：接下来轮到谁从牌堆摸牌 */
const nextUp = (G, p) => G.cur?.alive && /^(start|judge)$/.test(G.ph) ? G.cur : G.others(G.cur?.alive ? G.cur : p)[0] || p;
/* 电脑：牌怎么排，前面的在最上面。命中时先给目标一张不是闪身的差牌；姜酒后要翻三张，突袭放上面；其余看下一个摸牌的是谁 */
function soarOrder(G, p, k) {
  const l = G.cheap(p, p.hand), q = nextUp(G, p), out = q === p || G.att(p, q) <= -.8 ? l.slice().reverse() : l;
  const first = k === 'hit' && p.hp <= 3 ? l.filter(c => c.k !== 'dodge' && c.k !== 'poison').slice(0, 1) : k === 'edge' && p.hp <= 2 ? l.filter(c => c.k === 'hit').slice(0, 3) : []; return [...first, ...out.filter(c => !first.includes(c))];
}
/* 电脑：放走这些手牌亏多少。超过手牌上限的反正要弃；下一个摸牌的是自己，最上面两张拿得回来 */
const soarCost = (G, p, keep = 99) => p.hand.map(c => Math.max(0, G.val(p, c))).sort((a, b) => b - a).slice(0, keep).slice(nextUp(G, p) === p ? 2 : 0).reduce((a, x) => a + x, 0);
/* 电脑：出牌阶段最划算的一种用法，返回 {k, ts, score} */
function soarPlan(G, p) {
  if (!canSoar(G, p)) return null; const o = soarKinds(G, p), has = k => o.some(x => x[0] === k), cost = soarCost(G, p, G.handLimit(p)), l = [], t = has('hit') ? prey(G, p, near(G, p), ANY)[0] : null, own = p.hand.filter(c => c.k === 'hit').length;
  if (t) l.push([(p.hp <= 3 ? 9 : 6) + (t.hp + t.shield <= 1 ? 4 : 0) - cost, CD.armor(t) === 'cape' || !G.soft(p, t, null) ? 'hitF' : 'hit', [t], 21]);
  if (has('soup')) l.push([(p.hp === 1 ? 20 : 11) - cost, 'soup', [], 21]);
  if (has('edge') && p.hp <= 2 && own && t) l.push([8 + Math.min(3, own) * 4 - cost, 'edge', [], 57]); /* 姜酒翻回自己的突袭，再打一张加伤的 */
  const b = l.sort((a, b) => b[0] - a[0])[0]; return b && b[0] > 0 ? {k: b[1], ts: b[2], score: b[3]} : null;
}
/* 付代价：所有手牌按选好的顺序放到牌堆顶 */
async function soar(G, p, k, how, ts) {
  const l = p.hand.slice(), n = l.length, base = natOf(k) ? 'hit' : k, up = n > 1 ? await G.chooseCards(p, {title: `「天翔」：${n} 张手牌放到牌堆顶。想调整顺序就依次点，先点的在最上面，没点的按原来的顺序排在后面`, list: l, min: 1, max: n, opt: true, order: true, reorder: true, ai: () => soarOrder(G, p, base)}) : [], all = [...up, ...l.filter(c => !up.includes(c))];
  (p.v.ph ||= {}).soar = 1; for (const c of all) await G.take(p, c, true); G.deck.push(...all.slice().reverse()); p.t.known = [...all, ...(p.t.known || [])]; /* 困难档电脑记得自己放了什么 */
  await G.skill(p, '天翔', `${n} 张手牌放到牌堆顶，视为${how}【${natOf(k) ? hitName(k) : KINDS[base].n}】`, ts); await G.did(p, `${n} 张手牌放到牌堆顶`);
}
add('yanji', '燕急', '抢险队长', '战', '061', 4, '人还在里面，我去。', [
  {id: 'soar', n: '天翔', tag: '主动', d: '每阶段限一次，你可以将所有手牌（至少一张）以任意顺序置于牌堆顶，视为使用或打出一张基本牌。',
    act: {why: (G, p) => p.v.ph?.soar ? '本阶段已经用过' : !p.hand.length ? NOCARD : '现在没有能使用的基本牌', can: (G, p) => canSoar(G, p) && soarKinds(G, p).length > 0,
      async run(G, p) {
        const o = soarKinds(G, p), plan = soarPlan(G, p), k = await G.ask(p, {t: 'option', title: `「天翔」：把 ${p.hand.length} 张手牌放到牌堆顶，视为使用哪张基本牌？`, opts: o.map(([k]) => [k, natOf(k) ? hitName(k) : KINDS[k].n]), kinds: true, opt: true, none: null, ai: () => plan ? plan.k : null}); if (!k) return;
        const [, list, max] = o.find(x => x[0] === k), ts = !list ? [p] : await G.chooseTargets(p, {title: `「天翔」：视为对谁使用【${hitName(k)}】？`, list, sole: true, min: 1, max, opt: true, ai: () => plan?.ts || []}); if (!ts.length) return;
        await soar(G, p, k, '使用', list ? ts : []); if (!p.alive || G.over) return;
        if (list) { p.t.hits = (p.t.hits || 0) + 1; await G.attack(p, ts, {conjured: true, ...(natOf(k) ? {nat: natOf(k)} : {})}); return; }
        await G.all('seeVirtual', p, k); await G.ev('as', {p, k, use: true}); if (k === 'soup') await G.heal(p, plusSoup(G, p)); else p.t.edge = 1; await G.each(p, 'conjured', k); },
      ai(G, p) { const x = soarPlan(G, p); return x && {score: x.score}; }},
    /* 只剩一张手牌时，「天翔」不比打出【闪身】亏，还能扣对方一张 */
    rather: (G, p, k, use) => use && p.hand.length === 1 && p.hp <= 4 && canSoar(G, p) && !!G.cur?.alive && G.cur !== p && G.cur.hand.length > 0,
    async conjure(G, p, k, title, o) {
      if (!canSoar(G, p)) return; const put = `「天翔」：把 ${p.hand.length} 张手牌放到牌堆顶，`, cost = soarCost(G, p), worth = p.hp <= 1 ? 99 : p.hp === 2 ? 20 : p.hp === 3 ? 13 : 9;
      if (k === 'save') {
        const own = o.to === p, v = own ? await G.ask(p, {t: 'option', title: `${title}。${put}视为使用哪张牌自救？`, opts: [['edge', KINDS.edge.n], ['soup', KINDS.soup.n]], kinds: true, opt: true, none: null, ai: () => 'edge'}) : await G.yes(p, `${title}。${put}视为对其使用【暖汤】？`, () => G.rescue(p, o.to) && (o.to.role === 'keeper' || cost <= 14)) ? 'soup' : null; if (!v) return;
        await soar(G, p, v, '使用', own ? [] : [o.to]); return {k: v, n: v === 'soup' ? plusSoup(G, p) : 1}; }
      if (k === 'hit' && o.use) {
        const v = await G.ask(p, {t: 'option', title: `${title}${put}视为使用哪张牌？`, opts: HITS.map(k => [k, hitName(k)]), kinds: true, opt: true, none: null, ai: () => G.att(p, o.to) >= .8 && cost <= 9 && prey(G, p, [o.to], ANY).length ? 'hitF' : null}); if (!v) return;
        await soar(G, p, v, '使用', [o.to]); return {k: 'hit', nat: natOf(v)}; }
      if (!await G.yes(p, title.replace(/，打出【(闪身|突袭)】？$/, '。') + `${put}视为${o.use ? '使用' : '打出'}【${KINDS[k].n}】？`, () => (!o.ai || o.ai()) && !(p.hp > 4 && G.alive().length === 2) /* 单挑、血又多时不拿整手牌换一次闪身：摸回来还是那几张，会一直打不完 */ && cost <= worth + (o.use ? 4 : 0))) return;
      await soar(G, p, k, o.use ? '使用' : '打出', []); return {k}; }},
  {id: 'dragoncry', n: '龙鸣', tag: '锁定技', d: '锁定技，你以〖天翔〗使用的牌具有以下额外效果：\n体力值≤4：【闪身】结算结束后，将当前回合角色的一张手牌扣置于你的角色牌上。你的回合开始时，你获得以此法扣置的所有牌。\n体力值≤3：【突袭】指定目标后，目标角色摸一张牌并展示之，若不为【闪身】，其不能响应此【突袭】。\n体力值≤2：【姜酒】结算结束后，你亮出牌堆顶的三张牌，获得其中所有【突袭】，将其余牌置入弃牌堆。\n体力值＝1：【暖汤】回复值+1。',
    async onAim(G, p, t, ts, plus, o) { if (!o?.conjured || p.hp > 3) return; await G.skill(p, '龙鸣', `${t.n}摸一张牌并展示`, [t]); const [c] = await G.draw(t, 1); if (!c || G.over) return; G.log(`${G.nm(t)}展示${G.cn(c)}`); await G.ev('show', {p: t, c}); if (c.k === 'dodge') return; plus.mute = true; await G.did(t, '不能响应', 'harm'); },
    async conjured(G, p, k) {
      if (!p.alive || G.over) return;
      if (k === 'dodge' && p.hp <= 4) { const q = G.cur; if (!q?.alive || q.t.extra || !q.hand.length) return; /* 额外的出牌阶段不算谁的回合 */ await G.skill(p, '龙鸣', `扣下${q === p ? '自己' : q.n}的一张手牌`, [q]); if (q !== p && await G.spared(q, p, '龙鸣') || !q.hand.length) return;
        const [c] = q === p ? await G.chooseCards(p, {title: '「龙鸣」：把哪张手牌扣在自己的角色牌上？回合开始时拿回来', list: p.hand, min: 1}) : [q.hand[G.R() * q.hand.length | 0]]; await G.take(q, c, true); (p.v.held ||= []).push(c); if (q !== p) { G.film('move', {from: q, to: p, n: 1}); await G.did(q, '被扣 1 张手牌', 'harm'); } await G.did(p, '扣 1 张牌', 'help'); await G.ev('mark', {p}); }
      if (k === 'edge' && p.hp <= 2 && G.need(3)) { const l = [G.top(), G.top(), G.top()], got = l.filter(c => c.k === 'hit'); await G.skill(p, '龙鸣', '亮出' + l.map(c => G.cn(c)).join('、')); for (const c of l) await G.ev('show', {p, c}); G.disc.push(...l.filter(c => !got.includes(c))); for (const c of got) G.give(p, c);
        if (got.length) { G.log(`${G.nm(p)}获得${got.map(c => G.cn(c)).join('、')}`); await G.got(p, got.length); } else await G.did(p, '没有【突袭】'); } },
    async turnStart(G, p) { const l = p.v.held; if (!l?.length) return; p.v.held = null; await G.skill(p, '龙鸣', `获得扣置的 ${l.length} 张牌`); for (const c of l) G.give(p, c); await G.got(p, l.length); await G.ev('mark', {p}); },
    badge: p => p.v.held?.length ? ['龙鸣', p.v.held.length] : null, say: p => `「龙鸣」扣着的 ${p.v.held.length} 张牌：自己的回合开始时获得`, stash: p => ['龙鸣', p.v.held || [], false]}
], {sex: 'f'});

/* “噬”：在沉碇自己身上是 p.v.maw，用「日蚀」放到别人身上是 t.m.gnaw，t.m.gnawBy 是谁放的。都是亮出来的牌。
   满 1、2、3 张的效果在 engine.js：不能响应突袭看 gnawed，防具失效看 CD.armor，技能失效看 works */
mark('gnaw', {bad: true, tag: v => '噬 ' + v.length, say: v => `「日蚀」放的 ${v.length} 张“噬”：不能响应【突袭】${v.length > 1 ? '，防具失效' : ''}${v.length > 2 ? '，锁定技以外的技能失效' : ''}。受到伤害后移去，放“噬”的角色失去等量的体力；其回合开始时也会移去`});
/* 移去 t 身上的“噬”，返回张数 */
const spit = async (G, t) => { const l = t.m.gnaw; if (!l?.length) return 0; t.m.gnaw = t.m.gnawBy = null; G.disc.push(...l); G.log(`${G.nm(t)}的 ${l.length} 张“噬”进入弃牌堆：${l.map(c => G.cn(c)).join('、')}`); await G.did(t, `移去 ${l.length} 张“噬”`); await G.ev('mark', {p: t}); return l.length; };
const beside = (G, p) => G.others(p).filter(t => G.can(p, t) && G.dist(p, t) <= 1);
add('chending', '沉碇', '船队灯灵', '辅', '062', 4, '一起下去吧。', [
  {id: 'gloom', n: '暗冕', tag: '触发', d: '摸牌阶段，你可以改为亮出牌堆顶的三张牌，获得其中任意张牌，将其余牌置于你的角色牌上，称为“噬”（至多三张）。',
    badge: p => p.v.maw?.length ? ['噬', p.v.maw.length] : null, say: p => `${p.v.maw.length} 张“噬”，最多三张：「堕神」造成伤害后可以拿回一张并回复 1 点体力，「日蚀」可以全部放到别人身上`, stash: p => ['噬', p.v.maw, true],
    async drawElse(G, p) {
      const have = p.v.maw?.length || 0; if (!await G.yes(p, `「暗冕」：不摸牌，改为亮出牌堆顶的三张牌？想要的拿走，其余的作为“噬”（现有 ${have} 张，最多三张）`, () => true)) return; if (!G.need(3)) return true;
      const cs = [G.top(), G.top(), G.top()]; await G.skill(p, '暗冕', '亮出' + cs.map(c => G.cn(c)).join('、')); await G.ev('open'); await G.ev('pool', {p, cs: cs.slice(), n: '暗冕'});
      /* “噬”最多三张，放不下的必须拿走 */
      const got = await G.chooseCards(p, {title: `「暗冕」：获得哪几张？${have ? `至少拿 ${have} 张，` : ''}没选的作为“噬”`, list: cs, min: have, max: 3, opt: !have, ai: () => { const l = G.cheap(p, cs).reverse(); return l.filter((c, i) => i < have || G.val(p, c) >= 2.5); }}), rest = cs.filter(c => !got.includes(c));
      for (const c of got) G.give(p, c); if (got.length) { G.log(`${G.nm(p)}获得${got.map(c => G.cn(c)).join('、')}`); await G.got(p, got.length); }
      if (rest.length) { (p.v.maw ||= []).push(...rest); G.log(`${G.nm(p)}把${rest.map(c => G.cn(c)).join('、')}作为“噬”（共 ${p.v.maw.length} 张）`); await G.did(p, `放 ${rest.length} 张“噬”`); await G.ev('mark', {p}); } await G.ev('shut'); return true; }},
  {id: 'devour', n: '堕神', tag: '触发', d: '当你对距离1以内的其他角色造成伤害后，你可以获得自己角色牌上的一张“噬”并回复1点体力。',
    async onDeal(G, p, t) {
      const l = p.v.maw; if (!l?.length || t === p || G.dist(p, t) > 1) return;
      const [c] = await G.chooseCards(p, {title: '「堕神」：获得一张“噬”，并回复 1 点体力？', list: l, min: 1, max: 1, opt: true, ai: () => { const x = G.cheap(p, l).pop(); return x.k === 'poison' && p.hp >= p.max ? [] : [x]; }}); if (!c) return;
      l.splice(l.indexOf(c), 1); G.give(p, c); await G.skill(p, '堕神', `获得“噬”${G.cn(c)}`); await G.got(p, 1); await G.ev('mark', {p}); await G.heal(p, 1); }},
  {id: 'eclipse', n: '日蚀', tag: '主动', d: '出牌阶段限一次，你可以将所有“噬”（至少一张）置于一名距离1以内的其他角色的角色牌上。其他角色根据其角色牌上的“噬”数获得以下效果：\n≥1：不能响应【突袭】。≥2：防具失效。＝3：非锁定技失效。\n有“噬”的其他角色受到伤害后，你移去其所有“噬”，失去与此次伤害值等量的体力，然后摸X张牌（X为以此法移去的“噬”数减去此次伤害值，且至少为0）。你的回合开始时，移去其他角色角色牌上的所有“噬”。',
    act: {why: (G, p) => p.t.eclipse ? USED : p.v.maw?.length ? '距离 1 以内没有可以选的人' : '没有“噬”', can: (G, p) => !p.t.eclipse && p.v.maw?.length > 0, targets: {min: 1, max: 1, f: (G, p, t) => t !== p && G.can(p, t) && G.dist(p, t) <= 1},
      async run(G, p, cs, ts) {
        const t = ts[0], n = p.v.maw.length; p.t.eclipse = 1; await G.skill(p, '日蚀', `${n} 张“噬”置于${t.n}处`, ts); if (await G.spared(t, p, '日蚀')) return;
        const l = p.v.maw; p.v.maw = []; (t.m.gnaw ||= []).push(...l); t.m.gnawBy = p; G.harm(p, t, .7); await G.did(t, '不能响应突袭', 'harm'); if (n > 1) await G.did(t, '防具失效', 'harm'); if (n > 2) await G.did(t, '非锁定技失效', 'harm'); await G.ev('mark', {p: t}); await G.ev('mark', {p}); },
      /* 对方一受伤自己也要失去体力：攒满三张（还能摸回两张）才放，或者拿来补最后一刀 */
      ai(G, p) { const t = G.foes(p, beside(G, p))[0]; return t && (p.v.maw.length === 3 && p.hp > 1 || t.hp + t.shield <= 1 && (p.t.hits || 0) < G.hitLimit(p) && shots(G, p, [t]).some(() => G.inR(p, t))) && {score: 58, targets: [t]}; }},
    async seeDamage(G, p, t, src, n) { if (t === p || t.m.gnawBy !== p || !G.gnawed(t)) return; await G.skill(p, '日蚀', `${t.n}受到 ${n} 点伤害`, [t]); const k = await spit(G, t); await G.loseHp(p, n); if (p.alive && !G.over && k > n) await G.draw(p, k - n); },
    async turnStart(G, p) { for (const t of G.others(p)) if (t.m.gnawBy === p) await spit(G, t); }, async gone(G, p) { for (const t of G.alive()) if (t.m.gnawBy === p) await spit(G, t); }}
]);

add('jianghuan', '江缓', '推水先生', '战', '063', 4, '你推得越急，它回得越快。', [
  {id: 'parting', n: '拨云', tag: '升级技', d: '升级技，1级：每回合限一次，当你或与你距离1以内的其他角色成为【突袭】或伤害类锦囊牌的目标时，你可以进行判定，若判定牌与此牌花色相同，取消之。当你受到【突袭】或锦囊牌造成的伤害后，你升级此技能。\n2级：每回合限两次，当你或与你距离1以内的其他角色成为【突袭】或伤害类锦囊牌的目标时，你可以进行判定，若判定牌与此牌颜色相同，取消之。',
    badge: p => ['拨云', (p.v.parting || 1) + '级'], say: p => `「拨云」现在是 ${p.v.parting || 1} 级：每回合 ${p.v.parting || 1} 次，判定牌和那张牌${p.v.parting ? '颜色' : '花色'}相同就取消${p.v.parting ? '' : '。受到【突袭】或锦囊牌的伤害后升到 2 级'}`,
    async part(G, p, t, src, what, cs) {
      const lv = p.v.parting || 1; if (!/^(hit|duel|blaze|din|tide)$/.test(what) || !cs?.length || (p.t.parting || 0) >= lv || t !== p && G.dist(p, t) > 1) return;
      /* 几张牌合成的一张没有花色，颜色不一也没有颜色，判定不可能相同，就不问；“视为使用”的也一样 */
      const x = cs[0], ok = lv > 1 ? c => red(c) === red(x) : c => c.s === x.s; if (lv > 1 ? !cs.every(ok) : cs.length > 1) return; const want = lv > 1 ? red(x) ? '红色' : '黑色' : SUITS[x.s];
      if (!await G.yes(p, `「拨云」：${src === p ? '你' : src.n}的【${KINDS[what].n}】指向${t === p ? '你' : t.n}。进行判定，结果是${want}就取消？`, () => t === p || G.att(p, t) <= -.8)) return;
      p.t.parting = (p.t.parting || 0) + 1; await G.skill(p, '拨云', `判定，要${want}`, t === p ? [] : [t]); if (t !== p) G.help(p, t, .5); const c = await G.flip(p, '拨云'); if (G.over) return; await G.ev('verdict', {p, ok: ok(c)}); if (!ok(c)) return;
      G.log(`「拨云」取消了对${G.nm(t)}的【${KINDS[what].n}】`); await G.did(t, '不再是目标', 'help'); if (G.has(p, 'reversal')) await charge(G, p, 'whirl', 3); return true; },
    evade(G, p, src, what, far, cs) { return this.part(G, p, p, src, what, cs); }, seeAim(G, p, t, src, what, cs) { return this.part(G, p, t, src, what, cs); },
    async onDamaged(G, p, n, src, o) { if (p.v.parting || !o?.kind) return; p.v.parting = 2; G.log(`${G.nm(p)}的「拨云」升到 2 级`); await G.note(p, '拨云', '升到 2 级'); await G.did(p, '「拨云」升到 2 级', 'help'); }},
  {id: 'reversal', tank: ['whirl', 3], n: '逆转', tag: '蓄力技', d: '蓄力技（0/3），当你以〖拨云〗取消目标后，你获得1点蓄力值。当你使用【突袭】指定目标后，你可以消耗任意点蓄力值，选择其中一名目标，根据消耗的蓄力值执行以下效果：\n≥1：你弃置其一张手牌。\n≥2：此【突袭】无视其防具，你摸一张牌。\n≥3：此【突袭】对其造成的伤害+1。',
    badge: p => ['蓄力', p.v.whirl || 0], say: p => `蓄力 ${p.v.whirl || 0}/3：使用【突袭】指定目标后可以消耗，1 点弃其一张手牌，2 点再无视防具并摸一张牌，3 点再伤害 +1`,
    async onAim(G, p, t, ts, plus, o) {
      const m = p.v.whirl || 0;
      if (!o.whirl) { // 一张突袭只问一次：先定消耗几点，再定对谁
        o.whirl = {}; if (!m) return; const f = G.foes(p, ts)[0], say = ['', '弃其一张手牌', '弃其一张手牌，无视防具，你摸一张牌', '弃其一张手牌，无视防具，你摸一张牌，伤害 +1'];
        const n = await G.choose(p, `「逆转」：消耗几点蓄力值？（现有 ${m} 点）`, Array.from({length: m}, (_, i) => [i + 1, `${i + 1} 点：${say[i + 1]}`]), () => f ? m : null, true); if (!n) return;
        const x = await G.chooseTarget(p, `「逆转」：对谁生效？${say[n]}`, ts.filter(t => t.alive), () => f); if (!x) return; o.whirl = {n, t: x}; p.v.whirl -= n; await G.skill(p, '逆转', `消耗 ${n} 点蓄力值`, [x]); }
      const {n, t: x} = o.whirl; if (x !== t) return;
      if (t.hand.length) await G.discard(t, [t.hand[G.R() * t.hand.length | 0]], false, p);
      if (n > 1) { plus.pierce = true; await G.did(t, '无视防具', 'harm'); await G.draw(p, 1); } if (n > 2) { plus.dmg++; await G.did(t, '伤害 +1', 'harm'); } }}
]);

/* 「逐星」能用的单目标普通锦囊牌。连缆可以指定两人，拨雾不以角色为目标，都不算 */
const LONE = /^(dig|toss|snatch|duel|blaze|borrow|salve)$/, reached = (G, p, t) => G.boundless(p) || G.any(p, 'reach') || G.inR(p, t);
/* 电脑：现在最值得当【突袭】用的锦囊牌，返回 {c, ts}。打完还能对同一个人视为使用一次的最划算；翻箱自己用更好，不拿来当 */
function chase(G, p) {
  if ((p.t.hits || 0) >= G.hitLimit(p)) return null; const own = p.hand.some(c => c.k === 'hit'), late = G.any(p, 'reach'), l = G.others(p).filter(t => G.can(p, t) && G.att(p, t) >= .8 && reached(G, p, t)); let b = null;
  for (const c of p.hand) { if (!LONE.test(c.k) || c.k === 'dig') continue; const sp = G.spec(p, null, c.k).list;
    for (const t of l) { if (!G.soft(p, t, null) || !late && !lands(p, t, c)) continue; const again = c.k !== 'salve' && sp.includes(t) && (!/snatch|toss/.test(c.k) || G.cards(t).length), v = again ? 20 + G.val(p, c) + G.aim(p, t) : own || c.k === 'salve' ? -1 : 8 - G.val(p, c) + G.aim(p, t) / 4; if ((again || v > 0) && (!b || v > b.v)) b = {v, c, ts: [t]}; } }
  return b;
}
add('cenzao', '岑凿', '凿冰人', '刺', '064', 4, '一下，两下，开了！', [
  {id: 'sever', n: '断月', tag: '触发', d: '出牌阶段限一次，当你使用【突袭】时，你可以根据此牌为你本阶段使用的第几张牌，执行对应效果：\n第一张：为此【突袭】额外指定任意名与你距离1以内的其他角色为目标。\n第二张：此【突袭】结算结束后，若此牌造成过伤害，你回复1点体力，若你未受伤，改为获得1点护盾。\n第三张及以后：此【突袭】无距离限制且无视防具，对体力值不大于2的角色造成的伤害+1。',
    /* 数本阶段用过几张牌：要有实体牌，所以转化的算，视为使用的不算，打出的也不算。失效时也照数 */
    keep: ['seeUse', 'seeVirtual'], seeVirtual(G, p, q, k, cs) { if (cs?.length) this.seeUse(G, p, q); /* 并蒂枪的两张牌 */ }, seeUse(G, p, q, c, k, resp) { if (q === p && !resp && G.cur === p && G.ph === 'play') { const x = p.v.ph ||= {}; x.n = (x.n || 0) + 1; } },
    badge: p => p.v.ph?.n && !p.v.ph.sever ? ['已用', p.v.ph.n] : null, say: p => `本阶段已经使用 ${p.v.ph.n} 张牌：下一张如果是【突袭】，「断月」按第${p.v.ph.n > 1 ? '三张及以后' : '二张'}算`,
    /* 下一张就是第三张或更后面，选目标时不看距离 */
    reach: (G, p) => G.cur === p && G.ph === 'play' && p.v.ph?.n >= 2 && !p.v.ph.sever,
    async onHitUse(G, p, ts, all) {
      const x = p.v.ph, n = x?.n; if (G.cur !== p || G.ph !== 'play' || !n || x.sever || !all.real) return 0; /* 视为使用的突袭不是第几张，不发动 */
      if (n === 1) { const l = G.others(p).filter(t => !ts.includes(t) && G.can(p, t) && G.dist(p, t) <= 1 && !G.barred(t, p)); if (!l.length) return 0;
        const add = await G.chooseTargets(p, {title: '「断月」第一张：为这张【突袭】额外指定距离 1 以内的哪些人？', list: l, min: 1, max: l.length, opt: true, ai: () => l.filter(t => G.att(p, t) >= .8 && G.soft(p, t))}); if (!add.length) return 0;
        x.sever = 1; await G.skill(p, '断月', '第一张，额外指定目标', add); ts.push(...add); return 0; }
      if (n === 2) { if (!await G.yes(p, `「断月」第二张：这张【突袭】造成过伤害的话，结算后${p.hp < p.max ? '回复 1 点体力' : '获得 1 点护盾'}？`, () => true)) return 0; x.sever = 1; p.t.sip = ts; await G.skill(p, '断月', '第二张，造成伤害后回复体力或获得护盾'); return 0; }
      /* 目标在攻击范围外，就只能靠「断月」打到，不用再问 */
      const must = !all.free && !G.boundless(p) && ts.some(t => !all.far.includes(t) && !G.inR(p, t)); if (!must && !await G.yes(p, '「断月」第三张及以后：这张【突袭】无视防具，对体力值不大于 2 的角色伤害 +1？', () => true)) return 0;
      x.sever = 1; all.pierce = true; all.weak = 2; all.far.push(...ts); await G.skill(p, '断月', '第三张及以后，无视防具，对体力值不大于 2 的角色伤害 +1', ts); return 0; },
    /* 靠目标名单认出是哪一张：结算中途可能又插进别的【突袭】 */
    async hitEnd(G, p, q, ts, hurt) { if (q !== p || p.t.sip !== ts) return; p.t.sip = null; if (!hurt) return; await G.note(p, '断月', p.hp < p.max ? '回复 1 点体力' : '获得 1 点护盾'); if (p.hp < p.max) await G.heal(p, 1); else await G.addShield(p, 1); }},
  {id: 'starchase', n: '逐星', tag: '主动', d: '出牌阶段，你可以将一张单目标普通锦囊牌当【突袭】使用。此【突袭】结算结束后，你可以视为对其中一名目标使用一张与该锦囊牌同名的牌（须符合使用条件）。',
    act: {hit: true, why: (G, p) => (p.t.hits || 0) >= G.hitLimit(p) ? G.whyHit(p) : '没有单目标的普通锦囊牌', can: (G, p) => (p.t.hits || 0) < G.hitLimit(p) && p.hand.some(c => LONE.test(c.k)), cards: {min: 1, max: 1, f: (G, p, c) => LONE.test(c.k)}, targets: {min: 1, max: (G, p) => 1 + G.sum(p, 'hitTargets'), f: (G, p, t) => t !== p && G.can(p, t) && !!reached(G, p, t)},
      async run(G, p, cs, ts) {
        const c = cs[0], k = c.k, n = KINDS[k].n, o = {as: 'hit', conv: true}; await G.skill(p, '逐星', `${G.cn(c)}当【突袭】`, ts); await G.use(p, c, ts, o); if (!p.alive || G.over) return;
        const l = G.spec(p, null, k).list.filter(t => t.alive && o.ts?.includes(t)); if (!l.length) return;
        const t = await G.chooseTarget(p, `「逐星」：视为对${l.length > 1 ? '其中一名目标' : l[0].n}使用一张【${n}】？`, l, l => k === 'salve' ? l.find(t => G.att(p, t) <= -.8) : G.foes(p, l).find(t => !/snatch|toss/.test(k) || G.cards(t).length), true); if (!t) return;
        await G.note(p, '逐星', `视为使用【${n}】`, [t]); await G.tactic(p, null, k, [t]); },
      ai(G, p) { const b = chase(G, p); return b && {score: 56, cards: [b.c], targets: b.ts}; }},
    /* 电脑：准备当【突袭】用的那张先留着，把别的牌用掉，好让「断月」数到第三张 */
    orderBonus: (G, p, c) => LONE.test(c.k) && chase(G, p)?.c === c ? -70 : 0}
], {sex: 'f'});

mark('winter', {bad: true, tag: v => '凛冬 −' + v, say: v => `「凛冬」：这一局的摸牌阶段少摸 ${v} 张牌`});
add('douhan', '窦寒', '冰窖主', '法', '065', 3, '别出声，冰会裂。', [
  {id: 'frostbind', n: '冰封', tag: '触发', d: '每轮开始时，若你没有护盾，你获得1点护盾，否则你摸一张牌。当你因受到伤害而失去最后1点护盾后，你可以弃置一张牌，视为对伤害来源使用一张【困雾】。',
    async roundStart(G, p) { if (p.shield) { await G.note(p, '冰封', '有护盾，摸一张牌'); await G.draw(p, 1); } else { await G.note(p, '冰封', '获得 1 点护盾'); await G.addShield(p, 1); } },
    async unshield(G, p, n, src) {
      const l = G.cards(p), ok = () => src.alive && G.spec(p, null, 'fog').list.includes(src); if (!src || src === p || !l.length || !ok()) return;
      /* 电脑：只对敌人用，最便宜的牌也很要紧（暖汤、保命的闪身）就留着 */
      const [c] = await G.chooseCards(p, {title: `「冰封」：护盾没了，弃置一张牌，视为对${src.n}使用一张【困雾】？`, list: l, min: 1, max: 1, opt: true, ai: () => { const x = G.cheap(p, l)[0]; return G.att(p, src) > .3 && !G.moot(src, 'fog') && G.val(p, x) < 6 ? [x] : []; }}); if (!c) return;
      await G.skill(p, '冰封', '弃置一张牌，视为使用【困雾】', [src]); await G.discard(p, [c]); if (p.alive && !G.over && ok()) await G.tactic(p, null, 'fog', [src]); }},
  {id: 'deepwinter', n: '凛冬', tag: '触发', d: '当你进入濒死状态时，你可以选择一名其他角色，本局游戏中，其摸牌阶段摸牌数-1，然后你立即死亡。',
    async onDying(G, p) {
      const t = await G.chooseTarget(p, '「凛冬」：选择一名角色，这一局其摸牌阶段少摸一张牌，然后你立即出局？', G.others(p), l => {
        /* 电脑：自己出局也不影响胜负的身份才用；自己能救自己，或同伴手牌多、多半有人来救，就先等着 */
        if (/keeper|loner/.test(p.role) || p.hand.some(c => /^(soup|edge)$/.test(G.kind(p, c)))) return null; const n = G.pals(p).reduce((a, t) => a + t.hand.length, 0); if (n >= 8 && p.hp >= 0) return null; const f = G.foes(p, l); return f.find(t => t.role === 'keeper') || f[0]; }, true); if (!t) return;
      await G.skill(p, '凛冬', `${t.n}的摸牌阶段少摸一张牌`, [t]); G.harm(p, t, .7);
      if (!await G.spared(t, p, '凛冬')) { t.m.winter = (t.m.winter || 0) + 1; await G.did(t, '摸牌阶段 −1', 'harm'); await G.ev('mark', {p: t}); }
      if (p.alive && !G.over) await G.die(p); /* 不是伤害打倒的，没有来源，没人领奖惩 */ }}
], {sex: 'f'});

add('jingkuan', '敬宽', '总堰长', '战', '066', 4, '每家少一口，大家就都有一口。', [
  {id: 'sway', n: '霸道', tag: '触发', d: '出牌阶段限三次，当你使用【突袭】对一名角色造成伤害时，你可以选择一项：\n①令此【突袭】不计入使用次数。\n②你摸一张牌，令其弃置一张牌。\n背水：防止此伤害，你获得X+1枚“浴”（X为此伤害值）。',
    badge: p => p.v.yu ? ['浴', p.v.yu] : null, say: p => `${p.v.yu} 枚“浴”：${p.v.bathed ? '「争霸」每次移去 1 枚' : '回合开始时有 5 枚或更多，「浴血」觉醒'}`,
    async dealing(G, p, t, n, o) {
      const x = p.v.ph ||= {}; if (o.kind !== 'hit' || G.cur !== p || G.ph !== 'play' || (x.sway || 0) >= 3) return false; const back = !!o.hit?.counted;
      const v = await G.choose(p, `「霸道」：对${t.n}造成 ${n} 点伤害时，选择一项？`, [...(back ? [[1, '不计入使用次数']] : []), [2, `摸一张牌，令${t.n}弃一张牌`], [3, `背水：防止此伤害，得 ${n + 1} 枚“浴”，以上各项都执行`]], () => {
        if (G.att(p, t) < 0) return 3; if (t.hp + t.shield <= n) return 2; if (p.v.bathed ? !p.v.yu : p.v.yu < 7 || !p.v.yu) return 3; return back && p.hand.some(c => G.kind(p, c) === 'hit') ? 1 : 2; }, true); if (!v) return false;
      x.sway = (x.sway || 0) + 1; await G.skill(p, '霸道', ['', '此【突袭】不计入次数', '摸一张牌，对方弃一张牌', '背水，防止此伤害'][v], [t]);
      if (v !== 2 && back) { p.t.hits = Math.max(0, (p.t.hits || 0) - 1); await G.did(p, '不计入次数', 'help'); }
      if (v > 1) { await G.draw(p, 1); if (G.over) return true; if (t.alive) await G.discard(t, await G.chooseCards(t, {title: `${p.n}的「霸道」：弃置一张牌`, list: G.cards(t), min: 1}), false, null, p); }
      if (v < 3 || !p.alive) return v === 3; p.v.yu = (p.v.yu || 0) + n + 1; G.log(`${G.nm(p)}防止此伤害，获得 ${n + 1} 枚“浴”（共 ${p.v.yu} 枚）`); await G.did(p, `“浴” +${n + 1}`, 'help'); await G.ev('mark', {p}); return true; }},
  {id: 'bathe', n: '浴血', tag: '觉醒技', d: '觉醒技，回合开始时，若你的“浴”数不小于5，你移去所有“浴”并摸两张牌，选择一名其他角色，进行X次判定（X为以此法移去的“浴”数）。每有一次判定结果为【突袭】，你对其造成1点伤害并回复1点体力。然后你获得〖争霸〗。',
    async turnStart(G, p) {
      const n = p.v.yu || 0; if (p.v.bathed || n < 5) return; p.v.bathed = 1; p.v.yu = 0; await G.skill(p, '浴血', `觉醒，移去 ${n} 枚“浴”，摸两张牌`, [], 'wake'); await G.did(p, `“浴” −${n}`); await G.ev('mark', {p}); await G.draw(p, 2); if (!p.alive || G.over) return;
      const t = await G.chooseTarget(p, `「浴血」：对谁进行 ${n} 次判定？每判到一次【突袭】，对其造成 1 点伤害，你回复 1 点体力`, G.others(p), l => G.foes(p, l).sort((a, b) => a.hp + a.shield - b.hp - b.shield)[0] || l[0]);
      await G.note(p, '浴血', `进行 ${n} 次判定`, [t]); const off = await G.spared(t, p, '浴血');
      for (let i = 0; i < n && p.alive && !G.over; i++) { const c = await G.flip(p, '浴血'); if (G.over) return; await G.ev('verdict', {p, ok: c.k === 'hit'}); if (c.k !== 'hit') continue; if (!off && t.alive) await G.damage(t, 1, p); if (p.alive && !G.over) await G.heal(p, 1); }
      if (p.alive && !G.over) { G.log(`${G.nm(p)}获得〖争霸〗`); await G.did(p, '得〖争霸〗', 'help'); } }},
  {id: 'weir', n: '魏武', tag: '掌灯技', d: '掌灯技，每回合限一次，当其他战势力角色使用的牌进入弃牌堆前，若此牌造成过伤害，其可以令你获得之。',
    async shelve(G, p, q, cs, x) { if (q === p || !q.alive || CD.facOf(q) !== '战' || !x.hurt || p.t.weir || !cs.length) return; const say = cs.map(c => G.cn(c)).join('、'); if (!await G.yes(q, `${p.n}的「魏武」：把${say}交给${p.n}？`, () => G.att(q, p) <= -.5)) return;
      p.t.weir = 1; await G.skill(p, '魏武', `获得${q.n}使用的${say}`, [q]); for (const c of cs) G.give(p, c); G.help(q, p, .6); await G.got(p, cs.length); return cs; }},
  {id: 'contend', n: '争霸', tag: '衍生技', d: '出牌阶段限一次，你可以移去1枚“浴”，视为使用一张无距离限制的【突袭】。此【突袭】结算结束后，若其造成过伤害，你可以回复1点体力。',
    act: {hit: true, why: (G, p) => !p.v.bathed ? '要等「浴血」觉醒' : p.t.contend ? USED : !p.v.yu ? '没有“浴”' : G.whyHit(p), can: (G, p) => !!p.v.bathed && !p.t.contend && p.v.yu > 0 && (p.t.hits || 0) < G.hitLimit(p), targets: {min: 1, max: 1, f: (G, p, t) => t !== p && G.can(p, t)},
      async run(G, p, cs, ts) { p.t.contend = 1; p.v.yu--; p.t.hits = (p.t.hits || 0) + 1; await G.skill(p, '争霸', '移去 1 枚“浴”', ts); await G.did(p, '“浴” −1'); await G.ev('mark', {p}); const r = await G.attack(p, ts, {far: true, counted: true}); if (r.some(Boolean) && p.alive && !G.over && p.hp < p.max) { await G.note(p, '争霸', '回复 1 点体力'); await G.heal(p, 1); } },
      ai(G, p) { const t = prey(G, p, any(G, p))[0]; return t && {score: 55.5, targets: [t]}; }}}
]);

/* 借给别人用的主动技（lend）：同一个人借出去的总是同一个对象，界面靠它认出选中的是哪个。标签写“状态”，就不会跟着借用的人一起失效 */
const LOANS = new WeakMap(), loan = (p, k, f) => { const m = LOANS.get(p) || {}; LOANS.set(p, m); return m[k] ||= f(p); };
const rallyOf = p => ({id: 'rally-use', n: '聚义', tag: '状态', from: 'rally', d: `出牌阶段限一次，你可以交给${p.n}一张【突袭】，然后摸一张牌。`,
  act: {why: (G, q) => q.t.rally ? USED : '手里没有【突袭】', can: (G, q) => !q.t.rally && q.hand.some(c => G.kind(q, c) === 'hit'), cards: {min: 1, max: 1, f: (G, q, c) => G.kind(q, c) === 'hit'},
    async run(G, q, cs) { q.t.rally = 1; await G.skill(q, '聚义', `交给${p.n}${G.cn(cs[0])}`, [p]); await G.steal(p, q, cs[0]); G.help(q, p, .7); await G.ev('move', {from: q, to: p, n: 1, gift: true}); await G.draw(q, 1); },
    ai(G, q) { const l = G.cheap(q, q.hand.filter(c => G.kind(q, c) === 'hit')), idle = (q.t.hits || 0) >= G.hitLimit(q) || !shots(G, q).length; return G.att(q, p) <= -.5 && (l.length > 1 || idle) && {score: 62, cards: [l[0]]}; }}});

add('shachong', '沙铳', '铁砂匠', '刺', '067', 4, '再近点，我耳朵不好。', [
  {id: 'bolster', n: '强化', tag: '触发', d: '当你使用【突袭】指定一名角色为目标后，你可以弃置至多三张【突袭】。若弃置的牌数等于你与其的距离或为3，其不能响应此【突袭】；若弃置的牌数大于你与其的距离，此【突袭】对其造成的伤害+1。此【突袭】结算结束后，你摸X张牌（X为此【突袭】指定目标时你以此法弃置的【突袭】总数）。结束阶段，若你本回合未以此法弃置过【突袭】，你从牌堆中获得一张【突袭】。',
    async onAim(G, p, t, ts, plus, o) {
      const l = p.hand.filter(c => G.kind(p, c) === 'hit'), d = G.dist(p, t); if (!l.length || t === p) return;
      const cs = await G.chooseCards(p, {title: `「强化」：与${t.n}的距离是 ${d}。弃置几张【突袭】？弃 ${d >= 3 ? '3' : d + ' 张或 3'} 张不能响应，多于 ${d} 张伤害 +1，结算后摸回等量的牌`, list: l, min: 1, max: 3, opt: true, ai: () => {
        if (G.att(p, t) < .8) return []; let best = 0, n = 0; for (let k = 1; k <= Math.min(3, l.length); k++) { const v = (!plus.mute && t.hand.length && (k === d || k === 3) ? 3 : 0) + (k > d ? t.hp + t.shield === 2 ? 6 : 4 : 0) - k * .3; if (v > best) { best = v; n = k; } } return G.cheap(p, l).slice(0, n); }}); if (!cs.length) return;
      const k = cs.length; p.t.bolster = 1; o.bolster = (o.bolster || 0) + k; await G.skill(p, '强化', `弃置 ${k} 张【突袭】，与${t.n}的距离是 ${d}`, [t]); await G.discard(p, cs); if (k === d || k === 3) { plus.mute = true; await G.did(t, '不能响应', 'harm'); } if (k > d) { plus.dmg++; await G.did(t, '伤害 +1', 'harm'); } },
    async hitEnd(G, p, q, ts, hurt, o) { const n = o.bolster; if (q !== p || !n || !p.alive) return; o.bolster = 0; await G.note(p, '强化', `摸 ${n} 张牌`); await G.draw(p, n); },
    async end(G, p) { if (p.t.bolster) return; const i = G.deck.findLastIndex(c => c.k === 'hit'); if (i < 0) return; const [c] = G.deck.splice(i, 1); await G.note(p, '强化', '从牌堆中获得一张【突袭】', [], c); G.log(`${G.nm(p)}从牌堆中获得${G.cn(c)}`); G.give(p, c); await G.got(p, 1); }},
  {id: 'grace', n: '以德', tag: '限定技', d: '限定技，准备阶段，你可以弃置X张【突袭】，弃置你判定区里的所有牌，然后摸X张牌并获得X点护盾（X为正整数）。',
    once: 'grace', async prep(G, p) {
      const l = p.hand.filter(c => G.kind(p, c) === 'hit'); if (p.v.grace || !l.length) return; const bad = p.judge.some(j => jk(j) !== 'storm' && !G.moot(p, jk(j)));
      const cs = await G.chooseCards(p, {title: `「以德」：弃置任意张【突袭】和判定区里的所有牌，然后摸等量的牌，获得等量的护盾？`, list: l, min: 1, max: l.length, opt: true, ai: () => l.length >= 3 || l.length === 2 && (bad || p.hp + p.shield <= 3) || bad && p.hp + p.shield <= 2 ? l : []}); if (!cs.length) return;
      const n = cs.length; p.v.grace = 1; await G.skill(p, '以德', `弃置 ${n} 张【突袭】`, [], 'once'); await G.discard(p, cs); if (p.alive && p.judge.length) await G.discard(p, p.judge.map(j => j.c)); if (!p.alive || G.over) return; await G.ev('mark', {p}); await G.draw(p, n); await G.addShield(p, n); }},
  {id: 'rally', n: '聚义', tag: '掌灯技', d: '掌灯技，其他刺势力角色的出牌阶段限一次，其可以交给你一张【突袭】，然后摸一张牌。',
    lend: (G, p, q) => q !== p && CD.facOf(q) === '刺' ? loan(p, 'rally', rallyOf) : null}
]);

/* 选中的人座次是不是连着的。自己不能选，所以经过自己就断开 */
const inRow = (G, p, ts) => { const o = G.others(p), i = ts.map(t => o.indexOf(t)).sort((a, b) => a - b); return i.every((x, j) => !j || x === i[j - 1] + 1); };
/* 电脑用「千锋」：挑收益最大的一段，值得扔掉整手牌才用 */
const sweep = (G, p) => {
  const o = G.others(p), v = o.map(t => { const a = G.att(p, t); return !G.can(p, t) ? -99 : (a > 0 ? Math.min(a, 2) : a * 1.5) * (!p.v.melee && CD.armor(t) === 'cape' ? .1 : t.hand.length ? .7 : 1) * (t.hp + t.shield <= 1 ? 2 : 1) + (p.v.melee ? 0 : .5); /* 远程没伤到也能摸一张 */ }); let best = 0, r = null;
  for (let i = 0; i < o.length; i++) for (let n = 1; n <= 3 && i + n <= o.length; n++) { const s = v.slice(i, i + n).reduce((a, b) => a + b, 0), ts = o.slice(i, i + n); if (s > best && !G.sole(ts)) { best = s; r = ts; } }
  const cost = p.hand.map(c => Math.max(0, G.val(p, c))).sort((a, b) => b - a).slice(0, G.handLimit(p)).reduce((a, b) => a + b, 0); return r && best * (p.v.melee ? 5 : 3.5) > cost && r; };
mark('flag', {bad: true, tag: v => '旌 ' + v.length, say: v => `“旌”：${v.map(c => `【${KINDS[c.k].n}】${SUITS[c.s]}${CD.rank(c.h)}`).join('、')}。对放“旌”的角色造成伤害时，其判定到相同花色就防止`});
add('niebanjia', '聂半价', '讨价人', '射', '068', 3, '一口价？那就一半。', [
  {id: 'vantage', n: '坐断', tag: '锁定技', d: '锁定技，游戏开始时，你处于远程形态。当你对其他角色造成伤害后，你摸一张牌，然后将一张牌正面向上置于其角色牌上，称为“旌”。当有“旌”的角色对你造成伤害时，你进行判定，若其有与判定牌花色相同的“旌”，防止此伤害，然后根据你的形态执行对应效果：\n远程：将其中一张“旌”置入弃牌堆。\n近战：获得其中所有与判定牌花色相同的“旌”。',
    start: (G, p) => G.note(p, '坐断', '远程形态'), badge: p => [p.v.melee ? '近战' : '远程', ''], say: p => p.v.melee ? '近战形态：「坐断」防止伤害后，拿走同花色的“旌”；「千锋」令防具失效，视为使用【鼓噪】' : '远程形态：「坐断」防止伤害后，弃置一张同花色的“旌”；「千锋」视为使用【涨潮】，没受伤的目标每有一名摸一张牌',
    async onDeal(G, p, t) { if (t === p || !p.alive) return; await G.note(p, '坐断', '摸一张牌', [t]); await G.draw(p, 1); const l = G.cards(p); if (!p.alive || !t.alive || G.over || !l.length) return; const had = (t.m.flag || []).map(c => c.s);
      const [c] = await G.chooseCards(p, {title: `「坐断」：把哪张牌放在${t.n}那里作为“旌”？花色越全，越容易防住${t.n}的伤害`, list: l, min: 1, ai: () => [l.map(c => [G.val(p, c) + (had.includes(c.s) ? 1 : 0), c]).sort((a, b) => a[0] - b[0])[0][1]]}); if (!c) return;
      await G.take(p, c, true); (t.m.flag ||= []).push(c); await G.note(p, '坐断', `放一张“旌”`, [t], c); G.log(`${G.nm(p)}把${G.cn(c)}放在${G.nm(t)}处作为“旌”`); await G.did(t, '“旌” +1', 'harm'); await G.ev('mark', {p: t}); if (c.k === 'poison') await G.bane(p, [c]); },
    async prevent(G, p, n, src) {
      if (!src || src === p || !src.m.flag?.length) return; await G.skill(p, '坐断', `${src.n}有 ${src.m.flag.length} 张“旌”，进行判定`, [src]); const f = await G.flip(p, '坐断'); if (G.over) return true; const l = src.m.flag || [], same = l.filter(c => c.s === f.s); await G.ev('verdict', {p, ok: !!same.length}); if (!same.length) return;
      const out = p.v.melee || same.length === 1 ? same : await G.chooseCards(p, {title: `「坐断」：把${src.n}的哪张“旌”置入弃牌堆？要和判定牌同花色`, list: same, min: 1, ai: () => [same[0]]});
      src.m.flag = l.filter(c => !out.includes(c)); if (!src.m.flag.length) src.m.flag = null; await G.did(src, `移去 ${out.length} 张“旌”`, 'gold'); G.log(`${G.nm(p)}防止此伤害，${p.v.melee ? '获得' : '弃置'}“旌”${out.map(c => G.cn(c)).join('、')}`);
      if (p.v.melee) { for (const c of out) G.give(p, c); await G.got(p, out.length); } else G.disc.push(...out); await G.ev('mark', {p: src}); return true; }},
  {id: 'thousandedge', n: '千锋', tag: '主动', d: '出牌阶段限一次，你可以弃置所有手牌（至少一张），选择座次连续的至多三名其他角色，根据你的形态执行对应效果：\n远程：视为对这些角色使用【涨潮】。此牌结算结束后，每有一名目标角色未受到此牌造成的伤害，你摸一张牌。\n近战：令这些角色的防具失效直到本回合结束，然后视为对这些角色使用【鼓噪】，此牌每造成1点伤害，你摸一张牌。',
    act: {why: (G, p) => p.t.edges ? USED : NOCARD, can: (G, p) => !p.t.edges && p.hand.length > 0, targets: {min: 1, max: 3, f: (G, p, t) => t !== p && G.can(p, t)}, valid: (G, p, cs, ts) => inRow(G, p, ts) && !G.sole(ts), bad: '要选座次连续的角色，中间不能隔着人',
      async run(G, p, cs, ts) {
        p.t.edges = 1; ts = G.others(p).filter(t => ts.includes(t)); const k = p.v.melee ? 'din' : 'tide'; await G.skill(p, '千锋', `弃置所有手牌，视为使用【${KINDS[k].n}】`, ts); await G.discard(p, p.hand.slice()); if (!p.alive || G.over) return;
        if (k === 'din') { for (const t of ts) { t.t.bare = 1; if (t.eq.a) await G.did(t, '防具失效', 'harm'); } p.t.reap = 1; } const hurt = p.t.edgeHurt = new Set(); await G.tactic(p, null, k, ts); p.t.reap = 0; p.t.edgeHurt = null;
        const n = k === 'tide' && ts.filter(t => !hurt.has(t)).length; if (n && p.alive && !G.over) { await G.note(p, '千锋', `${n} 名目标没受伤害，摸 ${n} 张牌`); await G.draw(p, n); } },
      ai(G, p) { const b = sweep(G, p); return b && {score: 5, targets: b}; }},
    async onDeal(G, p, t, n, o) { if (o?.kind === 'tide') p.t.edgeHurt?.add(t); if (!p.t.reap || o?.kind !== 'din') return; await G.note(p, '千锋', `摸 ${n} 张牌`); await G.draw(p, n); }},
  {id: 'ensign', n: '麾旌', tag: '觉醒技', d: '觉醒技，回合开始时，若场上“旌”数不小于5，你加1点体力上限，将体力回复至上限并将手牌补至体力上限，然后切换至近战形态。',
    async turnStart(G, p) { const n = G.ps.reduce((a, t) => a + (t.alive && t.m.flag?.length || 0), 0); if (p.v.melee || n < 5) return; p.max++; await G.skill(p, '麾旌', '觉醒，加 1 点体力上限，切换至近战形态', [], 'wake'); await G.did(p, '体力上限 +1', 'help'); if (p.hp < p.max) await G.heal(p, p.max - p.hp); if (p.hand.length < p.max) await G.draw(p, p.max - p.hand.length); p.v.melee = 1; await G.did(p, '近战形态', 'help'); await G.ev('mark', {p}); }},
  {id: 'command', n: '统御', tag: '掌灯技', d: '掌灯技，锁定技，在你攻击范围内的角色视为在其他射势力角色的攻击范围内。',
    start: (G, p) => G.note(p, '统御', '攻击范围内的角色，也在其他射势力角色的攻击范围内'), ranges: (G, p, a) => CD.facOf(a) === '射'}
]);

/* 「御战」：那张牌结算完了，把给出去的护盾收回来打人。o 是那次结算的选项对象，用来认出是同一张牌 */
const strip = async (G, p, o) => {
  const w = p.t.watch; if (!w || w.o !== o) return; p.t.watch = null; const t = w.t, n = t.shield; if (!p.alive || !t.alive || !n) return; const l = G.others(t).filter(x => G.dist(t, x) <= 1); /* 可以选常叙自己，由常叙决定 */
  const x = await G.chooseTarget(p, `「御战」：移去${t.n}的所有护盾（${n} 点），对与${t.n}距离 1 以内的谁造成 1 点伤害？`, l, l => { const f = G.foes(p, l.filter(x => x !== p))[0]; return f && (G.att(p, t) > 0 || n === 1 && (t.hp > 2 || f.hp + f.shield <= 1)) ? f : null; }, true); if (!x) return;
  await G.skill(p, '御战', `移去${t.n}的 ${n} 点护盾`, [t, x]); t.shield = 0; await G.did(t, `护盾 −${n}`, 'harm'); if (!await G.spared(x, p, '御战')) await G.damage(x, 1, p); };
add('changxu', '常叙', '处处有亲戚', '辅', '069', 4, '自家人，说什么谢。', [
  {id: 'bulwark', n: '霸业', tag: '触发', d: '结束阶段，若你的护盾数小于2，你可以弃置至多X张牌并获得等量的护盾（X为2减去你的护盾数）。准备阶段，你可以移去所有护盾（至少1点），对一名与你距离1以内的其他角色造成1点伤害并摸Y张牌（Y为以此法移去的护盾数）。',
    async end(G, p) {
      const x = 2 - p.shield, l = G.cards(p); if (x < 1 || !l.length) return;
      const cs = await G.chooseCards(p, {title: `「霸业」：弃置至多 ${x} 张牌，获得等量的护盾？`, list: l, min: 1, max: x, opt: true, ai: () => G.cheap(p, l).slice(0, x).filter(c => G.val(p, c) < 6)}); if (!cs.length) return;
      await G.note(p, '霸业', `弃置 ${cs.length} 张牌，获得 ${cs.length} 点护盾`); await G.discard(p, cs); if (p.alive && !G.over) await G.addShield(p, cs.length); },
    async prep(G, p) {
      const n = p.shield, l = G.others(p).filter(t => G.dist(p, t) <= 1); if (!n || !l.length) return; const t = await G.chooseTarget(p, `「霸业」：移去所有护盾（${n} 点），对距离 1 以内的谁造成 1 点伤害？你摸 ${n} 张牌`, l, l => G.foes(p, l)[0] || (n > 1 ? l.filter(t => G.att(p, t) > -.3)[0] : null), true); if (!t) return;
      p.shield = 0; await G.skill(p, '霸业', `移去 ${n} 点护盾`, [t]); await G.did(p, `护盾 −${n}`, 'harm'); if (!await G.spared(t, p, '霸业')) await G.damage(t, 1, p); await G.draw(p, n); }},
  {id: 'vanguard', n: '御战', tag: '触发', d: '每轮限一次，当一名其他角色成为【突袭】或伤害类锦囊牌的目标后，你可以移去任意点护盾，令其获得等量的护盾。此牌结算结束后，若其仍有护盾，你可以移去其所有护盾，对一名与其距离1以内的其他角色造成1点伤害。',
    async seeAimed(G, p, t, src, k, o) {
      if (t === p || !p.shield || p.r.vanguard || !/^(hit|duel|blaze|din|tide)$/.test(k)) return; const m = p.shield;
      const n = await G.choose(p, `「御战」：${t.n}成为【${KINDS[k].n}】的目标，移去几点护盾给${t.n}？`, Array.from({length: m}, (_, i) => [i + 1, `${i + 1} 点`]), () => G.att(p, t) <= -.8 ? m : null, true); if (!n) return;
      p.r.vanguard = 1; p.shield -= n; await G.skill(p, '御战', `移去 ${n} 点护盾，令${t.n}获得 ${n} 点护盾`, [t]); await G.did(p, `护盾 −${n}`, 'harm'); G.help(p, t, .8); await G.addShield(t, n); p.t.watch = {t, o}; },
    hitEnd: (G, p, q, ts, hurt, o) => strip(G, p, o), trickEnd: (G, p, q, k, ts, o) => strip(G, p, o)},
  {id: 'kinship', n: '汉兴', tag: '掌灯技', d: '掌灯技，当你受到伤害后，其他辅势力角色可以各交给你一张牌。',
    async onDamaged(G, p) { for (const q of G.others(p)) { if (!p.alive || G.over) return; if (CD.facOf(q) !== '辅' || !G.cards(q).length) continue;
      const [c] = await G.chooseCards(q, {title: `${p.n}的「汉兴」：交给${p.n}一张牌？`, list: G.cards(q), min: 1, max: 1, opt: true, ai: () => { const l = G.cheap(q, G.cards(q)).filter(c => c.k !== 'poison'); return G.att(q, p) <= -.8 && l.length && (q.hand.length > 1 || p.hp <= 2) ? [l[0]] : []; }}); if (!c) continue;
      await G.skill(p, '汉兴', `${q.n}交来一张牌`, [q]); await G.steal(p, q, c); G.help(q, p, .6); await G.ev('move', {from: q, to: p, n: 1, gift: true}); } }}
]);

const LAW = ['未颁布', '剑为攻', '剑为盾', '万剑归一'];
/* “军械库”最多放几张；放不下就不能再放。有人出局让容量变小时，已经放进去的不动 */
const room = G => Math.max(4, G.alive().length);
const fits = (G, p, n = 1) => (p.v.arms || []).length + n <= room(G);
const store = async (G, p, cs) => { (p.v.arms ||= []).push(...cs); G.log(`${cs.map(c => G.cn(c)).join('、')}置于“军械库”（共 ${p.v.arms.length} 张）`); await G.did(p, `军械库 +${cs.length}`, 'help'); await G.ev('mark', {p}); };
const enact = async (G, p) => {
  const now = p.v.law, n = (p.v.arms || []).length, text = {1: '剑为攻：用过的【突袭】进“军械库”', 2: '剑为盾：被【突袭】指定，存一张得护盾', 3: '万剑归一：人人可用库里的【突袭】'};
  const v = await G.choose(p, `「王权」：颁布哪项法令？${now ? `现在是「${LAW[now]}」，换一项就摸一张牌` : ''}`, [1, 2, 3].filter(i => i !== now).map(i => [i, text[i]]), () => { const want = n >= 3 ? 3 : p.hp + p.shield <= 1 && p.hand.some(c => c.k === 'hit') ? 2 : 1; return want !== now ? want : now === 1 ? n ? 3 : 2 : 1; /* 换一项就能摸牌，所以每次都换 */ }, true); if (!v) return;
  p.v.law = v; await G.skill(p, '王权', `颁布「${LAW[v]}」`); await G.did(p, `法令：${LAW[v]}`, 'help'); await G.ev('mark', {p}); if (now) await G.draw(p, 1); };
const armsOf = p => ({id: 'arms-use', n: '万剑归一', tag: '状态', from: 'decree', d: `法令是「万剑归一」时，你可以使用${p.n}的“军械库”里的【突袭】，和手里的【突袭】一样计入次数、有距离限制。其他角色每用一张，${p.n}摸一张牌。`,
  act: {hit: true, why: (G, q) => G.gag(q) ? '你现在不能使用或打出牌' : (q.t.hits || 0) >= G.hitLimit(q) ? G.whyHit(q) : '没有人在你的攻击范围内', can: (G, q) => libHits(p).some(c => G.usable(q, c)), targets: {min: 1, max: (G, q) => G.spec(q, null, 'hit').max, f: (G, q, t) => G.spec(q, null, 'hit').list.includes(t)},
    async run(G, q, cs, ts) { const l = libHits(p), [c] = await G.chooseCards(q, {title: '「万剑归一」：用“军械库”里的哪张【突袭】？', list: l, min: 1, ai: () => [l.find(c => ts.every(t => lands(q, t, c))) || l[0]]}); if (!c) return; await p.sk.find(s => s.armed).armed(G, p, q, c); if (q.alive && !G.over) await G.use(q, c, ts, {as: 'hit'}); },
    ai(G, q) { const t = prey(G, q, near(G, q), libHits(p).find(c => c.nat) || libHits(p)[0])[0], own = shots(G, q).length; return t && (q === p ? (!own && (q.t.supreme || p.v.arms.length > 4)) : G.att(q, p) < .8 || !own) && {score: 55.2, targets: [t]}; }}});
const libHits = p => (p.v.arms || []).filter(c => c.k === 'hit');
/* 从 t 起，沿方向 d（1 逆时针，也就是下家那边）的下一名存活角色 */
const turnTo = (G, t, d) => { for (let i = 1; i <= G.ps.length; i++) { const q = G.ps[(t.i + d * i + G.ps.length * i) % G.ps.length]; if (q.alive) return q; } return t; };
/* 电脑估「至尊」从 t 开始走哪边好：把“军械库”里的牌数当作能打几个人 */
const lap = (G, p, t) => { const go = d => { let v = 0, q = t; for (let n = p.v.arms.length; n > 0 && q !== p; n--) { const a = G.att(p, q); v += a > 0 ? Math.min(a, 2) * (q.hp + q.shield <= 1 ? 2 : 1) : a * 1.3; q = turnTo(G, q, d); } return v; }, a = go(1), b = go(-1); return a >= b ? {dir: 1, v: a} : {dir: -1, v: b}; };

add('yuezongyan', '岳宗砚', '司灯监总管', '法', '070', 3, '批了。下一份。', [
  {id: 'decree', n: '王权', tag: '触发', d: '游戏开始时或你的回合结束时，你可以颁布一项法令，持续至你下次颁布法令。若此前已有法令且与新法令不同，你摸一张牌。“军械库”的容量为场上存活角色数且至少为4。\n①剑为攻：所有角色使用的非转化【突袭】进入弃牌堆前，将之置于“军械库”中。\n②剑为盾：当一名角色成为【突袭】的目标后，其可以将一张【突袭】置于“军械库”中，然后获得1点护盾。\n③万剑归一：当一名角色需要使用或打出【突袭】时，其可以使用或打出“军械库”中的一张【突袭】。其他角色每以此法使用或打出一张【突袭】，你摸一张牌。',
    badge: p => p.v.law || p.v.arms?.length ? [['库', '攻', '盾', '归一'][p.v.law || 0], (p.v.arms || []).length] : null, say: p => `法令「${LAW[p.v.law || 0]}」，“军械库”里有 ${(p.v.arms || []).length} 张牌，放不下就不能再放`, stash: p => ['军械库', p.v.arms || [], true],
    start: (G, p) => enact(G, p), turnEnd: (G, p, q) => q === p ? enact(G, p) : null,
    /* ① 剑为攻 */
    async shelve(G, p, q, cs, x) { if (p.v.law !== 1 || x.k !== 'hit' || x.conv || !fits(G, p, cs.length)) return; await G.note(p, '王权', '剑为攻，【突袭】置于“军械库”', [], cs[0]); await store(G, p, cs); return cs; },
    /* ② 剑为盾 */
    async seeAimed(G, p, t, src, k) { if (p.v.law !== 2 || k !== 'hit' || !fits(G, p)) return; const c = await G.respond(t, `「王权」剑为盾：把一张【突袭】放进“军械库”，获得 1 点护盾？`, c => G.kind(t, c) === 'hit', l => G.att(t, p) <= -.5 || t === p || t.hp + t.shield <= 2 ? G.cheap(t, l)[0] : null); if (!c) return;
      await G.skill(p, '王权', `剑为盾，${t.n}将${G.cn(c)}置于“军械库”`, [t]); await G.take(t, c, true); await store(G, p, [c]); await G.addShield(t, 1); },
    /* ③ 万剑归一：响应时由引擎来问（armsHit），出牌阶段另有一个按钮 */
    arms: (G, p) => p.v.law === 3 ? (p.v.arms || []).filter(c => c.k === 'hit') : [],
    async armed(G, p, q, c) { p.v.arms = p.v.arms.filter(x => x !== c); await G.note(p, '王权', `万剑归一，${q.n}取用${G.cn(c)}`, [q], c); G.log(`${G.nm(q)}取用“军械库”里的${G.cn(c)}`); await G.ev('mark', {p}); if (q !== p) { G.help(q, p, .3); await G.draw(p, 1); } },
    lend: (G, p, q) => p.v.law === 3 && p.v.arms?.some(c => c.k === 'hit') ? loan(p, 'arms', armsOf) : null},
  {id: 'supreme', n: '至尊', tag: '主动', d: '出牌阶段限一次，若当前法令为「万剑归一」，你可以指定一名其他角色及一个方向（顺时针或逆时针），将“军械库”中的一张牌当【突袭】对其使用。此【突袭】结算结束后，根据以下情况重复此流程：\n①若此【突袭】被【闪身】抵消，目标不变。\n②否则，目标改为沿指定方向的下一名角色。\n若目标为你或军械库为空，则终止此流程。以此法使用的【突袭】无距离限制且不计入使用次数。',
    act: {hit: true, why: (G, p) => p.t.supreme ? USED : p.v.law !== 3 ? '要在法令是「万剑归一」时' : '“军械库”里没有牌', can: (G, p) => !p.t.supreme && p.v.law === 3 && p.v.arms?.length > 0 && !G.gag(p), targets: {min: 1, max: 1, f: (G, p, t) => t !== p && G.can(p, t)},
      async run(G, p, cs, ts) {
        p.t.supreme = 1; let t = ts[0]; const plan = lap(G, p, t), dir = await G.choose(p, '「至尊」：沿哪个方向轮下去？', [[1, `逆时针（下一名是${turnTo(G, t, 1) === p ? '自己' : turnTo(G, t, 1).n}）`], [-1, `顺时针（下一名是${turnTo(G, t, -1) === p ? '自己' : turnTo(G, t, -1).n}）`]], () => plan.dir);
        await G.skill(p, '至尊', dir > 0 ? '逆时针' : '顺时针', [t]);
        while (p.alive && !G.over && t !== p && p.v.arms?.length && !G.lone(t, p)) {
          const l = p.v.arms, [c] = await G.chooseCards(p, {title: `「至尊」：用“军械库”里的哪张牌当【突袭】，对${t.n}使用？`, list: l, min: 1, ai: () => [l.filter(c => lands(p, t, c)).sort((a, b) => !!b.nat - !!a.nat)[0] || l[0]]}); if (!c) break;
          p.v.arms = l.filter(x => x !== c); await G.ev('mark', {p}); p.t.parry = null; const at = t; await G.use(p, c, [t], {as: 'hit', conv: true, by: '至尊', free: true, far: true}); if (p.t.parry !== at || !at.alive) t = turnTo(G, at, dir); } },
      ai(G, p) { const l = G.others(p).filter(t => G.can(p, t) && G.soft(p, t)).map(t => [lap(G, p, t).v, t]).sort((a, b) => b[0] - a[0])[0]; return l && l[0] > 1.2 && {score: 57, targets: [l[1]]}; }},
    onMiss(G, p, t) { p.t.parry = t; }},
  {id: 'edict', n: '帝令', tag: '掌灯技', d: '掌灯技，其他法势力角色使用的普通锦囊牌进入弃牌堆前，其可以将此牌置于“军械库”中。',
    async shelve(G, p, q, cs, x) { if (!fits(G, p, cs.length) || q === p || !q.alive || CD.facOf(q) !== '法' || KINDS[x.k].type !== 't') return; const say = cs.map(c => G.cn(c)).join('、'); if (!await G.yes(q, `${p.n}的「帝令」：把${say}放进“军械库”？`, () => G.att(q, p) <= -.5)) return;
      await G.skill(p, '帝令', `${q.n}将${say}置于“军械库”`, [q]); G.help(q, p, .4); await store(G, p, cs); return cs; }}
]);

/* 乔牵放在别人身上的“卦”，正面朝上：t.m.gua = [{c, p: 放的人}]。红、黑两种效果的判断在引擎的 CD.gua 里 */
mark('gua', {tag: v => v.map(g => red(g.c) ? '红卦' : '黑卦').join(' '), say: v => v.map(g => `“卦”【${KINDS[g.c.k].n}】${SUITS[g.c.s]}${CD.rank(g.c.h)}：${red(g.c) ? '使用【突袭】不限距离；造成伤害后，可以获得它并摸一张牌' : `防具失效，手牌上限 -1；受到伤害后，${g.p.n}可以获得它和其一张牌`}`).join('；')});
/* 电脑把红色“卦”给谁：先护掌灯人（濒死时能用「泰卦」救），再给出手多的同伴 */
const friend = (G, p, l) => { const f = G.pals(p).filter(t => l.includes(t)); return f.find(t => t.role === 'keeper') || f.sort((a, b) => b.hand.length - a.hand.length)[0]; };
const guas = (G, p) => G.alive().flatMap(t => (t.m.gua || []).filter(g => g.p === p).map(g => [g.c, t]));
/* 拿走一张“卦”，返回原来在谁身上 */
const ungua = (G, c) => { const t = G.ps.find(t => t.m.gua?.some(g => g.c === c)); if (t) { t.m.gua = t.m.gua.filter(g => g.c !== c); if (!t.m.gua.length) t.m.gua = null; } return t; };
add('qiaoqian', '乔牵', '牵线媒人', '辅', '071', 3, '这根线，先拴你手上。', [
  {id: 'omen', n: '临卦', tag: '主动', d: '出牌阶段限一次，你可以将至多两张颜色不同的手牌分别置于不同的其他角色的角色牌上，称为“卦”。准备阶段，你获得所有“卦”。\n红色：其使用【突袭】无距离限制。当其造成伤害后，其可以获得此“卦”并摸一张牌。\n黑色：其防具失效且手牌上限-1。当其受到伤害后，你可以获得此“卦”及其一张牌。你可以将此“卦”当【闪身】使用或打出。',
    act: {why: (G, p) => p.t.omen ? USED : NOCARD, can: (G, p) => !p.t.omen && p.hand.length > 0 && G.others(p).length > 0, cards: {min: 1, max: (G, p) => Math.min(2, G.others(p).length), f: () => true}, valid: (G, p, cs) => cs.length < 2 || red(cs[0]) !== red(cs[1]), bad: '两张牌要一红一黑',
      async run(G, p, cs) { p.t.omen = 1; const used = [];
        for (const c of cs.slice().sort((a, b) => red(b) - red(a))) { const hot = red(c), l = G.others(p).filter(t => !used.includes(t)); if (!l.length || !p.alive || G.over || !p.hand.includes(c)) break;
          const t = await G.chooseTarget(p, `「临卦」：把${G.cn(c)}放在谁的角色牌上？${hot ? '其使用【突袭】不限距离，造成伤害后可以拿走它并摸一张牌' : '其防具失效，手牌上限 -1'}。`, l, l => hot ? friend(G, p, l) || l[0] : shots(G, p).length && G.foes(p, l.filter(t => G.inR(p, t)))[0] || G.foes(p, l)[0] || l[0]); if (!t) continue; used.push(t);
          if (await G.spared(t, p, '临卦')) continue; if (hot) G.help(p, t, .4); else G.harm(p, t, .5); await G.takeAll(p, [c]); (t.m.gua ||= []).push({c, p}); await G.skill(p, '临卦', `把${G.cn(c)}置于${t.n}的角色牌上，称为“卦”`, [t]); await G.did(t, hot ? '突袭不限距离' : '防具失效，手牌上限 −1', hot ? 'help' : 'harm'); await G.ev('mark', {p: t}); } },
      ai(G, p) { const l = G.cheap(p, p.hand.filter(c => c.k !== 'poison')), cs = [friend(G, p, G.others(p)) && l.find(red), G.foes(p).length && l.find(c => !red(c))].filter(Boolean); return cs.length && {score: shots(G, p).length && (p.t.hits || 0) < G.hitLimit(p) ? 57.8 : 11, cards: cs} /* 手里有打得出去的突袭，就先放黑的再打 */; }},
    async prep(G, p) { const l = guas(G, p); if (!l.length) return; for (const [c, t] of l) { ungua(G, c); p.hand.push(c); await G.ev('mark', {p: t}); } await G.skill(p, '临卦', `获得所有“卦”：${l.map(([c]) => G.cn(c)).join('、')}`); await G.got(p, l.length, '收回'); },
    /* 红：对方自己决定要不要拿走 */
    async seeDeal(G, p, src) { for (const g of (src.m.gua || []).filter(g => g.p === p && red(g.c))) { if (!src.alive || !await G.yes(src, `「临卦」：你造成了伤害，获得身上的红色“卦”${G.cn(g.c)}并摸一张牌？`, () => true)) return; ungua(G, g.c); src.hand.push(g.c); await G.skill(p, '临卦', `${src.n}获得${G.cn(g.c)}并摸一张牌`, [src]); await G.ev('mark', {p: src}); await G.got(src, 1); await G.draw(src, 1); } },
    /* 黑：乔牵拿回来，再拿其一张牌 */
    async seeDamage(G, p, t) { for (const g of (t.m.gua || []).filter(g => g.p === p && !red(g.c))) { if (!t.alive || !await G.yes(p, `「临卦」：${t.n}受到伤害，获得其身上的黑色“卦”${G.cn(g.c)}和其一张牌？`, () => G.att(p, t) > -.8)) return; ungua(G, g.c); p.hand.push(g.c); await G.skill(p, '临卦', `获得${G.cn(g.c)}和${t.n}的一张牌`, [t]); await G.ev('mark', {p: t}); await G.got(p, 1, '收回');
      const x = await G.pickFrom(p, t, `「临卦」：获得${t.n}的一张牌`, true); if (!x) continue; if (t.judge.some(j => j.c === x)) G.help(p, t, .8); else G.harm(p, t, .5); await G.steal(p, t, x); await G.ev('move', {from: t, to: p, n: 1}); } },
    side: (G, p, k) => k === 'dodge' ? guas(G, p).map(x => x[0]).filter(c => !red(c)) : [], sideSay: '你放出去的黑色“卦”', sideAs: true, async sideOut(G, p, c) { const t = ungua(G, c); await G.ev('mark', {p: t}); },
    async gone(G, p) { const l = guas(G, p); for (const [c, t] of l) { ungua(G, c); G.disc.push(c); await G.ev('mark', {p: t}); } }},
  {id: 'equipoise', n: '泰卦', tag: '触发', d: '当有红色“卦”的角色进入濒死状态时，你可以将角色牌翻面，平衡你与其的体力值，然后将所有“卦”置入弃牌堆。\n平衡：双方将体力值调整至双方当前体力值之和的一半，向上取整。',
    async seeDying(G, p, t) { if (t === p || !(t.m.gua || []).some(g => red(g.c))) return; const k = Math.ceil((p.hp + t.hp) / 2), m = Math.min(k, t.max);
      if (!await G.yes(p, `「泰卦」：将角色牌${p.stun ? '翻回正面' : '翻面'}，把你和${t.n}的体力值都调整为 ${k}？（你 ${p.hp}，${t.n} ${t.hp}）`, () => k >= 1 && G.rescue(p, t) && (p.stun || t.role === 'keeper' || k >= 2 || t.hp < 0 || !p.hand.some(c => G.kind(p, c) === 'soup')))) return;
      await G.skill(p, '泰卦', `与${t.n}平衡体力值，各为 ${k}`, [t]); await G.turnOver(p); if (await G.spared(t, p, '泰卦')) return; if (m > t.hp) await G.heal(t, m - t.hp, p); if (p.hp > k) await G.loseHp(p, p.hp - k); if (G.over) return;
      for (const q of G.alive()) if (q.m.gua) { const l = q.m.gua.map(g => g.c); q.m.gua = null; G.disc.push(...l); G.log(`${G.nm(q)}身上的“卦”${l.map(c => G.cn(c)).join('、')}置入弃牌堆`); await G.ev('mark', {p: q}); } }}
], {sex: 'f'});

/* 「兼爱」能移动的牌：场上的装备和判定区里的牌，不含手牌。[牌, 能移到的人, 位置, 现在在谁那里] */
const moves = G => G.alive().flatMap(q => drifts(G, q).filter(x => x[2] !== 'hand').map(x => [...x, q]));
/* 电脑移哪张最划算：[牌, 移给谁, 值几分]。移自己的多摸两张，自己的武器还换 1 点护盾 */
const nudge = (G, p) => { const r = []; for (const [c, to, at, q] of moves(G)) { const own = q === p, pal = own || G.att(p, q) <= -.8, foe = G.att(p, q) >= .8, f = G.foes(p, to), a = G.pals(p).find(t => to.includes(t));
    if (at === 'judge') { const k = jk(q.judge.find(j => j.c === c)), t = f.find(t => !G.moot(t, k)); if (pal && k !== 'storm' && t) r.push([c, t, 5 + (own ? 3 : 0)]); continue; }
    const v = CD.EQV[c.k], gain = own ? 3 + (at === 'w' ? 1 : 0) : 0; if (own) { if (a) r.push([c, a, gain]); else r.push([c, to.find(t => !f.includes(t)) || to[0], gain - v * .6]); } else if (foe && !(c.k === 'robe' && q.hp < q.max)) { if (to.includes(p)) r.push([c, p, v * 1.3]); else if (a) r.push([c, a, v]); } }
  return r.sort((a, b) => b[2] - a[2])[0]; };
/* 电脑：不打「重炮」的话，这个出牌阶段大约能换来多少（按伤害折算） */
const phaseWorth = (G, p) => { let v = 0, hit = 0; for (const c of p.hand) { const k = G.kind(p, c); if (k === 'hit') { if (!hit && prey(G, p, near(G, p), c).length) { hit = 1; v += .8; } } else if (k === 'dodge' || k === 'clear' || !G.usable(p, c)) continue; else v += {dig: 1.3, snatch: 1.1, toss: .8, duel: .8, blaze: .4, market: .8, fog: 1, famine: .9, soup: 1.5, tide: .8, din: .8, salve: .8, cable: .4, borrow: .4, lantern: .5}[k] || (KINDS[k].type === 'e' && !p.eq[KINDS[k].slot] ? .7 : 0); }
  return v + Math.max(0, p.hand.length - G.handLimit(p)) * .3; };
add('suifeng', '隋封', '封舱匠', '法', '072', 4, '漏不了，我堵着呢。', [
  {id: 'salvo', n: '重炮', tag: '势力技', fac: '法', d: '法势力技，出牌阶段开始前，你可以跳过此阶段，展示一张手牌并选择一名其他角色，亮出牌堆顶的X张牌（X为你与其的距离）。若其中有：\n①与展示牌花色相同的牌，你对其造成1点伤害；\n②与展示牌点数相同的牌，其弃置两张牌或将角色牌翻面。\n然后将亮出的牌置入弃牌堆。',
    async prePlay(G, p) { if (CD.facOf(p) !== '法' || !p.hand.length) return;
      const x = await G.chooseGive(p, {title: '「重炮」：跳过出牌阶段，展示一张手牌，向一名其他角色开炮？亮出的牌数等于你与其的距离。', list: p.hand, to: G.others(p), opt: true, say: '展示#，向@开炮。', ai: () => { const odds = t => { const X = G.dist(p, t); return (1 - .75 ** X) * (t.hp + t.shield <= 1 ? 3 : 1.3) + (1 - (12 / 13) ** X) * 1.4; }, t = G.foes(p).filter(t => !t.veil).sort((a, b) => odds(b) - odds(a))[0]; if (!t) return null; const a = odds(t), b = phaseWorth(G, p); G.hint(`开炮约值 ${a.toFixed(1)}，照常出牌约值 ${b.toFixed(1)}`); return a > b ? [G.cheap(p, p.hand).pop(), t] : null; }}); if (!x) return;
      const [c, t] = x, X = G.dist(p, t); await G.skill(p, '重炮', `跳过出牌阶段，展示${G.cn(c)}，亮出牌堆顶的 ${X} 张牌`, [t]); await G.ev('show', {p, c}); if (await G.spared(t, p, '重炮') || !G.need(X)) return true; G.harm(p, t, .5);
      const cs = Array.from({length: X}, () => G.top()), suit = cs.some(y => y.s === c.s), rank = cs.some(y => y.h === c.h); G.log('「重炮」亮出' + cs.map(y => G.cn(y)).join('、')); await G.ev('open'); await G.ev('pool', {p, cs: cs.slice(), n: '重炮'});
      if (!suit && !rank) await G.did(t, '没打中', 'gold'); if (suit) { await G.did(t, '花色相同', 'harm'); await G.damage(t, 1, p); }
      if (rank && t.alive && !G.over) { await G.did(t, '点数相同', 'harm'); const l = G.cards(t), k = await G.choose(t, `${p.n}的「重炮」：选择一项`, [...l.length > 1 ? [[1, '弃置两张牌']] : [], [2, t.stun ? '将角色牌翻回正面' : '将角色牌翻面']], () => t.stun || l.length < 2 ? 2 : 1); if (k === 1) await G.discard(t, await G.chooseCards(t, {title: '「重炮」：弃置两张牌', list: l, min: 2, max: 2}), false, null, p); else await G.turnOver(t); }
      G.disc.push(...cs); await G.ev('shut'); return true; }},
  {id: 'pacify', n: '非攻', tag: '限定技', once: 'pacify', d: '限定技，结束阶段开始时，若你本回合未造成过伤害，你可以将势力变更为辅，然后你可以获得场上的一张装备牌。',
    async end(G, p) { if (p.v.pacify || p.t.did || !await G.yes(p, '「非攻」：将势力变更为辅，然后可以获得场上的一张装备牌？（每局一次）', () => G.round > 1 || G.alive().some(q => G.att(p, q) >= .8 && G.eqs(q).some(c => CD.EQV[c.k] >= 2.5)))) return;
      p.v.pacify = 1; await G.skill(p, '非攻', '势力变更为辅', [], 'once'); await G.turnTo(p, '辅'); const own = new Map(G.alive().flatMap(t => G.eqs(t).map(c => [c, t]))), l = [...own.keys()], worth = c => { const t = own.get(c), a = G.att(p, t); return t === p || a <= -.8 || c.k === 'robe' && t.hp < t.max ? -1 : CD.EQV[c.k] + a * .3; };
      const [c] = await G.chooseCards(p, {title: '「非攻」：获得场上的一张装备牌？', list: l, by: l.map(c => own.get(c) === p ? '你' : own.get(c).n), min: 1, max: 1, opt: true, ai: () => { const x = l.slice().sort((a, b) => worth(b) - worth(a))[0]; return x && worth(x) > 0 ? [x] : []; }}); if (!c) return;
      const t = own.get(c); if (t !== p) { if (await G.spared(t, p, '非攻')) return; G.harm(p, t, .5); } G.log(`${G.nm(p)}获得${t === p ? '自己' : G.nm(t)}的${G.cn(c)}`); await G.steal(p, t, c); await G.ev('move', {from: t, to: p, n: 1}); }},
  {id: 'goodwill', n: '兼爱', tag: '势力技', fac: '辅', d: '辅势力技，当你对其他角色造成伤害时，你可以防止此伤害并移动场上的一张牌。若你以此法移动了你区域内的牌，你摸两张牌。当你失去装备区里的武器牌后，你获得1点护盾。',
    async dealing(G, p, t, n) { if (CD.facOf(p) !== '辅') return; const best = () => nudge(G, p), l = moves(G);
      if (!await G.yes(p, `「兼爱」：防止对${t.n}的 ${n} 点伤害${l.length ? '，改为移动场上的一张牌' : '？现在场上没有能移动的牌'}${l.length ? '？' : ''}`, () => { const a = G.att(p, t); if (a <= -.8) return true; const b = best(), v = b ? b[2] : 0, d = n * 2.6 + (t.hp + t.shield <= n ? 7 : t.hp + t.shield <= n + 1 ? 1 : 0); G.hint(`移动约值 ${v.toFixed(1)}，伤害约值 ${d.toFixed(1)}`); return v > d; })) return;
      await G.skill(p, '兼爱', `防止对${t.n}的伤害`, [t]); G.help(p, t, .5); if (!l.length) return true; const b = best(), [c] = await G.chooseCards(p, {title: '「兼爱」：移动场上的哪张牌？移自己的，就摸两张牌。', list: l.map(x => x[0]), by: l.map(x => x[3] === p ? '你' : x[3].n), min: 1, max: 1, opt: true, ai: () => [b ? b[0] : l[0][0]]}); if (!c) return true;
      const [, to, at, q] = l.find(x => x[0] === c), d = await G.chooseTarget(p, `「兼爱」：把${G.cn(c)}移给谁？`, to, l => b && l.includes(b[1]) ? b[1] : l[0]); if (!d || q !== p && await G.spared(q, p, '兼爱') || d !== p && await G.spared(d, p, '兼爱')) return true;
      const j = q.judge.find(j => j.c === c); if (q !== p) { if (j) G.help(p, q, .8); else G.harm(p, q, .5); } if (d !== p) { if (j) G.harm(p, d, .7); else G.help(p, d, .4); } await G.take(q, c, true); G.log(`${G.nm(p)}把${G.nm(q)}的${G.cn(c)}移到${G.nm(d)}的${j ? '判定区' : '装备区'}`); if (!d.alive) G.bin(c); else if (j) d.judge.push(j); else d.eq[at] = c; await G.ev(j ? 'mark' : 'move', j ? {p: d} : {from: q, to: d, n: 1, by: p}); if (q === p) await G.draw(p, 2); return true; },
    async lostEq(G, p, c, s) { if (s !== 'w' || CD.facOf(p) !== '辅') return; await G.note(p, '兼爱', '失去武器，获得 1 点护盾'); await G.addShield(p, 1); }}
]);

/* 步捷的“枪”：p.v.guns，扣着，自己看得到。play 里能用的，【毒菇】不能主动使用，不算 */
/* 电脑移去“枪”时先留哪些：回合外能响应的最值钱 */
const keepGun = k => ({dodge: 9, hit: 6, clear: 7, soup: 8, dig: 7, edge: 6}[k] ?? (k === 'poison' ? -1 : 4));
const guns = p => p.v.guns || [], shoot = (G, p) => p.t.gun || G.gag(p) ? [] : guns(p).filter(c => c.k !== 'poison' && G.usable(p, c)), ungun = (p, c) => { p.v.guns = guns(p).filter(x => x !== c); };
add('bujie', '步捷', '抄近路的', '刺', '073', 3, '你走的那条，绕远了。', [
  {id: 'spearhoard', n: '夺命', tag: '触发', d: '游戏开始时，你将牌堆顶的十三张牌背面向上置于角色牌上，称为“枪”。结束阶段，若你没有“枪”，你可以将所有手牌置为“枪”。每回合限一次，你可以使用或打出一张“枪”。当你使用或打出“枪”后，若此时为你的回合，你获得1点护盾，否则你可以视为对当前回合角色使用一张【突袭】。',
    async start(G, p) { if (!G.need(13)) return; p.v.guns = Array.from({length: 13}, () => G.top()); await G.note(p, '夺命', '扣置 13 张“枪”'); }, badge: p => ['枪', guns(p).length], say: p => `${guns(p).length} 张扣着的“枪”：每个回合可以使用或打出一张。有“枪”时不摸牌，没有“枪”时不弃牌`, stash: p => ['枪', guns(p)],
    async end(G, p) { if (guns(p).length || !p.hand.length || !await G.yes(p, `「夺命」：把 ${p.hand.length} 张手牌全部置为“枪”？`, () => false)) return; const n = p.hand.length; p.v.guns = p.hand; p.hand = []; await G.skill(p, '夺命', `将 ${n} 张手牌置为“枪”`); await G.did(p, `“枪” +${n}`, 'gold'); await G.ev('mark', {p}); },
    act: {why: (G, p) => p.t.gun ? USED : !guns(p).length ? '没有“枪”' : '现在没有能主动使用的“枪”', can: (G, p) => shoot(G, p).length > 0,
      async run(G, p) { const a = G.asked(p) ? null : G.aiPlay(p, shoot(G, p)); if (a?.end) return; const l = shoot(G, p), c = a ? a.card : (await G.chooseCards(p, {title: '「夺命」：使用哪张“枪”？', list: l, min: 1, max: 1, opt: true, ai: () => { const a = G.aiPlay(p, l); return a.end ? [] : [a.card]; }}))[0]; if (!c) return; const k = G.kind(p, c), sp = G.spec(p, c, k);
        let ts = sp.auto ? sp.list : a ? a.targets : await G.chooseTargets(p, {title: `「夺命」：对谁使用【${KINDS[k].n}】？${k === 'cable' ? '不选人就是重铸。' : ''}`, list: sp.list, min: sp.min, max: sp.max, opt: true, sole: true, ai: () => G.aiPlay(p, [c]).targets || []}); if (!sp.auto && ts.length < sp.min || G.sole(ts)) return;
        await this.skillRun(G, p, c, ts); },
      async skillRun(G, p, c, ts) { const s = p.sk.find(s => s.id === 'spearhoard') || H.bujie.skills[0]; await s.sideOut(G, p, c); await G.use(p, c, ts); if (p.alive && !G.over) await s.sideUsed(G, p, c); },
      ai(G, p) { const a = G.aiPlay(p, shoot(G, p)); return a.end ? null : {score: /^(dig|market|snatch|toss)$/.test(a.card.k) || KINDS[a.card.k].type === 'e' ? 94 : 55.5}; }},
    side: (G, p, k) => p.t.gun ? [] : guns(p).filter(c => k === 'hit' ? G.isHit(p, c) : k === 'save' ? /^(soup|edge)$/.test(G.kind(p, c)) && (G.kind(p, c) === 'soup' || p.hp <= 0) : G.kind(p, c) === k), sideSay: '“枪”里的牌', 
    async sideOut(G, p, c) { p.t.gun = 1; ungun(p, c); await G.skill(p, '夺命', `用一张“枪”：${G.cn(c)}`); await G.ev('mark', {p}); },
    async sideUsed(G, p) { const q = G.cur; if (!q || q.t.extra) return; /* 额外的出牌阶段不在任何人的回合里 */ if (q === p) { await G.note(p, '夺命', '获得 1 点护盾'); await G.addShield(p, 1); return; }
      if (!q.alive || !G.can(p, q) || G.lone(q, p) || !await G.yes(p, `「夺命」：视为对${q.n}使用一张【突袭】？`, () => prey(G, p, [q]).length > 0)) return; await G.skill(p, '夺命', `视为对${q.n}使用【突袭】`, [q]); await G.attack(p, [q], {far: true}); }},
  {id: 'laststand', n: '背水', tag: '主动', d: '出牌阶段限一次，你可以移去一张“枪”，选择一项：\n①本阶段你使用【突袭】无距离限制；\n②本阶段你可以多使用一张【突袭】；\n背水：额外移去一张“枪”。',
    act: {why: (G, p) => p.t.stand ? USED : '没有“枪”', can: (G, p) => !p.t.stand && guns(p).length > 0,
      async run(G, p) { const n = guns(p).length, hits = p.hand.filter(c => G.isHit(p, c)).length + (!p.t.gun && guns(p).some(c => G.isHit(p, c)) ? 1 : 0), k = await G.choose(p, `「背水」：移去“枪”，选择一项（现有 ${n} 张）`, [[1, '移去一张：本阶段使用【突袭】不限距离'], [2, '移去一张：本阶段可以多使用一张【突袭】'], ...n > 1 ? [[3, '背水：移去两张，两项都执行']] : []], () => hits > 1 && n > 1 ? 3 : hits > 1 && near(G, p).some(t => G.att(p, t) >= .8) ? 2 : 1, true); if (!k) return;
        const m = k === 3 ? 2 : 1, cs = await G.chooseCards(p, {title: `「背水」：移去 ${m} 张“枪”`, list: guns(p), min: m, max: m, ai: () => guns(p).slice().sort((a, b) => keepGun(b.k) - keepGun(a.k)).slice(-m)}); p.t.stand = 1; for (const c of cs) ungun(p, c); G.disc.push(...cs);
        await G.skill(p, '背水', `移去${cs.map(c => G.cn(c)).join('、')}`); await G.did(p, `“枪” −${cs.length}`, 'gold', true); await G.ev('mark', {p}); if (k !== 2) { p.t.far = 1; p.t.dash = 1; await G.did(p, '突袭不限距离', 'help'); } if (k !== 1) { p.t.moreHit = (p.t.moreHit || 0) + 1; await G.did(p, '突袭次数 +1', 'help'); } },
      ai(G, p) { const hits = p.hand.filter(c => G.isHit(p, c)), gun = p.t.gun ? null : guns(p).find(c => G.isHit(p, c)), all = gun ? [...hits, gun] : hits, foes = prey(G, p, any(G, p)); if (!all.length || !foes.length) return null; const left = G.hitLimit(p) - (p.t.hits || 0), close = prey(G, p, near(G, p)); return all.length > left || !close.length || foes[0] !== close[0] ? {score: 57.5} : null; }},
    /* 只管这个出牌阶段 */
    playEnd(G, p) { if (p.t.dash) p.t.far = 0; }},
  {id: 'selfless', n: '无我', tag: '锁定技', d: '锁定技，若你有“枪”，你跳过摸牌阶段，否则你跳过弃牌阶段。',
    noDraw: (G, p) => guns(p).length > 0, noDiscard: (G, p) => !guns(p).length}
]);

/* 「操纵」声明的类别，延时锦囊也是锦囊牌 */
const SORT = {b: '基本牌', t: '锦囊牌', e: '装备牌'}, sortOf = k => KINDS[k].type === 'd' ? 't' : KINDS[k].type;
mark('strings', {tag: () => '绳', say: v => `「操纵」声明了${SORT[v]}：其使用或打出${SORT[v]}时，秦结可以摸一张牌`});
/* 「言灵」：手牌花色各不相同才能发动 */
const apart = p => p.hand.length > 0 && new Set(p.hand.map(c => c.s)).size === p.hand.length;
add('qinjie', '秦结', '码头绳结师', '法', '074', 3, '别挣，越挣越紧。', [
  {id: 'hex', n: '咒令', tag: '触发', d: '出牌阶段限一次，当你使用牌指定一名其他角色为目标后，若其于本阶段已成为过你使用的其他牌的目标，你可以对其造成1点伤害。',
    /* 本阶段当过自己用牌目标的人记在 p.v.ph.tied 里。同一张牌的几个目标来问时，o 是同一个对象 */
    async seeAimed(G, p, t, src, k, o) { if (src !== p || G.cur !== p || G.ph !== 'play' || !o || o.hex) return; o.hex = 1; const x = p.v.ph ||= {}, old = x.tied ||= [], ts = (o.ts || [t]).filter(q => q !== p), l = ts.filter(q => q.alive && old.includes(q.i)); x.tied = [...new Set([...old, ...ts.map(q => q.i)])]; if (x.hex || !l.length) return;
      const q = await G.chooseTarget(p, l.length > 1 ? '「咒令」：对其中一名角色造成 1 点伤害？' : `「咒令」：对${l[0].n}造成 1 点伤害？`, l, l => G.foes(p, l).sort((a, b) => a.hp + a.shield - b.hp - b.shield)[0], true); if (!q) return; x.hex = 1; await G.skill(p, '咒令', '造成 1 点伤害', [q]); if (!await G.spared(q, p, '咒令')) await G.damage(q, 1, p); },
    /* 电脑挑目标：已经用过牌的人优先，好凑出「咒令」 */
    pref: (G, p, t) => G.cur === p && p.v.ph?.tied?.includes(t.i) && !p.v.ph.hex ? 3 : 0},
  {id: 'puppeteer', n: '操纵', tag: '使命技', quest: 'strung', d: '使命技，游戏开始时，你选择一名其他角色并声明一种牌的类别。当其使用或打出此类别的牌时，你可以摸一张牌。\n成功：当你以此法累计摸四张牌后，或该角色死亡时，你获得〖言灵〗。\n失败：当你进入濒死状态时，你回复1点体力，然后加1点体力上限。',
    async start(G, p) { const l = G.others(p), t = await G.chooseTarget(p, '「操纵」：选择一名其他角色', l, l => l.find(t => t.role === 'keeper') || l[0]); if (!t) return; const y = await G.choose(p, `「操纵」：声明一种牌的类别。${t.n}使用或打出这类牌时，你可以摸一张牌`, Object.entries(SORT), () => 'b');
      p.v.string = {i: t.i, n: 0}; t.m.strings = y; await G.skill(p, '操纵', `声明${SORT[y]}`, [t]); await G.did(t, `声明${SORT[y]}`); await G.ev('mark', {p: t}); },
    badge: p => p.v.string && !p.v.strung ? ['操纵', p.v.string.n + '/4'] : null, say: p => `「操纵」已经摸了 ${p.v.string.n} 张牌，摸满 4 张，或被选的角色出局，就获得「言灵」`,
    async pull(G, p, q, k) { const x = p.v.string; if (!x || p.v.strung || q.i !== x.i || sortOf(k) !== q.m.strings || !await G.yes(p, `「操纵」：${q.n}用了${SORT[q.m.strings]}，摸一张牌？`, () => true)) return; x.n++; await G.skill(p, '操纵', `摸一张牌（${x.n}/4）`, [q]); await G.draw(p, 1); if (x.n >= 4) await this.win(G, p); },
    async seeUse(G, p, q, c, k) { await this.pull(G, p, q, k); }, async seeVirtual(G, p, q, k, cs) { if (cs?.length) await this.pull(G, p, q, k); /* 两张手牌当【突袭】 */ },
    async win(G, p) { if (p.v.strung || !p.alive || G.over) return; p.v.strung = 'won'; await this.loose(G, p); await G.skill(p, '操纵', '使命成功，获得「言灵」', [], 'won'); await G.did(p, '得「言灵」', 'help'); },
    async loose(G, p) { const t = G.ps[p.v.string?.i]; if (t) { t.m.strings = null; await G.ev('mark', {p: t}); } },
    async seeDie(G, p, t) { if (p.v.string && t.i === p.v.string.i) await this.win(G, p); },
    async onDying(G, p) { if (p.v.strung) return; p.v.strung = 'lost'; await this.loose(G, p); await G.skill(p, '操纵', '使命失败，回复 1 点体力，加 1 点体力上限', [], 'lost'); await G.heal(p, 1); p.max++; await G.did(p, '体力上限 +1', 'help'); await G.ev('mark', {p}); }, async gone(G, p) { await this.loose(G, p); }},
  {id: 'utterance', n: '言灵', tag: '衍生技', d: '出牌阶段限一次，你可以展示所有手牌（至少一张），若这些牌的花色各不相同，你可以令一名角色摸4-X张牌，然后令其将角色牌翻面（X为你展示的牌数）。',
    act: {why: (G, p) => p.v.strung !== 'won' ? '「操纵」成功后才能用' : p.t.utter ? USED : !p.hand.length ? NOCARD : '手牌里有花色相同的牌', can: (G, p) => p.v.strung === 'won' && !p.t.utter && apart(p), targets: {min: 1, max: 1, f: () => true},
      async run(G, p, cs, ts) { const t = ts[0], X = p.hand.length; p.t.utter = 1; await G.skill(p, '言灵', `展示 ${X} 张手牌，令${t === p ? '自己' : t.n}摸 ${4 - X} 张牌，然后翻面`, [t]); G.log(`${G.nm(p)}展示${p.hand.map(c => G.cn(c)).join('、')}`); for (const c of p.hand.slice()) await G.ev('show', {p, c});
        if (t !== p) { if (t.stun) G.help(p, t, 1); else G.harm(p, t, .8); } if (await G.spared(t, p, '言灵')) return; await G.draw(t, 4 - X); if (t.alive && !G.over) await G.turnOver(t); },
      ai(G, p) { const X = p.hand.length, pal = G.pals(p).find(t => t.stun), foe = G.foes(p).filter(t => !t.stun && !t.veil)[0]; if (pal) return {score: X <= 2 ? 60 : 30, targets: [pal]}; if (foe && X > 1) return {score: X > 2 ? 96 : 9, targets: [foe]}; return null; }}}
], {sex: 'f'});

/* 「迅光」：本阶段用的上一张牌是哪一类，记在 p.v.ph.sort；发动了几次记在 p.v.ph.swift */
const swiftly = (G, p) => G.cur === p && G.ph === 'play';
add('shangtao', '商套', '七绳套马人', '战', '075', 4, '第七根，才是给你的。', [
  {id: 'swiftlight', n: '迅光', tag: '触发', d: '出牌阶段限两次，当你使用一张与此阶段你使用的上一张牌类别不同的牌后，你可以根据上一张牌的类别执行对应效果：\n①基本牌：你摸一张牌；\n②锦囊牌：你弃置一名其他角色的一张牌；\n③装备牌：你回复1点体力。',
    /* 有实体牌的使用才算，打出的不算；用的时候就记下它前一张是什么，结算完再问。失效时也照记 */
    keep: ['seeUse', 'seeVirtual'], seeUse(G, p, q, c, k, resp) { if (q !== p || resp || !swiftly(G, p)) return; const x = p.v.ph ||= {}; (x.was ||= []).push([c, x.sort]); x.sort = sortOf(k); },
    seeVirtual(G, p, q, k, cs) { if (cs?.length) this.seeUse(G, p, q, cs[0], k); /* 并蒂枪的两张牌 */ }, async hitEnd(G, p, q, ts, hurt, o) { if (q === p && o?.cards?.length > 1 && !o.used) await this.used(G, p, o.cards[0], 'hit'); },
    badge: p => p.v.ph?.sort && (p.v.ph.swift || 0) < 2 ? ['上张', SORT[p.v.ph.sort].slice(0, 2)] : null, say: p => `本阶段上一张用的是${SORT[p.v.ph.sort]}：再用一张别的类别的牌，可以发动「迅光」（已发动 ${p.v.ph.swift || 0}/2 次）`,
    async used(G, p, c, k) {
      const x = p.v.ph, i = x?.was ? x.was.findIndex(w => w[0] === c) : -1; if (i < 0) return; const was = x.was.splice(i, 1)[0][1]; if (!was) return; if (!swiftly(G, p) || was === sortOf(k) || (x.swift || 0) >= 2) return;
      const nth = `（本阶段第 ${(x.swift || 0) + 1} 次）`, l = was === 't' ? G.others(p).filter(t => G.zone(t).length) : [], name = `「迅光」：上一张是${SORT[was]}`; let t = null;
      if (l.length) { t = await G.chooseTarget(p, `${name}，弃置谁的一张牌？${nth}`, l, l => G.pals(p).find(t => l.includes(t) && t.judge.some(j => jk(j) !== 'storm' && !G.moot(t, jk(j)))) || G.foes(p, l).find(t => G.cards(t).length) || null, true); if (!t) return; }
      else if (!await G.yes(p, `${name}，${was === 'b' ? '摸一张牌' : was === 'e' ? p.hp < p.max ? '回复 1 点体力' : '你没有受伤，不回复体力，仍算发动一次' : '没有人有牌可弃，仍算发动一次'}？${nth}`, () => true)) return;
      x.swift = (x.swift || 0) + 1; await G.skill(p, '迅光', was === 'b' ? '摸一张牌' : was === 'e' ? p.hp < p.max ? '回复 1 点体力' : '体力是满的' : t ? `弃置${t.n}的一张牌` : '没有人有牌可弃', t ? [t] : []);
      if (was === 'b') await G.draw(p, 1); else if (was === 'e') await G.heal(p, 1);
      else if (t && !await G.spared(t, p, '迅光')) { const c = await G.pickFrom(p, t, `「迅光」：弃置${t.n}的一张牌`, true); if (c) { if (t.judge.some(j => j.c === c)) G.help(p, t, .8); else G.harm(p, t, .6); await G.discard(t, [c], false, p); } }
      const s = p.sk.find(s => s.id === 'sevenstars'); if (x.swift === 2 && s && p.alive && !G.over && G.works(p, s)) await s.star(G, p); },
    /* 电脑：和上一张不同类的先出；差一次就能接上「七星」时，换装备也值得 */
    orderBonus: (G, p, c) => { const x = p.v.ph, k = sortOf(G.kind(p, c)); return !swiftly(G, p) || !x?.sort || (x.swift || 0) >= 2 || x.sort === k ? 0 : 45; },
    loveEq: (G, p) => swiftly(G, p) && p.v.ph?.swift === 1 && p.v.ph.sort !== 'e'},
  {id: 'sevenstars', n: '七星', tag: '触发', d: '当你于出牌阶段第二次发动〖迅光〗后，你可以获得1点护盾，并视为对一名其他角色使用一张【突袭】。若此【突袭】被【闪身】抵消，你可以对其连续使用至多两张【突袭】，直至造成伤害。以此法使用的【突袭】均无距离限制且不计入使用次数。',
    /* p.t.star 是正在打的人，打伤了就清掉；starMiss 是第一张被【闪身】抵消 */
    onMiss(G, p, t) { if (p.t.star === t) p.t.starMiss = 1; }, onHit(G, p, t) { if (p.t.star === t) p.t.star = null; },
    async star(G, p) {
      const l = G.others(p).filter(t => G.can(p, t) && !G.lone(t, p) && !G.barred(t, p)); let t = null;
      if (l.length) { t = await G.chooseTarget(p, '「七星」：获得 1 点护盾，并视为对谁使用一张【突袭】？', l, l => prey(G, p, l)[0] || null, true); if (!t) return; } else if (!await G.yes(p, '「七星」：获得 1 点护盾？现在没有人能当目标', () => true)) return;
      await G.skill(p, '七星', '获得 1 点护盾，视为使用【突袭】', t ? [t] : []); await G.addShield(p, 1); if (!t) return;
      p.t.star = t; p.t.starMiss = 0; await G.attack(p, [t], {far: true});
      const on = () => p.t.star === t && p.t.starMiss && p.alive && t.alive && !G.over && !G.lone(t, p) && !G.barred(t, p);
      for (const n of ['二', '三']) { if (!on()) break; const say = `「七星」：被闪开了，再对${t.n}使用一张【突袭】？（第${n}张）`;
        const c = await G.respond(p, say, c => G.isHit(p, c), l => G.att(p, t) >= .8 ? G.cheap(p, l)[0] : null);
        if (c) { await G.note(p, '七星', `第${n}张`, [t]); await G.sayHit(p, c); await G.use(p, c, [t], {as: 'hit', free: true, far: true}); } else if (!await G.conjureHit(p, [t], say, {far: true})) break; }
      p.t.star = null; }}
], {sex: 'f'});

for (const id of ['axu', 'ali', 'xiaying', 'shenxian', 'luoqi', 'baidu', 'fangyuan', 'songxiao', 'ruanxiang', 'guting']) H[id].sex = 'f';
for (const id in H) H[id].sex = H[id].sex || 'm';
/* 主动技是用突袭的（act 里写 hit: true）：翻面时的「瞄准」不能被单独选中 */
for (const h of Object.values(H)) for (const s of h.skills) if (s.act?.hit) { const T = s.act.targets, f = T.f; T.f = (G, p, t, cs) => f(G, p, t, cs) && !G.barred(t, p) && (!G.lone(t) || CD.num(T.max, G, p, cs) > 1 && G.others(p).some(q => q !== t && f(G, p, q, cs))); }
/* 限定技用没用过、使命技到哪一步：ready 未用，live 用了且还在生效，spent 用完；doing 进行中，won 成功，lost 失败。别的技能返回空 */
CD.skillState = (G, p, k) => k.once ? k.live && k.live(G, p) ? 'live' : p.v[k.once] ? 'spent' : 'ready' : k.quest ? p.v[k.quest] || 'doing' : null;
CD.HEROES = H; CD.HERO_IDS = Object.keys(H).sort((a, b) => H[a].no - H[b].no);
CD.FIT = {jichi:{keeper:-7,guard:-8,snuff:-9,loner:-3},axu:{keeper:-7,guard:-4,snuff:-3,loner:-2},lugeng:{keeper:-6,guard:-2,snuff:-2,loner:-3},bixiang:{keeper:-3,guard:0,snuff:-1,loner:1},ancheng:{keeper:1,guard:9,snuff:3,loner:-3},tiange:{keeper:-12,guard:-7,snuff:-3,loner:-3},shenxian:{keeper:2,guard:1,snuff:1,loner:-2},yinxuan:{keeper:6,guard:-3,snuff:-5,loner:-2},ali:{keeper:-6,guard:-7,snuff:-7,loner:-2},jiazhen:{keeper:4,guard:-2,snuff:1,loner:-1},fangyuan:{keeper:3,guard:-4,snuff:0,loner:-1},wuqiao:{keeper:-10,guard:-7,snuff:-7,loner:-2},ronghui:{keeper:16,guard:2,snuff:6,loner:0},jiugao:{keeper:-2,guard:5,snuff:3,loner:0},yanguan:{keeper:5,guard:7,snuff:6,loner:1},ouhe:{keeper:-12,guard:3,snuff:-1,loner:-3},luoqi:{keeper:-9,guard:-3,snuff:-3,loner:-3},songxiao:{keeper:3,guard:6,snuff:2,loner:5},ruanxiang:{keeper:-17,guard:-9,snuff:-10,loner:-2},lupiao:{keeper:8,guard:2,snuff:1,loner:0},xiaying:{keeper:-3,guard:1,snuff:2,loner:-1},daiduo:{keeper:0,guard:-1,snuff:-1,loner:-2},zhaisheng:{keeper:-9,guard:-4,snuff:-4,loner:-1},cuidou:{keeper:-13,guard:-3,snuff:-2,loner:-2},jitong:{keeper:9,guard:0,snuff:1,loner:1},guying:{keeper:-3,guard:10,snuff:6,loner:-2},wenbo:{keeper:-8,guard:-3,snuff:-6,loner:-1},sufu:{keeper:24,guard:14,snuff:8,loner:12},gugu:{keeper:-4,guard:-7,snuff:-2,loner:0},guting:{keeper:-2,guard:6,snuff:1,loner:-2},keyuan:{keeper:-5,guard:-1,snuff:-1,loner:-1},feizhan:{keeper:-5,guard:-1,snuff:-2,loner:0},baidu:{keeper:5,guard:2,snuff:-1,loner:1},wutie:{keeper:-2,guard:-5,snuff:-6,loner:-1},shigong:{keeper:0,guard:-2,snuff:-4,loner:-1},leidatong:{keeper:-4,guard:-6,snuff:3,loner:-2},niudun:{keeper:-4,guard:-4,snuff:1,loner:-4},yindi:{keeper:-13,guard:-6,snuff:-6,loner:-3},yuexian:{keeper:-1,guard:-2,snuff:-2,loner:2},miniang:{keeper:-13,guard:-6,snuff:-4,loner:-3},dengyidao:{keeper:9,guard:4,snuff:7,loner:5},lanshuai:{keeper:16,guard:6,snuff:5,loner:12},wuyang:{keeper:7,guard:3,snuff:4,loner:4},houyuan:{keeper:-6,guard:-12,snuff:-8,loner:-4},dinggou:{keeper:-10,guard:-8,snuff:-5,loner:-3},fuzai:{keeper:11,guard:3,snuff:7,loner:2},yanji:{keeper:12,guard:-1,snuff:0,loner:0},chending:{keeper:1,guard:1,snuff:0,loner:1},jianghuan:{keeper:18,guard:6,snuff:8,loner:4},cenzao:{keeper:-1,guard:-1,snuff:-1,loner:-1},douhan:{keeper:7,guard:3,snuff:5,loner:2},jingkuan:{keeper:4,guard:1,snuff:1,loner:4},shachong:{keeper:13,guard:2,snuff:4,loner:5},niebanjia:{keeper:-3,guard:7,snuff:4,loner:2},changxu:{keeper:-5,guard:9,snuff:1,loner:2},yuezongyan:{keeper:9,guard:4,snuff:6,loner:4},qiaoqian:{keeper:-11,guard:1,snuff:-5,loner:-3},suifeng:{keeper:-6,guard:-3,snuff:-2,loner:-3},bujie:{keeper:18,guard:4,snuff:10,loner:1},qinjie:{keeper:-1,guard:3,snuff:4,loner:0},shangtao:{keeper:13,guard:6,snuff:7,loner:5}};
/* 选将建议用：[这种身份的胜率比平均高几个百分点, 每往后坐一个号位再加几个（以 5 号位为准）]，也由 tools/fit.js 算出 */
CD.SEAT = {jichi:{keeper:[-7],guard:[-7.5,0],snuff:[-8.5,-0.1],loner:[-2.8,0]},axu:{keeper:[-7],guard:[-3.5,0],snuff:[-2.9,0],loner:[-2.1,0]},lugeng:{keeper:[-5.6],guard:[-1.7,-0.1],snuff:[-1.6,0],loner:[-2.7,0]},bixiang:{keeper:[-3.3],guard:[0.4,0],snuff:[-0.5,0],loner:[0.5,0]},ancheng:{keeper:[0.5],guard:[8.6,0],snuff:[3.2,-0.1],loner:[-2.7,0]},tiange:{keeper:[-11.6],guard:[-6.4,0.1],snuff:[-3.4,0],loner:[-3.2,0]},shenxian:{keeper:[1.7],guard:[1.3,-0.1],snuff:[0.6,-0.1],loner:[-1.9,0]},yinxuan:{keeper:[5.8],guard:[-2.7,0],snuff:[-5,0],loner:[-1.9,0]},ali:{keeper:[-5.9],guard:[-6.5,0],snuff:[-7.1,0],loner:[-1.7,0]},jiazhen:{keeper:[3.6],guard:[-1.6,0],snuff:[0.8,0],loner:[-0.9,0]},fangyuan:{keeper:[3.3],guard:[-3.5,0],snuff:[0,0],loner:[-1.3,0]},wuqiao:{keeper:[-9.9],guard:[-7,0],snuff:[-7.1,0],loner:[-1.8,0]},ronghui:{keeper:[16],guard:[1.7,0],snuff:[6,0],loner:[-0.1,0]},jiugao:{keeper:[-2.3],guard:[5.2,0],snuff:[3.2,0],loner:[-0.3,0]},yanguan:{keeper:[4.8],guard:[6.6,0],snuff:[5.8,0],loner:[1.1,0]},ouhe:{keeper:[-12.2],guard:[3.1,0],snuff:[-1.4,0],loner:[-3.1,0]},luoqi:{keeper:[-8.9],guard:[-3.3,0],snuff:[-3,0],loner:[-3.3,0]},songxiao:{keeper:[3.3],guard:[6.1,0],snuff:[1.5,0],loner:[4.4,0]},ruanxiang:{keeper:[-16.4],guard:[-9.1,0],snuff:[-9.7,0],loner:[-2.4,0]},lupiao:{keeper:[7.9],guard:[1.7,0],snuff:[0.5,0],loner:[-0.4,0]},xiaying:{keeper:[-2.9],guard:[0.7,0],snuff:[2.3,0.1],loner:[-0.8,0]},daiduo:{keeper:[-0.2],guard:[-1.4,0],snuff:[-1.4,0],loner:[-1.5,0]},zhaisheng:{keeper:[-8.4],guard:[-3.5,0],snuff:[-4.1,0],loner:[-0.6,0]},cuidou:{keeper:[-12.7],guard:[-3.2,0],snuff:[-2.4,0],loner:[-2.3,0]},jitong:{keeper:[8.3],guard:[-0.5,0.1],snuff:[0.5,0],loner:[0.9,0]},guying:{keeper:[-2.9],guard:[9.5,0],snuff:[6.2,0.1],loner:[-1.7,0]},wenbo:{keeper:[-8.1],guard:[-2.6,-0.1],snuff:[-6,0],loner:[-1.1,0]},sufu:{keeper:[23.8],guard:[13.7,0],snuff:[7.4,0],loner:[11,0]},gugu:{keeper:[-3.8],guard:[-6.7,0.1],snuff:[-2.1,0],loner:[0.1,0]},guting:{keeper:[-2.1],guard:[5.5,0],snuff:[0.6,0],loner:[-1.9,0]},keyuan:{keeper:[-5.3],guard:[-0.7,0],snuff:[-1.3,0],loner:[-1.1,0]},feizhan:{keeper:[-4.8],guard:[-1.4,-0.1],snuff:[-2.4,0],loner:[-0.1,0]},baidu:{keeper:[4.9],guard:[1.7,-0.1],snuff:[-0.9,-0.2],loner:[0.7,0]},wutie:{keeper:[-1.5],guard:[-5.2,0],snuff:[-5.8,0],loner:[-1.4,0]},shigong:{keeper:[0.1],guard:[-2.3,0],snuff:[-3.9,0],loner:[-0.7,0]},leidatong:{keeper:[-3.6],guard:[-5.9,0.1],snuff:[2.9,0.1],loner:[-2.1,0]},niudun:{keeper:[-4],guard:[-4,0],snuff:[0.9,0],loner:[-3.6,0]},yindi:{keeper:[-12.4],guard:[-6.2,0.1],snuff:[-6,0.1],loner:[-2.8,0]},yuexian:{keeper:[-1],guard:[-1.7,0],snuff:[-2.4,0.1],loner:[1.7,0]},miniang:{keeper:[-12.4],guard:[-5.6,0],snuff:[-4.3,0],loner:[-2.9,0]},dengyidao:{keeper:[9.1],guard:[3.5,-0.1],snuff:[6.6,0],loner:[4.7,0]},lanshuai:{keeper:[16.1],guard:[5.5,-0.1],snuff:[5.1,0],loner:[11.6,0]},wuyang:{keeper:[7],guard:[2.5,0.1],snuff:[4.2,0],loner:[4,0]},houyuan:{keeper:[-6],guard:[-11.2,0],snuff:[-8,0.1],loner:[-4.2,0]},dinggou:{keeper:[-9.9],guard:[-7.8,0],snuff:[-4.5,0],loner:[-2.8,0]},fuzai:{keeper:[10.3],guard:[2.8,-0.1],snuff:[6.9,0.1],loner:[1.5,0]},yanji:{keeper:[11.3],guard:[-1,0],snuff:[0.2,0],loner:[-0.1,0]},chending:{keeper:[1.4],guard:[1.1,0],snuff:[0.1,0],loner:[1.1,0]},jianghuan:{keeper:[17.1],guard:[6.1,0],snuff:[8,-0.1],loner:[3.8,0]},cenzao:{keeper:[-1.4],guard:[-0.6,0],snuff:[-1,0.1],loner:[-0.7,0]},douhan:{keeper:[6.9],guard:[3.2,0.1],snuff:[4.5,0],loner:[1.9,0]},jingkuan:{keeper:[4],guard:[0.5,-0.1],snuff:[0.5,0],loner:[4.1,0]},shachong:{keeper:[13.1],guard:[1.9,0.1],snuff:[3.5,0],loner:[4.4,0]},niebanjia:{keeper:[-2.8],guard:[7,-0.1],snuff:[3.5,0],loner:[1.6,0]},changxu:{keeper:[-5.2],guard:[8.8,0.1],snuff:[0.6,0],loner:[2,0]},yuezongyan:{keeper:[9.3],guard:[4.3,0.2],snuff:[6.1,-0.1],loner:[3.4,0]},qiaoqian:{keeper:[-10.6],guard:[0.7,0],snuff:[-4.5,0],loner:[-2.7,0]},suifeng:{keeper:[-6.3],guard:[-2.5,0.1],snuff:[-2.2,0],loner:[-2.5,0]},bujie:{keeper:[17.3],guard:[3.8,-0.1],snuff:[9.8,0],loner:[0.8,0]},qinjie:{keeper:[-0.6],guard:[3.3,0.1],snuff:[3.9,0.1],loner:[-0.5,0]},shangtao:{keeper:[12.7],guard:[6.3,0],snuff:[6.7,0],loner:[5,0]}};
CD.FAC = {法: '#3a72d8', 刺: '#8a4fd6', 战: '#c8432a', 射: '#c98a14', 辅: '#23936a', 坦: '#64727c'};
if (typeof module !== 'undefined') module.exports = CD;
})(typeof window !== 'undefined' ? window : globalThis);
