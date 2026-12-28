// 对局配乐。每局独立计时，使用声卡时间，切到后台时随 AudioContext 暂停。
(function (CD) {
'use strict';
function choose(total, left, heat, history) {
  const last = history.at(-1);
  if (!last) return 'harbor';
  const duel = left <= 2, late = left <= (total === 8 ? 4 : 3);
  const pool = duel ? ['surge', 'shadows'] :
    late ? (heat >= 3 ? ['shadows', 'current', 'mist'] : ['mist', 'shadows', 'current']) :
    heat >= 3 ? ['current', 'mist', 'shadows', 'alley'] : ['alley', 'mist', 'harbor', 'current'];
  return pool.find(k => !history.slice(-2).includes(k)) || pool.find(k => k !== last);
}
function battle(ac, bus, fetchSong, total, left = total) {
  const time = () => ac.currentTime;
  let recent = [], history = [], active, loading = false, closed = false, retry = 0;
  const live = new Set();
  function retire(track, seconds) {
    const t = time(), gain = track.g.gain;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(track.level * Math.min(1, (t - track.start) / track.fade), t);
    gain.linearRampToValueAtTime(0, t + seconds);
    track.s.stop(t + seconds);
  }
  function event(e) {
    if (e.t === 'die') left = e.left;
    if (['die', 'dmg', 'dying'].includes(e.t)) recent.push(time());
    else if (e.t === 'skill') recent.push(time() - 20);
  }
  function step() {
    const t = time();
    if (closed || loading || t < retry) return;
    if (active && t < active.end - 10 && !(left <= 2 && !history.includes('surge') && t >= active.start + 90)) return;
    recent = recent.filter(x => t - x < 40);
    const key = choose(total, left, recent.length, history);
    loading = true;
    fetchSong(key).then(buffer => {
      if (closed) return;
      const start = time(), fade = active ? 10 : 2;
      const s = ac.createBufferSource(), g = ac.createGain();
      // 慢网时旧曲继续循环，下一首解码成功才交叉淡化。
      s.buffer = buffer; s.loop = true;
      const level = {harbor: 1.1, alley: .9, mist: 1.1, current: 1, shadows: 1.1, surge: 1.2}[key];
      g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(level, start + fade);
      const track = {s, g, level, start, fade, end: start + buffer.duration};
      s.connect(g); g.connect(bus); s.onended = () => { live.delete(track); g.disconnect(); };
      s.start(start); live.add(track);
      if (active) retire(active, fade);
      active = track; history = history.slice(-1).concat(key);
    }).catch(() => { retry = time() + 15; }).finally(() => { loading = false; });
  }
  return {step, event, get playing() { return !!active; }, stop() {
    closed = true;
    for (const tr of live) {
      const t = time(), gain = tr.g.gain;
      if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t);
      else { const v = gain.value; gain.cancelScheduledValues(t); gain.setValueAtTime(v, t); }
      gain.linearRampToValueAtTime(0, t + .6); tr.s.stop(t + .61);
    }
  }};
}
CD.battle = battle;
if (typeof module !== 'undefined') module.exports = {choose, battle};
})(globalThis.CD);
