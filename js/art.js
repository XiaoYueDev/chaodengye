/* 美术：图片在 art/ 里。用 svg 包一层，尺寸和裁切跟着版式走 */
(function (root) {
'use strict';
const CD = root.CD, A = CD.ART = {};
A.src = n => `art/${n}.webp?v=${CD.VER[n]}`;
const pic = (n, box, w, h) => `<svg viewBox="${box}" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><image href="${A.src(n)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/></svg>`;
/* 手牌和徽记各拼在一张大图里，取其中一格 */
const cell = (n, k) => { const s = CD.SHEETS[n], i = s.k.indexOf(k); return pic(n, `${i % s.cols * 64} ${(i / s.cols | 0) * 64} 64 64`, s.cols * 64, s.rows * 64); };
/* 小圆头像只取脸：左上角 x、y 和边长，按 200×240 的画面量 */
const FACE = {niebanjia: [32, 14, 98], jianghuan: [62, 43, 100], wenbo: [67, 0, 100], sufu: [76, 18, 100], yanguan: [30, 8, 105], yuexian: [88, 2, 90], ronghui: [22, 4, 100], leidatong: [72, 12, 100], houyuan: [50, 16, 106], jiugao: [20, 28, 105], lupiao: [58, 20, 90], yinxuan: [88, 34, 100], fuzai: [84, 14, 104], douhan: [28, 42, 100]};
A.cx = id => { const [x, , s] = FACE[id] || [50, 20, 110]; return (x + s / 2) / 200; }; // 脸在画面里的横向位置，0 到 1
A.portrait = id => pic('h-' + id, '0 0 200 240', 200, 240);
A.thumb = id => `<img src="${A.src('h-' + id)}" width="200" height="240" loading="lazy" decoding="async" alt="">`;
/* 整张角色牌的取景，默认用全图。人物画得低、会被技能栏盖住的，往下取一块放大 */
const FULL = {jianghuan: '0 270 742 1068'};
/* 大图载完之前，先用小图垫着 */
A.full = id => `<i class="lq" style="background-image:url(${A.src('h-' + id)})"></i>` + pic('f-' + id, FULL[id] || '0 0 930 1338', 930, 1338);
A.face = id => { const [x, y, s] = FACE[id] || [50, 20, 110]; return pic('h-' + id, `${x} ${y} ${s} ${s}`, 200, 240); };
A.icon = k => cell('cards', k);
A.mark = k => cell('marks', k); // 身份徽记和弹窗配图
A.scene = () => `<img src="${A.src('bg')}" alt="">`;
A.load = names => names.forEach(n => { new Image().src = A.src(n); });
})(typeof window !== 'undefined' ? window : globalThis);
