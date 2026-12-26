// Synthesized WebAudio SFX — no audio files. Lazy AudioContext, master mute.
let ctx = null;
let muted = false;
try { muted = localStorage.getItem('lantern-vault-muted') === '1'; } catch { /* private mode */ }

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur, { type = 'sine', vol = 0.16, slide = 0, delay = 0 } = {}) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, { vol = 0.14, freq = 900, delay = 0 } = {}) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const filter = c.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const gain = c.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(t0);
}

export const sfx = {
  get muted() { return muted; },
  toggleMute() {
    muted = !muted;
    try { localStorage.setItem('lantern-vault-muted', muted ? '1' : '0'); } catch { /* ignore */ }
    return muted;
  },
  step() { noise(0.05, { vol: 0.035, freq: 420 }); },
  swing() { noise(0.12, { vol: 0.1, freq: 1600 }); },
  hit() { tone(160, 0.12, { type: 'square', vol: 0.1, slide: -80 }); noise(0.08, { vol: 0.08, freq: 700 }); },
  crit() { tone(880, 0.16, { type: 'triangle', vol: 0.18, slide: 500 }); noise(0.14, { vol: 0.12, freq: 2400 }); },
  hurt() { tone(220, 0.18, { type: 'sawtooth', vol: 0.1, slide: -120 }); },
  die() { tone(320, 0.35, { type: 'triangle', vol: 0.14, slide: -260 }); noise(0.25, { vol: 0.08, freq: 300 }); },
  coin() { tone(1320, 0.09, { type: 'sine', vol: 0.1 }); tone(1760, 0.14, { type: 'sine', vol: 0.09, delay: 0.06 }); },
  potion() { tone(520, 0.2, { type: 'sine', vol: 0.12, slide: 380 }); },
  scroll() { noise(0.3, { vol: 0.12, freq: 1100 }); tone(660, 0.3, { type: 'triangle', vol: 0.1, slide: 440 }); },
  levelup() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.13, delay: i * 0.09 })); },
  stairs() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.24, { type: 'sine', vol: 0.12, delay: i * 0.11 })); },
  chest() { tone(784, 0.15, { type: 'triangle', vol: 0.12 }); tone(988, 0.2, { type: 'triangle', vol: 0.12, delay: 0.1 }); sfx.coin(); },
  shoot() { noise(0.1, { vol: 0.09, freq: 2000 }); tone(900, 0.1, { type: 'sine', vol: 0.05, slide: -500 }); },
  slam() { tone(70, 0.4, { type: 'sine', vol: 0.3, slide: -30 }); noise(0.35, { vol: 0.2, freq: 180 }); },
  steal() { tone(1560, 0.1, { type: 'square', vol: 0.06, slide: -700 }); },
  ui() { tone(700, 0.06, { type: 'sine', vol: 0.06 }); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, { type: 'triangle', vol: 0.14, delay: i * 0.14 })); },
  lose() { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.45, { type: 'triangle', vol: 0.13, delay: i * 0.2 })); },
};
