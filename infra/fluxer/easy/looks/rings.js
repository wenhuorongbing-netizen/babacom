// 来电铃声，用代码现场合成，没有用别人的素材。studio 和 WAV 的写法在 ../sounds/starters.js。每段放完接着从头放，所以末尾留了空。
const tunes = {
  两声() {
    const o = studio(3);
    [660, 880].forEach((f, i) => o.tone('sine', i * .3, .26, .6, [[0, f]]));
    return o.startRendering();
  },
  上行() {
    const o = studio(2.8);
    [523, 659, 988].forEach((f, i) => o.tone('triangle', i * .16, i === 2 ? .9 : .15, .55, [[0, f]], 5000));
    return o.startRendering();
  },
  琴键() {
    const o = studio(4);
    [392, 587, 740, 988, 880, 740, 587, 740].forEach((f, i) => { o.tone('triangle', i * .19, .42, .4, [[0, f]], 3200); o.tone('sine', i * .19, .2, .15, [[0, f * 2]]); });
    return o.startRendering();
  },
  电话() {
    const o = studio(4);
    for (const start of [0, 1]) for (let i = 0; i < 16; i++) for (const f of [1330, 1680]) o.tone('triangle', start + i * .045, .04, .3, [[0, f]]);
    return o.startRendering();
  },
  水滴() {
    const o = studio(3);
    [[0, 1250], [.34, 940], [.5, 1500], [1.1, 1120]].forEach(([at, f]) => o.tone('sine', at, .16, .6, [[0, f], [.05, f * .62], [.16, f * .8]]));
    return o.startRendering();
  },
  远处() {
    const o = studio(3.6);
    [.6, .3, .15, .08, .04].forEach((volume, i) => { o.tone('sine', i * .42, .4, volume, [[0, 784]]); o.tone('sine', i * .42, .3, volume * .3, [[0, 1175]]); });
    return o.startRendering();
  },
};
