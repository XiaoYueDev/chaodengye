// node test/battle.js
'use strict';
const assert = require('node:assert/strict');
const CD = require('../js/engine.js');
require('../js/heroes.js');
const A = require('../js/audio.js');
const {battle} = require('../js/battle.js');
const me = {}, other = {};
for (const t of ['draw','discard']) {
  const event = {t, n: 3, cs: [1,2,3]};
  assert.equal(A.cues({...event, p: me}, me).length, 1);
  assert.equal(A.cues({...event, p: other}, me).length, 0);
}
assert.deepEqual(A.cues({t:'turn', p:other},me), []);
assert.equal(A.cues({t:'turn', p:me},me)[0][0], 'my');
for (const t of ['dying','die','heal','judge','judged','fac','cast','pick']) {
  assert.equal(A.cues({t, p:other},me).length, 1);
}
const flush = () => new Promise(resolve => setImmediate(resolve));
async function run(total) {
  const list = [], spans = [];
  const ac = {
    currentTime: 0,
    createGain: () => ({connect() {}, gain:{setValueAtTime(){}, linearRampToValueAtTime(){}, cancelScheduledValues(){}}}),
    createBufferSource: () => ({
      connect(){}, start(t){ assert(this.loop); this.span = {t, end:Infinity}; spans.push(this.span); },
      stop(t){ this.span.end = t; }
    })
  };
  let fail = true;
  const m = battle(ac, {}, async key => {
    if (fail) { fail = false; throw Error('offline'); }
    list.push(key);
    return {duration: {harbor:120, alley:148, mist:112, current:148, shadows:148, surge:100}[key]};
  }, total);
  for (let i = 0; i < 1800; i++) {
    ac.currentTime = i;
    if (i === 900) m.event({t:'die',left:total === 8 ? 4 : 3});
    if (i === 1260) m.event({t:'die',left:2});
    if (i >= 340 && i < 680 && i % 8 === 0) m.event({t:'dmg'});
    m.step(); await flush();
    if (i < 1260) assert(!list.includes('surge'));
    const playing = spans.filter(s => s.end > i).length;
    if (i >= 15) assert(playing >= 1 && playing <= 2);
  }
  assert.equal(list[0],'harbor');
  assert.equal(new Set(list).size,6);
  for (let i=1; i<list.length; i++) {
    assert.notEqual(list[i-1],list[i]);
    assert(spans[i].t - spans[i-1].t >= 90);
  }
  m.stop(); assert(spans.every(s=>s.end < 1800));
  const late = battle(ac, {}, async () => ({duration:120}), total);
  late.step(); late.stop(); await flush();
  assert.equal(spans.length,list.length);
  console.log(total, list.join(' → '));
}
// 断线回来时只剩两人：开局曲至少放满 90 秒，然后进双人曲
async function back() {
  const list = [], ac = {currentTime: 0, createGain: () => ({connect() {}, gain: {setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}}}), createBufferSource: () => ({connect() {}, start() {}, stop() {}})};
  const m = battle(ac, {}, async k => { list.push([k, ac.currentTime]); return {duration: 120}; }, 8, 2);
  for (let i = 0; i < 100; i++) { ac.currentTime = i; m.step(); await flush(); }
  assert.deepEqual(list, [['harbor', 0], ['surge', 90]]);
}
(async () => { await run(5); await run(8); await back(); })().catch(err=>{ console.error(err); process.exitCode=1; });
