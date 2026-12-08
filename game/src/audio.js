// Midnight Derby — synthesized stadium audio. No files, no network: crowd
// murmur from filtered noise, a referee whistle, boot-on-ball thumps, post
// clang and a goal roar, all built from oscillators and noise buffers.

let audioCtx = null;
let master = null;
let crowdGain = null;
let muted = false;

export function initAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  master = audioCtx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(audioCtx.destination);
  startCrowd();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function noiseBuffer(seconds = 2) {
  const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * seconds, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function startCrowd() {
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer(3);
  src.loop = true;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 520;
  filter.Q.value = 0.45;
  crowdGain = audioCtx.createGain();
  crowdGain.gain.value = 0.045;
  src.connect(filter).connect(crowdGain).connect(master);
  src.start();
  // Slow swell so the crowd breathes instead of hissing flat.
  const lfo = audioCtx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = audioCtx.createGain();
  lfoGain.gain.value = 0.016;
  lfo.connect(lfoGain).connect(crowdGain.gain);
  lfo.start();
}

function crowdSwell(amount, seconds) {
  if (!audioCtx || !crowdGain) return;
  const t = audioCtx.currentTime;
  crowdGain.gain.cancelScheduledValues(t);
  crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
  crowdGain.gain.linearRampToValueAtTime(0.045 + amount, t + 0.18);
  crowdGain.gain.exponentialRampToValueAtTime(0.045, t + seconds);
}

function thump(freq, dur, gain) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(38, freq * 0.45), t + dur);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function whistleBlast(dur, delay = 0) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = 2350;
  const trill = audioCtx.createOscillator();
  trill.frequency.value = 42;
  const trillGain = audioCtx.createGain();
  trillGain.gain.value = 260;
  trill.connect(trillGain).connect(osc.frequency);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.055, t + 0.03);
  g.gain.setValueAtTime(0.055, t + Math.max(0.03, dur - 0.05));
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
  trill.start(t); trill.stop(t + dur + 0.02);
}

function clang() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  for (const freq of [1244, 1866, 2489]) {
    const osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    osc.connect(g).connect(master);
    osc.start(t); osc.stop(t + 0.6);
  }
}

export function playCue(name) {
  if (!audioCtx || muted) return;
  switch (name) {
    case 'kick': thump(120, 0.1, 0.16); break;
    case 'shot': thump(95, 0.16, 0.3); crowdSwell(0.05, 1.4); break;
    case 'tackle': thump(80, 0.12, 0.2); break;
    case 'post': clang(); crowdSwell(0.09, 1.8); break;
    case 'goal': crowdSwell(0.34, 4.2); thump(70, 0.3, 0.25); break;
    case 'cheer': crowdSwell(0.12, 2.0); break;
    case 'switch': thump(660, 0.05, 0.05); break;
    case 'whistle-short': whistleBlast(0.22); break;
    case 'whistle-half': whistleBlast(0.25); whistleBlast(0.45, 0.32); break;
    case 'whistle-full': whistleBlast(0.25); whistleBlast(0.25, 0.32); whistleBlast(0.8, 0.64); crowdSwell(0.16, 3.5); break;
    default: break;
  }
}
