// 算电脑选将用的表：随机发角色打很多局，看每名角色拿到各身份时的胜率比该身份的平均高多少，写回 js/heroes.js 的 CD.FIT；同时算选将建议用的 CD.SEAT（按身份和号位）。加了新角色或改了强度后跑一次。用法 node tools/fit.js [局数，默认 80000，约 10 分钟]
const {Worker, isMainThread, parentPort, workerData} = require('worker_threads'), fs = require('fs'), path = require('path');
require('../js/engine.js'); require('../js/heroes.js'); const CD = globalThis.CD;
if (!isMainThread) (async () => {
  const T = {};
  for (let g = workerData[0]; g < workerData[1]; g++) {
    let x = g * 7919 + 13; const R = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648, sh = a => { for (let i = a.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const roles = sh(CD.SETUPS[8].slice()), k = roles.indexOf('keeper'), G = new CD.Game({roles, heroes: sh(CD.HERO_IDS.slice()).slice(0, 8), seed: g, human: -1}); await G.run();
    for (const p of G.ps) { const t = (T[p.h.id] ||= {})[p.role] ||= [0, 0]; t[0]++; t[1] += G.won(p) ? 1 : 0; const q = (T[p.h.id].at ||= {})[p.role + ((p.i - k + 8) % 8 + 1)] ||= [0, 0]; q[0]++; q[1] += G.won(p) ? 1 : 0; }
  }
  parentPort.postMessage(T);
})();
else {
  const N = +process.argv[2] || 80000, W = Math.min(8, require('os').cpus().length), A = {}, S = {}, Q = {}, Z = {}; /* Q：角色在某身份某号位的场数和胜场；Z：全体角色的 */ let left = W;
  for (let i = 0; i < W; i++) new Worker(__filename, {workerData: [N * i / W | 0, N * (i + 1) / W | 0]}).on('error', e => { throw e; }).on('message', T => {
    for (const id in T) for (const r in T[id]) if (r !== 'at') for (const [o, k] of [[(A[id] ||= {}), r], [S, r]]) { const t = o[k] ||= [0, 0]; t[0] += T[id][r][0]; t[1] += T[id][r][1]; }
    for (const id in T) for (const k in T[id].at) for (const o of [Q[id] ||= {}, Z]) { const t = o[k] ||= [0, 0]; t[0] += T[id].at[k][0]; t[1] += T[id].at[k][1]; }
    if (--left) return;
    const F = {}; for (const id of CD.HERO_IDS) { F[id] = {}; for (const r in CD.ROLES) { const t = A[id]?.[r]; F[id][r] = t ? Math.round((t[1] / t[0] - S[r][1] / S[r][0]) * 100) : 0; } }
    const V = seats(Q, Z), f = path.join(__dirname, '../js/heroes.js'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^CD\.FIT = .*$/m, () => 'CD.FIT = ' + JSON.stringify(F).replace(/"/g, '') + ';').replace(/^CD\.SEAT = .*$/m, () => 'CD.SEAT = ' + JSON.stringify(V).replace(/"/g, '') + ';')); console.table(F);
  });
}
/* 每名角色每种身份两个数：胜率比平均高几个百分点、每往后坐一个号位再加几个（以 5 号位为准；掌灯人只坐 1 号位，没有第二个数）。
   分到每个号位的场次不多，偶然的高低会很大，所以按“真实差别有多大、误差有多大”往 0 收：场次越少，收得越多 */
function seats(Q, Z) {
  const V = {}, avg = k => Z[k][1] / Z[k][0], R = x => Math.round(x * 1000) / 10;
  for (const r in CD.ROLES) {
    const l = CD.HERO_IDS.map(id => { let n = 0, sum = 0, xx = 0, xy = 0; const at = r === 'keeper' ? [1] : [2, 3, 4, 5, 6, 7, 8], d = at.map(s => { const t = Q[id]?.[r + s] || [0, 0]; n += t[0]; sum += t[1] - t[0] * avg(r + s); return t; }), f = n ? sum / n : 0;
      at.forEach((s, i) => { xx += d[i][0] * (s - 5) ** 2; xy += (s - 5) * (d[i][1] - d[i][0] * (avg(r + s) + f)); }); const w = Z[r + at[0]][1] / Z[r + at[0]][0], v = w * (1 - w); return {id, f, fe: v / (n || 1), b: r === 'keeper' || !xx ? 0 : xy / xx, be: v / (xx || 1)}; });
    const tau = (k, e) => Math.max(0, l.reduce((a, x) => a + x[k] ** 2 - x[e], 0) / l.length), tf = tau('f', 'fe'), tb = tau('b', 'be');
    for (const x of l) (V[x.id] ||= {})[r] = r === 'keeper' ? [R(x.f * tf / (tf + x.fe))] : [R(x.f * tf / (tf + x.fe)), R(x.b * tb / (tb + x.be))];
    console.log(r, '角色间差别', R(Math.sqrt(tf)), '每个号位的差别', R(Math.sqrt(tb)), '误差', R(Math.sqrt(l[0].fe)), R(Math.sqrt(l[0].be)));
  }
  return V;
}
