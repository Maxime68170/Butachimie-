export type AudioBus = {
  unlock: () => void;
  confirm: () => void;
};

export function createAudio(): AudioBus {
  let ctx: AudioContext | null = null;

  function context(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null;
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq: number, at: number, dur: number, gainValue: number): void {
    const audio = context();
    if (!audio) return;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(gainValue, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  return {
    unlock() {
      context();
    },
    confirm() {
      const audio = context();
      if (!audio) return;
      const t = audio.currentTime;
      tone(880, t, 0.05, 0.04);
      tone(1320, t + 0.06, 0.07, 0.035);
    },
  };
}
