// 现成的几个声音，用代码现场合成，没有用别人的素材。
const RATE = 32000, LOUD = .6;
const peak = d => d.reduce((m, x) => Math.max(m, Math.abs(x)), .01); // 都调到差不多响
// 单声道 WAV，音量调到差不多大
function asWav(d) {
  const top = peak(d), end = RATE / 50;
  const v = new DataView(new ArrayBuffer(44 + d.length * 2)), word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt()));
  word(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, d.length * 2, true);
  d.forEach((x, i) => v.setInt16(44 + i * 2, x / top * LOUD * 32767 * Math.min(1, (d.length - i) / end), true));
  return v;
}
function studio(seconds) {
  const o = new OfflineAudioContext(1, seconds * RATE, RATE);
  // 一个音。pitch 是 [秒, 频率] 的列表，中间平滑滑过去
  o.tone = (type, at, length, volume, pitch, cut = 16000) => {
    const osc = new OscillatorNode(o, { type }), low = new BiquadFilterNode(o, { frequency: Math.min(cut, RATE / 2) }), gain = new GainNode(o, { gain: 0 });
    pitch.forEach(([t, f], i) => (i ? osc.frequency.exponentialRampToValueAtTime(f, at + t) : osc.frequency.setValueAtTime(f, at + t)));
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + .01);
    gain.gain.setValueAtTime(volume, at + length * .6);
    gain.gain.linearRampToValueAtTime(0, at + length);
    osc.connect(low).connect(gain).connect(o.destination);
    osc.start(at);
    osc.stop(at + length);
  };
  return o;
}
const starters = {
  登场() {
    const o = studio(1.6);
    for (const at of [0, .14, .28]) o.tone('sawtooth', at, .12, .5, [[0, 392]], 2400);
    for (const f of [523, 659, 784]) o.tone('sawtooth', .42, 1.1, .3, [[0, f]], 2800);
    return o.startRendering();
  },
  漂亮() {
    const o = studio(1);
    [1047, 1319, 1568, 2093].forEach((f, i) => o.tone('triangle', i * .08, i === 3 ? .7 : .12, .6, [[0, f]]));
    return o.startRendering();
  },
  完了() {
    const o = studio(2.6);
    [294, 277, 262].forEach((f, i) => o.tone('sawtooth', i * .4, .36, .5, [[0, f], [.36, f * .97]], 1100));
    o.tone('sawtooth', 1.2, 1.3, .5, [[0, 247], [.3, 240], [.5, 250], [.7, 238], [.9, 246], [1.3, 208]], 1100);
    return o.startRendering();
  },
  冷场() {
    const o = studio(3);
    for (const at of [.1, .9, 1.1, 2.1]) for (let i = 0; i < 4; i++) o.tone('sine', at + i * .045, .03, .5, [[0, 4400], [.03, 4700]]);
    return o.startRendering();
  },
  鼓掌() {
    const o = studio(3), noise = new AudioBuffer({ length: RATE, sampleRate: RATE }), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (let i = 0; i < 220; i++) {
      const at = Math.random() * 2.7, loud = Math.min(1, at * 4, (2.9 - at) * .9) * (.3 + Math.random() * .7);
      const clap = new AudioBufferSourceNode(o, { buffer: noise }), band = new BiquadFilterNode(o, { type: 'bandpass', frequency: 900 + Math.random() * 1400, Q: 1.2 }), gain = new GainNode(o);
      gain.gain.setValueAtTime(loud, at);
      gain.gain.exponentialRampToValueAtTime(.001, at + .05);
      clap.connect(band).connect(gain).connect(o.destination);
      clap.start(at, Math.random() * .9, .05);
    }
    return o.startRendering();
  },
  倒数() {
    const o = studio(3.8);
    for (const at of [0, 1, 2]) o.tone('triangle', at, .16, .6, [[0, 660]]);
    o.tone('triangle', 3, .7, .7, [[0, 1320]]);
    return o.startRendering();
  },
};
