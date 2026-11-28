// Synthesised sound only — no audio files. A tiny WebAudio synth: gobbles, footsteps,
// knife whooshes, oven steam and a win/lose jingle, plus a quiet banjo-ish pluck loop.
// Nothing starts until the first user gesture (browsers demand it); every call is safe
// before that, so the ?shot= screenshot scenes stay silent and never throw.
// v2 (Night of Fire): thunder for the lightning, fire crackle for the burning
// barn, and a darker minor-key loop — the night is not cheerful any more.
export function createAudio() {
  let ctx = null;
  let master = null;
  let musicTimer = null;
  let musicStep = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, when = 0) {
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  // A tense minor pluck loop (A minor pentatonic): quiet, so it never fights the SFX.
  const MELODY = [440, 523, 587, 523, 659, 587, 523, 440, 392, 440, 523, 659];
  function startMusic() {
    if (!ctx || musicTimer) return;
    musicTimer = window.setInterval(() => {
      if (!ctx || ctx.state !== 'running') return;
      const note = MELODY[musicStep % MELODY.length];
      musicStep += 1;
      tone(note, 0.22, 'triangle', 0.07);
      if (musicStep % 4 === 1) tone(note / 2, 0.3, 'sine', 0.05);
    }, 240);
  }

  return {
    // Call from the first gesture / game start.
    unlock() {
      if (!ensure()) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      startMusic();
    },
    gobble() {
      if (!ensure()) return;
      // "gobble-gobble": four fast descending clucks.
      for (let i = 0; i < 4; i++) tone(420 - i * 60, 0.09, 'square', 0.12, i * 0.09, 240 - i * 40);
    },
    step() {
      if (!ctx) return;
      noise(0.06, 0.05, 300);
    },
    jump() {
      if (!ctx) return;
      tone(300, 0.18, 'sine', 0.1, 0, 620);
    },
    dash() {
      if (!ctx) return;
      noise(0.25, 0.12, 1800);
    },
    whoosh() {
      if (!ctx) return;
      noise(0.3, 0.16, 900);
    },
    steam() {
      if (!ctx) return;
      noise(0.7, 0.14, 2600);
    },
    thunder() {
      // Low rolling rumble: brown-ish noise through a lowpass, two swells.
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * 1.6);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02; // leaky integrator = brown noise
        data[i] = last * 3.5 * (1 - i / len);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 120;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.5, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.6);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
    },
    crackle() {
      // Fire crackle: a burst of short high pops, like burning timber.
      if (!ctx) return;
      const pops = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < pops; i++) {
        noise(0.03 + Math.random() * 0.05, 0.05 + Math.random() * 0.07, 2400 + Math.random() * 2400, Math.random() * 0.35);
      }
    },
    pickup() {
      if (!ctx) return;
      tone(880, 0.1, 'sine', 0.12);
      tone(1318, 0.14, 'sine', 0.1, 0.07);
    },
    golden() {
      if (!ctx) return;
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.12, i * 0.07));
    },
    thud() {
      if (!ctx) return;
      tone(110, 0.22, 'sine', 0.22, 0, 55);
      noise(0.15, 0.12, 200);
    },
    spotted() {
      if (!ctx) return;
      tone(196, 0.16, 'sawtooth', 0.12);
      tone(147, 0.24, 'sawtooth', 0.12, 0.14);
    },
    win() {
      if (!ctx) return;
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, i * 0.12));
    },
    lose() {
      if (!ctx) return;
      [392, 370, 349, 311].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.1, i * 0.18));
    },
  };
}
