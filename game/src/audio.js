// All sound is synthesised with WebAudio — no audio files. An engine hum that follows the
// player's speed, a small bass-and-lead loop for music, and one-shot effects for the
// countdown, pickups, boosts, spins and the finish fanfare. Everything is guarded so the
// game still runs where audio is unavailable (screenshot mode, muted tabs).

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let musicTimer = null;
  let muted = false;
  let musicStep = 0;

  // A-minor bass line and lead, 8 steps a bar at 132 bpm.
  const BASS = [55, 0, 55, 0, 65.41, 0, 49, 0, 55, 0, 55, 0, 82.41, 0, 73.42, 0];
  const LEAD = [220, 261.63, 329.63, 261.63, 220, 196, 164.81, 196, 220, 261.63, 329.63, 392, 329.63, 261.63, 246.94, 220];
  const STEP_SECONDS = 60 / 132 / 2;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();
    } catch {
      ctx = null;
      return false;
    }
    return true;
  }

  function tone(freq, seconds, type, volume, when = 0, slideTo = 0) {
    if (!ctx || muted) return;
    try {
      const start = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + seconds + 0.05);
    } catch {
      // A failed effect never stops the game.
    }
  }

  function noiseBurst(seconds, volume, slideFrom, slideTo) {
    if (!ctx || muted) return;
    try {
      const start = ctx.currentTime;
      const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(slideFrom, start);
      filter.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(start);
    } catch {
      // A failed effect never stops the game.
    }
  }

  function musicTick() {
    if (!ctx || muted) return;
    const bass = BASS[musicStep % BASS.length];
    const lead = LEAD[musicStep % LEAD.length];
    if (bass > 0) tone(bass, STEP_SECONDS * 1.8, 'triangle', 0.16);
    if (musicStep % 2 === 0 && lead > 0) tone(lead, STEP_SECONDS * 0.9, 'square', 0.05);
    if (musicStep % 8 === 4) noiseBurst(0.08, 0.05, 4000, 2000);
    musicStep += 1;
  }

  return {
    /** Call from a user gesture (start button, key press) so the browser allows sound. */
    unlock() {
      if (!ensure()) return;
      try {
        if (ctx.state === 'suspended') void ctx.resume();
      } catch {
        // Ignore: sound stays off.
      }
      if (!musicTimer) musicTimer = window.setInterval(musicTick, STEP_SECONDS * 1000);
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    /** Engine pitch and loudness follow the player's speed (0..1). */
    engine(speedRatio, boosting) {
      if (!ctx || muted || !engineOsc) return;
      try {
        const freq = 55 + speedRatio * 165 + (boosting ? 40 : 0);
        engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.08);
        engineOsc2.frequency.setTargetAtTime(freq * 1.5, ctx.currentTime, 0.08);
        engineGain.gain.setTargetAtTime(0.03 + speedRatio * 0.05, ctx.currentTime, 0.1);
      } catch {
        // Ignore.
      }
    },
    engineOff() {
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    beep(final) {
      tone(final ? 880 : 440, final ? 0.5 : 0.18, 'sine', 0.22);
    },
    pickup() {
      tone(660, 0.09, 'square', 0.12);
      tone(880, 0.09, 'square', 0.12, 0.08);
      tone(1320, 0.14, 'square', 0.12, 0.16);
    },
    boost() {
      noiseBurst(0.7, 0.22, 500, 4500);
      tone(220, 0.6, 'sawtooth', 0.1, 0, 660);
    },
    spin() {
      tone(500, 0.7, 'sawtooth', 0.14, 0, 90);
      noiseBurst(0.3, 0.12, 900, 200);
    },
    oilDrop() {
      tone(300, 0.15, 'sine', 0.14, 0, 120);
    },
    shield() {
      tone(523.25, 0.12, 'triangle', 0.14);
      tone(783.99, 0.2, 'triangle', 0.14, 0.1);
    },
    fanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => tone(freq, 0.35, 'triangle', 0.18, i * 0.13));
      tone(1318.5, 0.7, 'triangle', 0.18, 0.55);
    },
  };
}
