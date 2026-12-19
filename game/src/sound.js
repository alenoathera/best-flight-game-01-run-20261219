/**
 * Procedural WebAudio synthesizer for engine hum, wind rush, chimes, and cockpit alerts.
 */
export function createFlightAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;
  let started = false;
  let lastWarnAt = 0;

  function ensureStarted() {
    if (started || muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      ctx = new AudioCtx();
      started = true;

      // Engine harmonic drone
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 68;

      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 220;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0.04;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();

      // Filtered white noise for airspeed wind
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = ((i * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff - 1;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 460;
      windFilter.Q.value = 0.8;

      windGain = ctx.createGain();
      windGain.gain.value = 0.015;
      noiseSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      noiseSrc.start();
    } catch {
      started = false;
    }
  }

  function updateContinuousAudio(aircraft, mode) {
    if (!started || !ctx) return;
    if (ctx.state === 'suspended' && !muted) ctx.resume().catch(() => {});

    const active = !muted && mode === 'playing' && !aircraft.crashed;
    const now = ctx.currentTime;
    const targetEngFreq = aircraft.fuel > 0 ? 54 + aircraft.throttle * 68 : 34;
    const targetEngGain = active ? (aircraft.fuel > 0 ? 0.03 + aircraft.throttle * 0.04 : 0.01) : 0;
    const targetWindGain = active ? Math.min(0.06, (aircraft.speedKt / 160) * 0.045) : 0;

    engineOsc?.frequency.setTargetAtTime(targetEngFreq, now, 0.08);
    engineGain?.gain.setTargetAtTime(targetEngGain, now, 0.08);
    windGain?.gain.setTargetAtTime(targetWindGain, now, 0.1);

    if (active && (aircraft.stalling || aircraft.overspeed) && now - lastWarnAt > 0.65) {
      lastWarnAt = now;
      playTone(aircraft.stalling ? 520 : 780, 0.09, 'square', 0.05);
    }
  }

  function playTone(freq, duration, type = 'sine', volume = 0.09) {
    if (muted || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function playRingChime(clean) {
    playTone(clean ? 660 : 440, 0.14, 'triangle', 0.1);
    setTimeout(() => playTone(clean ? 880 : 520, 0.2, 'triangle', 0.09), 70);
  }

  function playParcelDrop() {
    playTone(190, 0.16, 'sine', 0.12);
  }

  function playTouchdown() {
    playTone(320, 0.08, 'triangle', 0.09);
    setTimeout(() => playTone(480, 0.14, 'triangle', 0.08), 55);
  }

  function playCrash() {
    playTone(95, 0.38, 'sawtooth', 0.16);
    setTimeout(() => playTone(62, 0.45, 'square', 0.12), 60);
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return {
    ensureStarted,
    updateContinuousAudio,
    playRingChime,
    playParcelDrop,
    playTouchdown,
    playCrash,
    toggleMute,
    isMuted: () => muted,
  };
}
