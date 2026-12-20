let audioCtx: AudioContext | null = null;
let hornOsc1: OscillatorNode | null = null;
let hornOsc2: OscillatorNode | null = null;
let hornGain: GainNode | null = null;

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function startHornSound(): void {
  const ctx = ensureContext();
  if (!ctx || hornOsc1) return;

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc1.type = 'sawtooth';
  osc2.type = 'square';
  osc1.frequency.setValueAtTime(420, ctx.currentTime);
  osc2.frequency.setValueAtTime(518, ctx.currentTime);

  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1100, ctx.currentTime);
  filter.Q.setValueAtTime(1.4, ctx.currentTime);

  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0.075, ctx.currentTime + 0.03);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc1.start();
  osc2.start();

  hornOsc1 = osc1;
  hornOsc2 = osc2;
  hornGain = gain;
}

export function stopHornSound(): void {
  if (!audioCtx || !hornOsc1 || !hornOsc2 || !hornGain) return;
  try {
    const now = audioCtx.currentTime;
    hornGain.gain.cancelScheduledValues(now);
    hornGain.gain.setTargetAtTime(0.0001, now, 0.02);
    const o1 = hornOsc1;
    const o2 = hornOsc2;
    setTimeout(() => {
      try {
        o1.stop();
        o2.stop();
        o1.disconnect();
        o2.disconnect();
      } catch {
        // already stopped
      }
    }, 90);
  } catch {
    // ignore cleanup error
  }
  hornOsc1 = null;
  hornOsc2 = null;
  hornGain = null;
}
