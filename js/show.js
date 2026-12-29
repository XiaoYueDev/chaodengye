/* 人物展览：跟着《同上灯楼》一句一人地放。点“全部角色”才取这个文件。
   时间是歌里的秒数；换了歌要重新对。GUESTS 是歌里唱到、还没做进游戏的人，只有故事，没有技能和立绘，不会进选将。
   他们上线时，js/heroes.js 里用同一个 id，再把这里的一条挪到 BRIEF，展览会自动换成立绘。 */
(function (CD) {
'use strict';
/* 一句话来历。整篇在 world.js 的 TALES */
const BRIEF = {
  axu: '替人把没回来的船名写在风筝上，风从哪里来，她最先知道',
  ali: '每年换长灯的灯罩，在旧罩子里见过八个从里面按上去的手印',
  guting: '满屋的钟都准，只有丈夫出海那天停下的怀表，她一直不肯上弦',
  luoqi: '幼年被父亲押上赌桌，如今自己坐庄。《借灯契》就在她袖子里',
  jiugao: '敲破晓钟四十年，只有一回迟了半刻，救了一个人，也淹了两条街',
  wenbo: '五十年前逃出沉屋湾，靠一碗没收钱的粥活下来，从此灶火没断过',
  shigong: '码头上力气最大的人，像父亲当年那样，用背顶住过要塌的北堤',
  leidatong: '烟火放一整夜，是为了让底下的人不去看灯楼上在争什么',
  baidu: '摆渡两岸，从沉屋湾接人出来，两头都不收船钱',
  shenxian: '师兄在三年前的潮灯夜失踪，她照他的样子刻了木偶，要去沉屋湾的水底找人',
  songxiao: '雾夜在防波堤上吹箫引船，从铃声里认得出每一条船',
  jitong: '她的伞能挡雨、挡浪、挡刀。伞骨里藏着一支短箭，是给父亲报仇用的，仇人却早已老得不认得她',
  yanguan: '沉屋湾沉的那夜，他拿铜盾卡住了港门，此后被降三级，仍守这道门',
  lugeng: '打了二十年更，前年冬至起，街灯隔几夜就自己灭一盏，他没敢上报',
  tiange: '城里的街巷是她拿石灰画出来的。她能让一个人在自己画的格子里走上一整天',
  jichi: '手下的工人大半是她自己拧出来的小机械。她牵头造第二盏灯，已经失败了六次',
  jiazhen: '专替贵人出席不想去的场合。演得太像，有一位贵人已经三年没露过真面',
  zhaisheng: '等风能等一上午，风一到就从沙丘上跳下去。他想知道从天上看，海到底少了多少',
  yindi: '从司灯监一滴一滴地往外偷油，送回熬油人的家里。上个月顺手多拿了一张旧纸，转天就输在了赌桌上',
  fuzai: '考了十一回司灯监，落榜十一回，每次都说“再来”。考官已经换了四任',
  ouhe: '他一喊号子，全船人的劲就往一处使。风浪里大家看不见他，听见了就不怕',
  sufu: '天生看不见，在雾里反而比谁都走得稳。你走你的，她搭着你，替你听四周'
};
const GUESTS = {
  panshen: {n: '潘深', title: '捞屋人', fac: '刺', line: '你家的门牌，我认得。', at: '湾', heart: '熄', brief: '潜下去替人找回淹掉的家当。他自家的屋子在最深处，门还锁着，他从没打开过',
    past: '湾里谁家淹了，忘了东西，都去找潘深。他能在水底待一炷香的工夫，一只镯子，一本账，一匹没做完的布，都给取上来。\n“他家干这个，是从太祖爷起的头。”\n“大潮那夜，咱们湾的灯头一个灭，水跟着就上来了。他太祖爷一只手端着火，一只手抱着灯座，正要上船，有个孩子从屋檐上滑下来。他伸手去接，灯座就掉水里了。”\n“孩子呢？”\n“活了呀。”\n太祖爷往后年年下去找，找到死也没找着。儿子找，孙子找，灯座没影，别人家的东西倒捞上来一堆，慢慢地就成了营生。去年入秋以后，长灯港那边传，胭脂巷有只灯座亮过。潘深划船去打听了三回，人人都听说过，没有一个说得出在谁手里。\n水底的街他熟。门都开着，桌椅浮在梁边，像刚散了席。拐几个弯，有一扇门是锁着的，那是他从前的家。钥匙挂在他脖子上，挨着骨哨。\n湾里人只晓得他替那么多人捞东西，从来不捞自己家的，问他，他就说没空。没有人晓得门是他锁的。那天他跟父亲吵架，父亲不肯走，说水上不来。他说，那你就守着吧，从外头把门锁了，想叫老头子着急，软下来求他。他划船出去兜了一圈。就一圈。\n如今他下水，常在那扇门外头停着，手掌贴着门板，停到胸口发疼。\n岸上等着取东西的人就说，今天怎么这样久。一会儿水面冒了泡，他上来了，手里举着人家要的那只镯子。'},
  jichanggeng: {n: '计长庚', title: '算盘先生', fac: '法', line: '还差一颗珠子，就齐了。', at: '城', heart: '守', brief: '账上的油是满的，库里的桶是空的。他算出来今年的油只够烧到寅时，把这笔账多算了五遍',
    past: '【司灯监账房名册】计长庚，任职三十年，无差错。手净。\n【灯油总账】存油可烧至卯时，尚有富余。各项相符。\n【核账人批】太平了些。\n【油库点验】计长庚提灯入库，逐桶敲之。前三排满。自第四排起，声空。\n【复算】以敲得之数重算，自傍晚至半夜，得：寅时。长灯须烧至卯时，天方亮。差一个时辰。｜再算，寅时。再算，寅时。共五遍，皆寅时。\n【历年旧账，某年册，末行】有刮改一处，极薄，对光可见。原数亦差一个时辰。经手人：计某，即长庚之父。\n【该年潮灯夜记录】灯燃至天明，无异常。\n【该年人事】账房计某，当夜未归。次日有人送还算盘一把，缺珠一颗。\n【本年核账单，结论栏】｜（写：所差一时辰，系有人以他物补足。涂去。）｜（写：待查。）\n计长庚将算盘横在胸前，拨了一下空着的那根轴。随后收好旧账，按年份放回架上，吹灯，锁库。'},
  zhengzhi: {n: '郑直', title: '新来的堰丁', fac: '战', line: '让开，我来！', at: '堰', heart: '守', brief: '上工第三天就遇上决口，抱着沙袋第一个跳下去。老堰丁说他傻，又都记住了他的名字',
    past: '管衣裳的说：这号衣是照别人身量做的，长了一截，你先凑合着穿。做堰丁的，头三年走一半，改它干啥。\n老堰丁说：他上工第三天，北段决了口。咱都在那儿喊，等船，等石料。他抱个沙袋，扑通就下去了。\n郑直说：那水真硬，跟一头撞牛身上似的。我没站住，冲出去老远，爬回来又跳。\n一个闸下的说：他跳到第三回，我骂了一声，也跟着跳了。我骂的啥？不能学。\n一个闸上的说：后来水里站了二十七个，胳膊挎着胳膊。我左边那个是闸下的，平常我都不搭理他。\n老堰丁说：口子堵上了，我揪着他领子问，你会水不？他说不会。我瞪了他半天，气得……反正我背过身去了。你们爱说我笑就笑，爱说我哭就哭。\n管衣裳的说：当天夜里不知谁把他那号衣拿去改了，袖子收两寸，下摆收一寸，针脚粗得跟蜈蚣爬似的。不是我改的。\n郑直说：第二天穿上正好。衣襟里头还缝着个名字，洗得发白了，不是我的。我没拆。\n老堰丁说：如今锣一响，他往下跳之前，先拿手按按那块衣襟。按完了还得把鞋脱了，摆齐，说鞋是新的。'},
  manger: {n: '莽二', title: '穿熊皮的', fac: '刺', line: '披上皮，就别叫我名字。', at: '岭', heart: '守', brief: '熊是救过他的那头，老死以后留了皮给他。穿上时他胆子大，脱下来连杀鸡都不敢',
    past: '我杀不了鸡。刀攥在手里，鸡看着我，我就把刀放下，去给它抓了一把米。\n我十二岁那年，大雪封山，掉进了熊洞。里头躺着一头老熊，睁开一只眼看看我，又闭上了。我靠着它坐了一夜。它的心跳又慢又沉，像很深的井底下有人在捣米。我数着数着，自己的也慢下来了。\n以后每年冬天我都去，带点蜂蜜。最后一年它没有睁眼，把爪子搭在我膝盖上。开春我把它埋了，皮留了下来。\n狼进村那夜，我躲在门后发抖。皮怎么到我身上的，我不晓得。上头还有洞里的味道。我又听见那个捣米的声音了，又慢又沉，我想，它回来了。听了好一会儿，才发觉是从我自己胸口里出来的。\n后头的事，我真的记不清。早上起来，雪地上全是狼的脚印，都朝着山外去。中间有没有别的脚印，他们没告诉我，我也没问。\n他们都夸我胆子大。我说是它，不是我。他们就笑。\n我坐在村口，把皮脱下来抱着，捏捏它的耳朵，把上头的雪一点一点掸掉。'},
  denghua: {n: '灯花', title: '盐原灯灵', fac: '战', line: '你在哪儿？我这就到！', at: '原', heart: '熄', brief: '盐原还是海的时候，他专照夜归的渔船。认准了谁，隔多远都要送到家',
    past: '很久很久以前，盐原还不是盐原，是一片海。海边有一盏灯，叫灯花。\n灯花每天晚上送渔船回家。他挑中一条船，就一直照着它，照它绕过石头，照它进港，照着渔夫走上自己家的台阶。门开了，他才转过去，找下一条船。那时候他不知道累，也不知道自己是谁。\n有一天，他正照着一条小船。船上有个年轻人在唱歌，离岸还有二里。忽然，海走了。水从船底下一下子抽走，好像有人抽掉了一张席子。船歪了，歌也停了。\n灯花使劲地亮，使劲地亮，亮到后来，什么也看不见了。\n过了很久很久，盐原的人把灯座供在一条搁浅的船上。有一年下了雨，甲板上积了水。灯花往水里一看，看见一张脸。他认得，是那个唱歌的年轻人。\n从那以后，灯花老是在走路。走几步，就回头招招手，短褂上的盐花簌簌地往下掉。\n“你在等谁呀？”别的灯灵问他。\n“我在送人，”灯花说，“还有二里。”\n今年的潮灯夜，有人用布裹着灯座，把他带到了长灯港。满街都是灯，满街都是回家的人。有一个小孩和大人走散了，站在路口哭。\n灯花蹲下来，问他家在哪里，伸出了手。小孩擦擦鼻涕，把手放了上去，手里还黏着半块糖。'},
  douhan: {n: '窦寒', title: '冰窖主', fac: '法', line: '别出声，冰会裂。', at: '冻', heart: '熄', brief: '管着北边最大的冰窖，夏天往九处送冰。她丈夫的船冻在外海，她每年去看一次，不让人凿',
    past: '北边最大的冰窖，窦寒管。夏天冰送到九处。南方的孩子舔着说，真甜。冰没有味道。\n那年丈夫答应赶回来吃饺子。船冻在外海，离岸三里。早晨人们看见了，灯挂着，帆张着，像马上要到。\n凿冰的人来了。她拦在前头，说，不许凿。\n都当她伤心，她没有解释。\n那天夜里她一个人走过去，擦掉窗上的雪。他坐在桌前，低着头，给她写信。笔尖离纸还有一点。灯光也冻住了，照着他半边脸。\n字小。她看清了末一句的前半截：等我到了家，便\n冰要是化了，那句话就写完了。手会落下去，灯会灭。\n她每年去一次，带一块擦窗的布。\n今年海比往年暖。她把手贴在船舷上，底下很深的地方，细细地响了一声。\n她把窗擦干净，布冻硬了，折不起来，她夹在胳膊底下带了回去。'},
};
/* [开始的秒数, 画面, 歌词]。画面：一个 id 是单人；几个 id 是群像；@ 开头是场景（art/s-*.webp）；空的是片名。单人的背景是那句歌词的场景（art/v-角色id.webp），主体画在哪边由 tools/draw.py 定：排在第单数个的立绘在右、场景主体在左，双数的反过来；没有立绘的人场景主体就在立绘的位置 */
const V1 = 'axu ali guting luoqi jiugao wenbo shigong leidatong baidu shenxian songxiao jitong yanguan lugeng panshen jichanggeng'.split(' '), V2 = 'tiange fuzai jichi jiazhen zhengzhi zhaisheng ouhe manger denghua yindi douhan sufu'.split(' '), ALL = [...V1, ...V2];
const solo = (ids, rows) => rows.map(([t, w], i) => [t, [ids[i]], w]), CH = ['一人一盏灯，一灯一锋芒', '百家的故事，烧成一片光', '潮来就迎浪，楼高就敢上', '今夜同登场，各凭胆量'];
const chorus = (ids, ts) => ts.map((t, i) => { const n = ids.length / 4; return [t, ids.slice(i * n, i * n + n), CH[i]]; });
const CUES = [[0, '', ''],
  ...solo(V1, [[18, '红风筝背在肩上，线不肯放'], [21.2, '琉璃吹得薄如霜，一敲就响'], [24.88, '怀表停在那天，等一人归航'], [28.16, '金簪一插，满桌筹码推上'], [32.08, '四十年钟声，敲开雾茫茫'], [35.36, '一碗热粥，暖过整条街巷'], [38.8, '塌下来的堤，我用肩来扛'], [42.4, '捂住耳朵，烟花开满天上'],
    [46.32, '一支长桨，渡过两岸苍茫'], [49.44, '丝线牵着木偶，影子一双'], [52.8, '箫声穿雾，引船回到岸旁'], [56.16, '伞骨藏箭，替人挡住风浪'], [60.48, '铜盾一横，港门为谁敞'], [63.52, '铜锣一声，街灯一盏盏亮'], [66.88, '捞遍满湾家当，自家门不敢望'], [69.92, '灯油算了五遍，烧不到天亮']]),
  [74.24, '@steps', '四十九级台阶，踏着潮声上'], [77.6, '@climb', '没有人回头，没有人退让'], [81.12, '@names', '今夜每个名字，都要被灯照亮'],
  ...chorus(V1, [88.64, 92, 95.44, 98.8]), [103.5, '@river', ''],
  ...solo(V2, [[116.72, '石灰一线，画穿六道高墙'], [119.76, '落榜十一回，提笔再来一场'], [123.28, '六盏灯都灭了，再造第七盏光'], [126.72, '换张面孔，戏里谁在吟唱'], [130.32, '堤决口那天，抱着沙袋先上'], [133.84, '沙丘纵身，风起就能飞翔'],
    [137.44, '一声号子，压过滔天巨浪'], [140.48, '披上旧熊皮，才敢站在前方'], [144.48, '夜归的渔船，隔多远都护航'], [148, '一滴灯油，带给远方的娘'], [151.52, '冰封那条船，她年年去守望'], [154.64, '看不见的人，替你听遍四方']]),
  [158.72, '@steps', '四十九级台阶，踏着潮声上'], [162.32, '@climb', '没有人回头，没有人退让'], [165.84, '@names', '今夜每个名字，都要被灯照亮'],
  ...chorus(V2, [173.36, 176.72, 180.16, 183.52]), [188.3, '@band', ''],
  [200.96, '@keep', '有人想守住，这一港灯光'], [204.48, '@home', '有人想带走，一点火回乡'], [208, '@moon', '有人想熄灯，看海上月亮'], [211.76, '@heart', '有人把答案，压在心上'], [215.28, '@eight', '没有谁是恶人，没有谁该退场'],
  ...chorus(ALL, [222.8, 226.08, 229.36, 232.88]), [236.4, ALL, '落灯也不忘，彼此的模样'], [239.44, '@tide', '来年潮未灭，楼下潮正涨'], [243.2, '@door', '下一位登楼的人，请登场']];

/* k 是工具：HEROES、FAC、ART、SND、PLACES、soon（没有立绘时的占位）、read（读全文）、reading（故事是不是开着） */
let stop = null;
function play(box, k) {
  if (stop) stop(); const who = id => k.HEROES[id] || GUESTS[id], at = id => k.PLACES[(CD.TALES[id] || GUESTS[id]).at], src = k.ART.src;
  const pic = (id, big) => k.HEROES[id] ? `<span class="pp" style="background-image:url(${src('h-' + id)})"><img src="${src((big ? 'f-' : 'h-') + id)}" alt="${who(id).n}"></span>` : `<span class="pp">${k.soon(GUESTS[id])}</span>`;
  const scene = n => `<i class="pbg" style="background-image:url(${src(n)})"></i>`;
  const one = id => { const h = who(id), P = at(id); return `${scene('v-' + id)}${k.HEROES[id] ? `<div class="pfig">${pic(id, true)}</div>` : '<b class="wait">待加入游戏</b>'}<button class="ptx" style="--f:${k.FAC[h.fac]}" data-id="${id}"><em>${P.n}</em><b>${h.n}</b><i>${h.title}</i><span>${BRIEF[id] || GUESTS[id].brief}。</span><u>读全文</u></button>`; };
  const many = ids => `${scene('bg')}<div class="pwall n${ids.length}">${ids.map((id, i) => `<div style="--i:${i}">${pic(id, ids.length < 5)}<b>${who(id).n}</b></div>`).join('')}</div>`;
  const view = c => !c[1] ? `${scene('bg')}<div class="pname"><b>同上灯楼</b><span>潮灯夜 · 人物展览</span></div>` : Array.isArray(c[1]) ? c[1].length > 1 ? many(c[1]) : one(c[1][0]) : scene('s-' + c[1].slice(1));
  const need = c => !Array.isArray(c[1]) ? [c[1] ? 's-' + c[1].slice(1) : 'bg'] : c[1].flatMap(id => [...(c[1].length < 2 ? ['v-' + id] : []), ...(k.HEROES[id] ? c[1].length < 5 ? ['h-' + id, 'f-' + id] : ['h-' + id] : []), ...(c[1].length > 1 && !k.HEROES[id] ? ['w-' + at(id).art] : [])]);
  box.innerHTML = '<div class="pst"></div><p class="ply" aria-live="off"></p><p class="phint">点击画面空白处退出展览</p><i class="pbar"></i>'; const [st, ly, , bar] = box.children, got = new Set();
  let n = -1, t = 0, last = performance.now(), began = last, held = false, raf = 0;
  const end = CUES[CUES.length - 1][0] + 9;
  function turn(i) {
    const c = CUES[i], old = CUES[n]; n = i;
    if (!old || String(old[1]) !== String(c[1])) { for (const e of st.children) { e.classList.add('out'); setTimeout(() => e.remove(), 700); } const s = document.createElement('section'); s.className = Array.isArray(c[1]) && c[1].length === 1 ? 'solo ' + (ALL.indexOf(c[1][0]) % 2 ? 'rt' : 'lf') + (k.HEROES[c[1][0]] ? '' : ' none') : ''; s.innerHTML = view(c); st.append(s); }
    ly.textContent = c[2]; ly.style.animation = 'none'; void ly.offsetWidth; ly.style.animation = '';
    k.ART.load([1, 2, 3].flatMap(d => need(CUES[(i + d) % CUES.length])).filter(x => !got.has(x) && got.add(x)));
  }
  function tick(now) {
    raf = requestAnimationFrame(tick); const dt = Math.min(.5, (now - last) / 1000); last = now;
    if (held) { if (k.reading()) return; held = false; k.SND.hold(false); began = now; }
    const p = k.SND.spot('heroes'); // 歌放到第几秒。关了声音、或歌取不到，就自己计时
    if (p !== null) t = p; else if (k.SND.quiet('heroes') || now - began > 15000 || t > 0 && now - began > 4000) t = (t + dt) % end;
    bar.style.transform = `scaleX(${Math.min(1, t / end)})`; let i = CUES.length - 1; while (i && CUES[i][0] - .2 > t) i--; if (i !== n) turn(i);
  }
  box.hidden = false; box.focus({preventScroll: true}); k.SND.again('heroes'); raf = requestAnimationFrame(tick);
  box.onclick = e => { const b = e.target.closest('.ptx'); if (b) { held = true; k.SND.hold(true); k.read(b.dataset.id); } else stop(); };
  const key = e => { if (e.key === 'Escape' && !held) stop(); }; document.addEventListener('keydown', key);
  stop = () => { cancelAnimationFrame(raf); document.removeEventListener('keydown', key); if (held) k.SND.hold(false); box.hidden = true; box.innerHTML = ''; stop = null; };
}
CD.SHOW = {BRIEF, GUESTS, CUES, play};
if (typeof module !== 'undefined') module.exports = CD.SHOW;
})((typeof window !== 'undefined' ? window : globalThis).CD);
