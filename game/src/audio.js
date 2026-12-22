// Small synthesised sound effects with the Web Audio API — no audio files, so the game stays a
// handful of static files. Every call is wrapped so a browser without audio (or with it
// blocked) simply plays silently.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);

      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 400;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
    } catch {
      ctx = null;
    }
  }

  function tone(freq, duration, type, volume, slideTo) {
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume || 0.25, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignore audio errors
    }
  }

  return {
    unlock,
    /** Called every frame with 0..1 of the player's speed, or null when the engine should be quiet. */
    engine(ratio) {
      if (!ctx || !engineOsc) return;
      try {
        const now = ctx.currentTime;
        if (ratio === null) {
          engineGain.gain.setTargetAtTime(0, now, 0.08);
          return;
        }
        engineOsc.frequency.setTargetAtTime(58 + ratio * 150, now, 0.05);
        engineFilter.frequency.setTargetAtTime(320 + ratio * 1100, now, 0.06);
        engineGain.gain.setTargetAtTime(0.055 + ratio * 0.05, now, 0.08);
      } catch {
        // ignore
      }
    },
    pickup() { tone(660, 0.1, 'square', 0.2, 990); tone(990, 0.12, 'triangle', 0.16, 1320); },
    boost() { tone(180, 0.45, 'sawtooth', 0.22, 760); },
    hit() { tone(220, 0.3, 'square', 0.26, 70); tone(90, 0.32, 'sawtooth', 0.2, 45); },
    lap() { tone(523, 0.12, 'triangle', 0.22, 660); tone(784, 0.2, 'triangle', 0.2, 784); },
    beep() { tone(440, 0.14, 'square', 0.22, 440); },
    go() { tone(880, 0.4, 'square', 0.24, 880); },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => tone(f, 0.26, 'triangle', 0.22, f), i * 120);
      });
    },
    crash() { tone(120, 0.2, 'square', 0.14, 60); },
  };
}
