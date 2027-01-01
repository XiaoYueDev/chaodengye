/* 鼠标样式：五套图案，每套五种样子。用的时候才在浏览器里画成小图，交给 style.css 里的 --cd、--cp、--ch、--ct、--cn。只在用鼠标的设备上生效 */
(function (CD) {
  // 32 格画布，尖端落在 (2, 2)。样子：d 平时，p 可以点，h 看说明，t 选目标，n 不能点
  const K='#0b1d22',P='#fff3d6';
  const q=(x,y,f=P,c=K,r=6.2)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${K}" stroke-width="1.5"/><path d="M${x-2} ${y-1.4}c0-3 4.2-2.8 4.2-.3 0 1.7-2.1 1.5-2.1 3.1" fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/><circle cx="${x+.1}" cy="${y+3.6}" r="1.05" fill="${c}"/>`;
  const aim=(x,y)=>{const a=`M${x-4.3} ${y}a4.3 4.3 0 1 0 8.6 0a4.3 4.3 0 1 0-8.6 0M${x} ${y-7}v4M${x} ${y+3}v4M${x-7} ${y}h4M${x+3} ${y}h4`;return `<path d="${a}" fill="none" stroke="${K}" stroke-width="4.2" stroke-linecap="round"/><path d="${a}" fill="none" stroke="${P}" stroke-width="1.8" stroke-linecap="round"/>`};
  const no=(x,y)=>`<circle cx="${x}" cy="${y}" r="5.4" fill="#3a4a4e" stroke="${K}" stroke-width="1.5"/><path d="M${x-2.4} ${y-2.4}l4.8 4.8M${x+2.4} ${y-2.4}l-4.8 4.8" stroke="${P}" stroke-width="1.9" stroke-linecap="round"/>`;
  const spark=(x,y,s=1,f='#ffe9a8')=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0-5Q.7-.7 5 0Q.7.7 0 5Q-.7.7-5 0Q-.7-.7 0-5Z" fill="${f}" stroke="${K}" stroke-width="${1.2/s}" stroke-linejoin="round"/>`;
  const badge=(s,x=24,y=24)=>s=='h'?q(x,y):s=='t'?aim(22.6,22.6):s=='n'?no(x,y):'';

  // 一 铜箭
  function arrow(s){const[a,b,c]={p:['#fff0b8','#ffc23d','#fff'],n:['#9aa5a3','#6d7a7a','#b8c0bd']}[s]||['#ffe2a0','#d08a2c','#fff3d6'];
   return `<path d="M2.5 2.5L25.5 11.6L15.6 15.6L11.6 25.5Z" fill="${b}" stroke="${K}" stroke-width="2.6" stroke-linejoin="round"/><path d="M2.5 2.5L15.6 15.6L11.6 25.5Z" fill="${a}"/><path d="M6.4 5.2L21.5 11.3" stroke="${c}" stroke-width=".9" opacity=".8"/>`+(s=='p'?spark(23.6,23.4,1.25):badge(s))}
  // 二 灯火：火苗尖是落点
  function flame(s){
   if(s=='n')return `<path d="M3 3C8.5 5 6 9 10 10.5S12 16 15.5 17" fill="none" stroke="${K}" stroke-width="5" stroke-linecap="round"/><path d="M3 3C8.5 5 6 9 10 10.5S12 16 15.5 17" fill="none" stroke="#b9c3c0" stroke-width="2.4" stroke-linecap="round"/><path d="M15 17l7 7" stroke="${K}" stroke-width="6.4" stroke-linecap="round"/><path d="M15 17l7 7" stroke="#6d7a7a" stroke-width="3.4" stroke-linecap="round"/><circle cx="15.4" cy="17.4" r="1.6" fill="#d98a5a"/>`;
   const o=s=='p'?'#ff9a2e':'#ee6a2c',m=s=='p'?'#ffd257':'#ffb03e',f='M2.5 2.5C10.5 3.5 13 7.5 18 8.2C25 9.3 28 14.3 26.6 19.6C25.3 24.8 20 27.7 15 26.1C9.6 24.4 7.4 19.6 8.3 14.6C8.8 11 6 7.6 2.5 2.5Z';
   return `<path d="${f}" fill="${o}" stroke="${K}" stroke-width="2.4" stroke-linejoin="round"/><path d="M9.3 8.8C14 10.4 23.8 11.4 23.4 18.2C23 23.5 17 25 13.6 22.2C10 19 12.3 14.4 9.3 8.8Z" fill="${m}"/><path d="M14.3 14.4C17.6 15 20.8 16.6 20 19.5C19 22 15.4 21.8 14.6 19.4C14 17.6 15 16.4 14.3 14.4Z" fill="#fff6d2"/>`+(s=='p'?spark(25.8,5.8,.85)+spark(5.6,25.6,.72):badge(s,25,25))}
  // 三 提灯
  function lamp(s){const on=s!='n',b=s=='p'?'#ffc542':on?'#e8582f':'#5d6a6b',l=s=='p'?'#fff3b8':on?'#ff9a5a':'#7f8b8a',g=on?'#f2c469':'#8b9695';
   return `${s=='p'?'<circle cx="19" cy="19.5" r="12" fill="#ffc542" opacity=".32"/>':''}<path d="M3 3L21 8" stroke="${K}" stroke-width="5" stroke-linecap="round"/><path d="M18 8v4" stroke="${K}" stroke-width="3.4"/><path d="M3 3L21 8" stroke="${on?'#ffe2a0':'#a5aeab'}" stroke-width="2.2" stroke-linecap="round"/><path d="M18 8v4" stroke="${g}" stroke-width="1.2"/>
   <ellipse cx="18" cy="18.6" rx="8" ry="6.9" fill="${b}" stroke="${K}" stroke-width="1.8"/><ellipse cx="18" cy="18.6" rx="3.5" ry="6.2" fill="${l}"/><path d="M14.4 11.6h7.2M14.4 25.5h7.2" stroke="${K}" stroke-width="4" stroke-linecap="round"/><path d="M14.4 11.6h7.2M14.4 25.5h7.2" stroke="${g}" stroke-width="1.9" stroke-linecap="round"/><path d="M18 27v3.6" stroke="${K}" stroke-width="3.4" stroke-linecap="round"/><path d="M18 27v3.2" stroke="${g}" stroke-width="1.5" stroke-linecap="round"/>`+badge(s,25,24.6)}
  // 四 朱笔
  function brush(s){const on=s!='n',t=s=='p'?'#e2462a':on?'#24434b':'#8b9695',hi=s=='p'?'#ff9a78':on?'#6c98a0':'#b4bcba',w=on?'#e0b673':'#8f9997',w2=on?'#b17f3c':'#6d7a7a';
   return `<path d="M14 14L28 28" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M14 14L28 28" stroke="${w}" stroke-width="4.2" stroke-linecap="round"/><path d="M14.6 16.4L27 28.8" stroke="${w2}" stroke-width="1.4" stroke-linecap="round"/><path d="M20 22.4l2.4-2.4" stroke="${w2}" stroke-width="1.3"/>
   <path d="M2.5 2.5C5.5 4.2 9 2.8 12.6 4.2C16.8 5.9 18.4 8.8 16.4 11.6L11.6 16.4C8.8 18.4 5.9 16.8 4.2 12.6C2.8 9 4.2 5.5 2.5 2.5Z" fill="${t}" stroke="${s=='p'?K:P}" stroke-width="${s=='p'?2.2:1.5}" stroke-linejoin="round"/><path d="M7.4 5.6C10.6 5.4 13.4 6.6 14.4 9" fill="none" stroke="${hi}" stroke-width="1.4" stroke-linecap="round"/><path d="M10.8 16.8l6-6 2.4 2.4-6 6z" fill="${on?'#f2c469':'#a5aeab'}" stroke="${K}" stroke-width="1.4" stroke-linejoin="round"/>`+(s=='p'?spark(24,8,1):s=='h'?q(24.4,8):s=='t'?aim(22.8,9.2):s=='n'?no(25,8):'')}
  // 五 灯鱼：鱼嘴是落点
  function fish(s){
   if(s=='n'){const b='M10 10L23 23M12.5 17.5L17.5 12.5M16.5 21.5L21.5 16.5M23 23l6-1M23 23l-1 6';return `<path d="${b}" stroke="${K}" stroke-width="5" stroke-linecap="round" fill="none"/><path d="${b}" stroke="#c9d0cc" stroke-width="2.2" stroke-linecap="round"/><path d="M2.5 2.5C8 2.5 13 5 13.4 8.6L8.6 13.4C5 13 2.5 8 2.5 2.5Z" fill="#c9d0cc" stroke="${K}" stroke-width="2" stroke-linejoin="round"/><path d="M6.8 6l2 2M8.8 6l-2 2" stroke="${K}" stroke-width="1.1"/>`}
   const a=s=='p'?'#ffc23d':'#f3e6cc',c=s=='p'?'#f0702c':'#e2572f',f=s=='p'?'#ffe59a':'#ffb89a';
   return `<path d="M19 19C22 18 26 17.4 29.5 20.5C27 21.4 25.8 22.4 25.2 25.2C22.4 25.8 21.4 27 20.5 29.5C17.4 26 18 22 19 19Z" fill="${f}" stroke="${K}" stroke-width="1.8" stroke-linejoin="round"/><path d="M15.5 7.4C18.6 5.4 21.6 6 23.4 7.6C21.6 9 20.4 10.4 20 12.6ZM7.4 15.5C5.4 18.6 6 21.6 7.6 23.4C9 21.6 10.4 20.4 12.6 20Z" fill="${f}" stroke="${K}" stroke-width="1.6" stroke-linejoin="round"/>
   <path d="M2.5 2.5C10 2.2 17.5 5.4 20.3 11.6C21.8 15 21.8 18.4 21.4 21.4C18.4 21.8 15 21.8 11.6 20.3C5.4 17.5 2.2 10 2.5 2.5Z" fill="${a}" stroke="${K}" stroke-width="2" stroke-linejoin="round"/><path d="M9.5 4.2C14 5.4 18 7.8 19.6 12C17 13.8 13.6 12.6 12.2 10C11.2 8 10.8 6 9.5 4.2ZM11 15.6C13.4 14.6 16.4 16 16.8 20.4C14.8 20.4 13 19.8 11.4 19C10.4 18 10.2 16.6 11 15.6Z" fill="${c}"/><circle cx="7.6" cy="7.8" r="1.5" fill="${K}"/>`+(s=='p'?spark(26,8.4,.8):badge(s,25,25))}
  const SETS = {arrow: ['铜箭', arrow, '最像普通鼠标'], flame: ['灯火', flame, '不能点时，灯就灭了'], lamp: ['提灯', lamp, '可以点时，灯笼亮起来'], brush: ['朱笔', brush, '可以点时，笔头蘸上朱砂'], fish: ['灯鱼', fish, '不能点时，只剩鱼骨']};
  const BASE = {d: 'auto', p: 'pointer', h: 'help', t: 'pointer', n: 'not-allowed'};
  const svg = (k, s = 'd', z = 32) => `<svg xmlns="http://www.w3.org/2000/svg" width="${z}" height="${z}" viewBox="0 0 32 32" aria-hidden="true">${SETS[k][1](s)}</svg>`;
  const mq = typeof matchMedia === 'function' ? matchMedia('(hover:hover) and (pointer:fine)') : {matches: false};
  const png = (k, s, z) => new Promise((yes, no) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = z; c.getContext('2d').drawImage(i, 0, 0, z, z); yes(`url("${c.toDataURL()}")`); }; i.onerror = no; i.src = 'data:image/svg+xml,' + encodeURIComponent(svg(k, s, z)); });
  const made = {}; let want = '';
  const make = k => made[k] = made[k] || Promise.all(Object.keys(BASE).map(async s => {
    const [a, b] = await Promise.all([png(k, s, 32), png(k, s, 64)]), end = ` 2 2,${BASE[s]}`, set = `image-set(${a} 1x,${b} 2x)${end}`;
    return ['--c' + s, CSS.supports('cursor', set) ? set : a + end]; }));
  /* 换一套；空着就是系统自带的鼠标。画不出来时也退回系统鼠标 */
  async function use(k) {
    want = k = mq.matches && SETS[k] ? k : ''; let l = Object.keys(BASE).map(s => ['--c' + s, '']);
    if (k) try { l = await make(k); } catch (e) { delete made[k]; }
    if (want === k) for (const [n, v] of l) if (v) document.documentElement.style.setProperty(n, v); else document.documentElement.style.removeProperty(n);
  }
  /* 点一下，落点上泛两圈水波 */
  function wave(x, y) { const w = document.createElement('div'); w.className = 'wave'; w.style.left = x + 'px'; w.style.top = y + 'px'; w.innerHTML = '<i></i><i></i>'; document.body.append(w); setTimeout(() => w.remove(), 800); }
  CD.MOUSE = {SETS, svg, use, wave, mq};
})((typeof window !== 'undefined' ? window : globalThis).CD);
