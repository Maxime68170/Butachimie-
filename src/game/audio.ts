/**
 * Sound for the plant: crackling tire
 * fires, footsteps by surface, the HCN siren, small synthesized effects, and
 * pre-generated voice clips (public/audio/*.mp3) with distance attenuation.
 * Nothing starts before a user gesture (iOS). Mute is remembered.
 */

export type VoiceId =
  | 'l1' | 'l2' | 'l3' | 'l4'
  | 'g1'
  | 's1' | 's2' | 's3' | 's4'
  | 'b1' | 'b2'
  | 'o1' | 'o2' | 'o3'
  | 'v1'
  | 'w1' | 'w2' | 'k1' | 'k2'
  | 'c1' | 'c2'
  | 'e1' | 'e2' | 'e3' | 'e4' | 'e5'
  | 't1' | 't2' | 't3' | 't4'
  | 'f1' | 'f2' | 'f3'
  | 'h1' | 'q1' | 'y1' | 'tk1' | 'tk2' | 'tk3' | 'bg1' | 'bg2' | 'ck1' | 'fo1' | 'sd1' | 'rp1';

/** Text of every clip: bubble text and speechSynthesis fallback. */
export const VOICES: Record<VoiceId, { text: string; lang: 'fr-FR' | 'de-DE'; speech?: Array<{ text: string; lang: 'fr-FR' | 'de-DE' }> }> = {
  l1: { text: 'Suce mes boules !', lang: 'fr-FR', speech: [{ text: 'Suce mes bouuules !', lang: 'fr-FR' }] },
  l2: { text: 'N\'arrête !', lang: 'fr-FR' },
  l3: { text: 'J\'adore rigoler là !', lang: 'fr-FR' },
  l4: { text: 'J\'m\'en bats les couilles !', lang: 'fr-FR', speech: [{ text: 'Je m\'en bats les couilles !', lang: 'fr-FR' }] },
  // the hidden German foreman: French sentence between two German words
  g1: {
    text: 'Arbeit ! Le soixante-douze vingt-sept est déjà à 1% ! Schnell !!',
    lang: 'fr-FR',
    speech: [
      { text: 'Arbeit !', lang: 'de-DE' },
      { text: 'Le soixante-douze vingt-sept est déjà à un pour cent !', lang: 'fr-FR' },
      { text: 'Schnell !!', lang: 'de-DE' },
    ],
  },
  s1: { text: 'On lâche rien !', lang: 'fr-FR' },
  s2: { text: 'CGT ! CGT ! On est là !', lang: 'fr-FR' },
  s3: { text: 'Tous ensemble, tous ensemble !', lang: 'fr-FR' },
  s4: { text: 'On les emmerde !', lang: 'fr-FR' },
  b1: { text: 'Bonjour ! Votre badge, s\'il vous plaît ?', lang: 'fr-FR' },
  b2: { text: 'Pas de badge, pas d\'entrée… Je plaisante, allez-y !', lang: 'fr-FR' },
  o1: { text: 'Alerte HCN ! Il faut trouver les dix vannes !', lang: 'fr-FR' },
  o2: { text: 'Ça chauffe côté synthèse, dépêche-toi !', lang: 'fr-FR' },
  o3: { text: 'Cinq minutes, pas une de plus !', lang: 'fr-FR' },
  v1: { text: 'T\'es viré !', lang: 'fr-FR' },
  w1: { text: 'Ne touchez pas aux échantillons !', lang: 'fr-FR' },
  w2: { text: 'Vous avez mis vos lunettes ?', lang: 'fr-FR' },
  k1: { text: 'Alors mon grand, qu\'est-ce que je te sers ?', lang: 'fr-FR' },
  k2: { text: 'Aujourd\'hui, c\'est choucroute !', lang: 'fr-FR' },
  c1: { text: 'Un petit café ? Ça va réveiller tout le monde !', lang: 'fr-FR' },
  c2: { text: 'Bonjour ! Je suis la machine à café. Je ne fais pas que du bruit.', lang: 'fr-FR' },
  e1: { text: 'Bonjour tout le monde !', lang: 'fr-FR' },
  e2: { text: 'Merci beaucoup !', lang: 'fr-FR' },
  e3: { text: 'À toi de jouer !', lang: 'fr-FR' },
  e4: { text: 'Bien joué !', lang: 'fr-FR' },
  e5: { text: 'On y va !', lang: 'fr-FR' },
  t1: { text: 'Salut ! Livraison de tacos pour l\'équipe B ADN… vous savez où ils sont ?', lang: 'fr-FR' },
  t2: { text: 'Ils m\'ont dit : au fond à gauche… mais y a pas de gauche !', lang: 'fr-FR' },
  t3: { text: 'Les tacos ils refroidissent, je cherche l\'équipe B ADN depuis le parking !', lang: 'fr-FR' },
  t4: { text: 'Eh ! Mon scooter ! Reviens !', lang: 'fr-FR' },
  f1: { text: 'Ils ont encore augmenté le prix du paquet !', lang: 'fr-FR' },
  f2: { text: 'Dix minutes de pause, c\'est la loi.', lang: 'fr-FR' },
  f3: { text: 'Tu veux une clope ? Je déconne, elles sont à quatorze euros.', lang: 'fr-FR' },
  h1: { text: "Christophe, c'est l'heure de la tension !", lang: 'fr-FR' },
  q1: { text: 'Bonjooouuur, je suis la reine de la queue !', lang: 'fr-FR' },
  y1: { text: 'YIIIHAAAAA !', lang: 'fr-FR' },
  ck1: { text: "Mais pourtant, j'avais demandé une bouteille d'eau…", lang: 'fr-FR' },
  bg1: { text: 'Mmh, il est trop bon ce burger !', lang: 'fr-FR' },
  bg2: { text: "Merde, j'ai oublié de mettre le steak dans le burger !", lang: 'fr-FR' },
  tk1: { text: "Salut les copains ! Aujourd'hui, on est au vestiaire de Butachimie !", lang: 'fr-FR' },
  tk2: { text: 'Likez, abonnez-vous, et partagez la vidéo !', lang: 'fr-FR' },
  tk3: { text: "Attends, je la refais, j'ai mal cadré !", lang: 'fr-FR' },
  fo1: { text: "Salut tu ! Tu peux aller me chercher de l'eau déminéralisée ?", lang: 'fr-FR' },
  sd1: { text: "Salut, moi c'est Sodom !", lang: 'fr-FR' },
  rp1: { text: 'Je suis resté !', lang: 'fr-FR' },
};

/** Seconds of sound effect played before a line (cowboy: spurs jingle then a whip crack before « YIIIHAAAAA ! »). */
export const VOICE_PRELUDE: Partial<Record<VoiceId, number>> = { y1: 0.95 };

/** The side buttons, in order. */
export const LINES: VoiceId[] = ['l1', 'l2', 'l3', 'l4'];
/** Short phrases of the wheel. */
export const WHEEL_PHRASES: VoiceId[] = ['e1', 'e2', 'e3', 'e4', 'e5'];

export type Surface = 'concrete' | 'metal' | 'grass' | 'tile';
export type Sfx = 'snore' | 'horn' | 'meow' | 'coffee' | 'clap' | 'pop' | 'bump' | 'clunk' | 'door' | 'water' | 'whirr';
export type At = { x: number; z: number };

export type AudioBus = {
  unlock: () => void;
  confirm: () => void;
  muted: () => boolean;
  toggleMute: () => boolean;
  /** Listener position and forward direction (xz), plus whether we are inside the LEC. */
  listen: (x: number, z: number, fx: number, fz: number, inside: boolean, indoor?: boolean) => void;
  /** Debug: outdoor leak/steam bus (target and current gain), cowboy prelude counters. */
  stats: () => { leakTarget: number; leak: number; running: boolean; cowboyAsked: number; cowboyPlayed: number };
  voice: (id: VoiceId, at?: At) => void;
  sfx: (kind: Sfx, at?: At) => void;
  step: (surface: Surface, running: boolean) => void;
  setFires: (spots: At[]) => void;
  /** Looping spatial snore at this point, or null to silence it. */
  setSnore: (at: At | null) => void;
  /** 0 = silent, 1 = urgent. */
  setAlarm: (level: number) => void;
  /** Engine of car i. `at` undefined = the car we sit in. speed01 in 0..1. */
  setEngine: (i: number, at: At | undefined, speed01: number, running: boolean) => void;
  /** Light buzz of the taco scooter; silent when not riding. */
  setScooter: (speed01: number, running: boolean) => void;
  /** Light propeller buzz; silent when not in the plane. */
  setPropeller: (speed01: number, running: boolean) => void;
  tick: (dt: number) => void;
};

const MUTE_KEY = 'butachimie-mute';
const HEARD = 58;

export function createAudio(): AudioBus {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let ambient: GainNode | null = null;
  /** Steam hiss, leaks and pump rumble: outdoor sources, faded out in any building. */
  let leakBus: GainNode | null = null;
  let leakTarget = 1;
  let cowboyBuf: AudioBuffer | null = null;
  let cowboyAsked = 0;
  let cowboyPlayed = 0;
  let indoor: BiquadFilterNode | null = null;
  let alarmGain: GainNode | null = null;
  let alarmOsc: OscillatorNode | null = null;
  let fireRoar: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  const clips = new Map<VoiceId, AudioBuffer>();
  let loading = false;
  let mute = false;
  try {
    mute = localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    /* private mode */
  }
  const L = { x: 0, z: 0, fx: 0, fz: 1, inside: false, indoor: false };
  let fires: At[] = [];
  let snoreAt: At | null = null;
  let snoreBuf: AudioBuffer | null = null;
  let snoreGain: GainNode | null = null;
  let snorePan: StereoPannerNode | null = null;
  let snoreSrc: AudioBufferSourceNode | null = null;
  const SNORE_HEARD = 40;
  let alarmLevel = 0;
  const engines: Array<{ osc: OscillatorNode; gain: GainNode } | null> = [];
  let scooterEng: { osc: OscillatorNode; gain: GainNode } | null = null;
  let propEng: { osc: OscillatorNode; gain: GainNode } | null = null;
  let alarmPhase = 0;
  let crackle = 0;

  function context(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null;
    if (!ctx) {
      ctx = new AudioContext();
      build(ctx);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function makeNoise(audio: AudioContext): AudioBuffer {
    const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function loopNoise(audio: AudioContext): AudioBufferSourceNode {
    const src = audio.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.start();
    return src;
  }

  function build(audio: AudioContext): void {
    noise = makeNoise(audio);
    master = audio.createGain();
    master.gain.value = mute ? 0 : 0.85;
    master.connect(audio.destination);

    indoor = audio.createBiquadFilter();
    indoor.type = 'lowpass';
    indoor.frequency.value = 18000;
    // no continuous plant bed (hum, steam hiss, pump rumble all removed)
    ambient = audio.createGain();
    ambient.gain.value = 0.9;
    ambient.connect(indoor);
    indoor.connect(master);
    leakBus = audio.createGain();
    leakBus.gain.value = 0;
    leakTarget = 0;
    leakBus.connect(ambient);

    // tire fire roar, level follows distance
    fireRoar = audio.createGain();
    fireRoar.gain.value = 0;
    const roarLow = audio.createBiquadFilter();
    roarLow.type = 'lowpass';
    roarLow.frequency.value = 420;
    loopNoise(audio).connect(roarLow);
    roarLow.connect(fireRoar);
    fireRoar.connect(master);

    // HCN siren
    alarmOsc = audio.createOscillator();
    alarmOsc.type = 'square';
    alarmOsc.frequency.value = 720;
    const alarmFilter = audio.createBiquadFilter();
    alarmFilter.type = 'lowpass';
    alarmFilter.frequency.value = 2200;
    alarmGain = audio.createGain();
    alarmGain.gain.value = 0;
    alarmOsc.connect(alarmFilter);
    alarmFilter.connect(alarmGain);
    alarmGain.connect(master);
    alarmOsc.start();

    // car engines: a filtered saw plus a lower square, pitch follows speed
    for (let i = 0; i < 3; i++) {
      const osc = audio.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 46;
      const sub = audio.createOscillator();
      sub.type = 'square';
      sub.frequency.value = 23;
      const subGain = audio.createGain();
      subGain.gain.value = 0.5;
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      const gain = audio.createGain();
      gain.gain.value = 0;
      osc.connect(lp);
      sub.connect(subGain);
      subGain.connect(lp);
      lp.connect(gain);
      gain.connect(master);
      osc.start();
      sub.start();
      engines.push({ osc, gain });
      (osc as OscillatorNode & { sub?: OscillatorNode }).sub = sub;
    }
    // light two-stroke buzz for the taco scooter
    {
      const osc = audio.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 90;
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      const gain = audio.createGain();
      gain.gain.value = 0;
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(master);
      osc.start();
      scooterEng = { osc, gain };
    }
    {
      const osc = audio.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 72;
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 480;
      const gain = audio.createGain();
      gain.gain.value = 0;
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(master);
      osc.start();
      propEng = { osc, gain };
    }
  }

  function spatial(at?: At): { gain: number; pan: number } | null {
    if (!at) return { gain: 1, pan: 0 };
    const dx = at.x - L.x;
    const dz = at.z - L.z;
    const d = Math.hypot(dx, dz);
    if (d > HEARD) return null;
    const gain = Math.pow(Math.max(0, 1 - d / HEARD), 1.5) * (d < 3 ? 1 : 1);
    const pan = Math.max(-1, Math.min(1, ((dx * -L.fz + dz * L.fx) / Math.max(d, 1)) * 0.85));
    return { gain, pan };
  }

  function route(audio: AudioContext, node: AudioNode, gain: number, pan: number): void {
    const g = audio.createGain();
    g.gain.value = gain;
    node.connect(g);
    if (typeof audio.createStereoPanner === 'function') {
      const p = audio.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      p.connect(master as GainNode);
    } else {
      g.connect(master as GainNode);
    }
  }

  function burst(at: At | undefined, type: BiquadFilterType, freq: number, q: number, dur: number, level: number): void {
    const audio = context();
    const sp = spatial(at);
    if (!audio || !noise || !sp || sp.gain < 0.01) return;
    const src = audio.createBufferSource();
    src.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const env = audio.createGain();
    const t = audio.currentTime;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(level, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(env);
    route(audio, env, sp.gain, sp.pan);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  function tone(freq: number, to: number, type: OscillatorType, start: number, dur: number, level: number, at: At | undefined, lp = 3000): void {
    const audio = context();
    const sp = spatial(at);
    if (!audio || !sp || sp.gain < 0.01) return;
    const osc = audio.createOscillator();
    const env = audio.createGain();
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lp;
    const t = audio.currentTime + start;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.linearRampToValueAtTime(to, t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(level, t + Math.min(0.05, dur / 3));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filter);
    filter.connect(env);
    route(audio, env, sp.gain, sp.pan);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function startSnore(audio: AudioContext): void {
    if (!snoreBuf || snoreSrc || !master) return;
    snoreGain = audio.createGain();
    snoreGain.gain.value = 0;
    const src = audio.createBufferSource();
    src.buffer = snoreBuf;
    src.loop = true;
    src.connect(snoreGain);
    if (typeof audio.createStereoPanner === 'function') {
      snorePan = audio.createStereoPanner();
      snoreGain.connect(snorePan);
      snorePan.connect(master);
    } else {
      snorePan = null;
      snoreGain.connect(master);
    }
    src.start();
    snoreSrc = src;
  }

  function updateSnore(now: number): void {
    if (!snoreGain) return;
    if (mute || !snoreAt) {
      snoreGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const dx = snoreAt.x - L.x;
    const dz = snoreAt.z - L.z;
    const d = Math.hypot(dx, dz);
    const gain = d >= SNORE_HEARD ? 0 : Math.pow(Math.max(0, 1 - d / SNORE_HEARD), 1.15) * 1.05;
    snoreGain.gain.setTargetAtTime(gain, now, 0.12);
    if (snorePan) {
      const pan = Math.max(-1, Math.min(1, ((dx * -L.fz + dz * L.fx) / Math.max(d, 1)) * 0.85));
      snorePan.pan.setTargetAtTime(pan, now, 0.12);
    }
  }

  function loadClips(audio: AudioContext): void {
    if (loading) return;
    loading = true;
    for (const id of Object.keys(VOICES) as VoiceId[]) {
      fetch(`/audio/${id}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((buf) => new Promise<AudioBuffer>((resolve, reject) => {
          const p = audio.decodeAudioData(buf, resolve, reject);
          if (p && typeof p.then === 'function') p.then(resolve, reject);
        }))
        .then((decoded) => {
          clips.set(id, decoded);
        })
        .catch(() => {
          /* the speechSynthesis fallback covers this clip */
        });
    }
    fetch('/audio/cowboy.mp3')
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((buf) => new Promise<AudioBuffer>((resolve, reject) => {
        const p = audio.decodeAudioData(buf, resolve, reject);
        if (p && typeof p.then === 'function') p.then(resolve, reject);
      }))
      .then((decoded) => {
        cowboyBuf = decoded;
      })
      .catch(() => {
        /* the line plays alone */
      });
    fetch('/audio/ronfle.mp3')
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((buf) => new Promise<AudioBuffer>((resolve, reject) => {
        const p = audio.decodeAudioData(buf, resolve, reject);
        if (p && typeof p.then === 'function') p.then(resolve, reject);
      }))
      .then((decoded) => {
        snoreBuf = decoded;
        startSnore(audio);
      })
      .catch(() => {
        /* synthesized sleeper snore still covers a quieter backup */
      });
  }

  function speak(id: VoiceId, gain: number): void {
    if (mute || typeof speechSynthesis === 'undefined' || gain < 0.05) return;
    for (const part of VOICES[id].speech ?? [{ text: VOICES[id].text, lang: VOICES[id].lang }]) {
      const u = new SpeechSynthesisUtterance(part.text);
      u.lang = part.lang;
      u.volume = Math.min(1, gain);
      speechSynthesis.speak(u);
    }
  }

  return {
    unlock() {
      const audio = context();
      if (audio) loadClips(audio);
    },
    confirm() {
      const audio = context();
      if (!audio) return;
      tone(880, 880, 'square', 0, 0.05, 0.04, undefined);
      tone(1320, 1320, 'square', 0.06, 0.07, 0.035, undefined);
    },
    muted: () => mute,
    toggleMute() {
      mute = !mute;
      try {
        localStorage.setItem(MUTE_KEY, mute ? '1' : '0');
      } catch {
        /* ignore */
      }
      if (master && ctx) master.gain.setTargetAtTime(mute ? 0 : 0.85, ctx.currentTime, 0.05);
      if (mute && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
      return mute;
    },
    stats() {
      return { leakTarget, leak: leakBus ? leakBus.gain.value : leakTarget, running: ctx?.state === 'running', cowboyAsked, cowboyPlayed };
    },
    listen(x, z, fx, fz, inside, indoor = inside) {
      L.indoor = indoor;
      L.x = x;
      L.z = z;
      const n = Math.hypot(fx, fz) || 1;
      L.fx = fx / n;
      L.fz = fz / n;
      L.inside = inside;
    },
    voice(id, at) {
      if (VOICE_PRELUDE[id]) cowboyAsked += 1;
      if (mute) return;
      const audio = ctx;
      const sp = spatial(at);
      if (!sp) return;
      const clip = clips.get(id);
      if (!audio || !clip) {
        speak(id, sp.gain);
        return;
      }
      if (sp.gain < 0.02) return;
      const src = audio.createBufferSource();
      src.buffer = clip;
      route(audio, src, 0.95 * sp.gain, sp.pan);
      const pre = VOICE_PRELUDE[id] ?? 0;
      if (pre > 0 && cowboyBuf) {
        // spurs + whip at the cowboy's spot, a touch quieter than his yell
        const fx = audio.createBufferSource();
        fx.buffer = cowboyBuf;
        route(audio, fx, 0.7 * sp.gain, sp.pan);
        fx.start();
        cowboyPlayed += 1;
        src.start(audio.currentTime + pre);
      } else src.start();
    },
    sfx(kind, at) {
      if (mute || !context()) return;
      if (kind === 'horn') {
        tone(311, 311, 'sawtooth', 0, 0.95, 0.16, at, 1500);
        tone(392, 392, 'sawtooth', 0, 0.95, 0.16, at, 1500);
        tone(156, 156, 'square', 0, 0.95, 0.07, at, 600);
      } else if (kind === 'meow') {
        tone(520, 880, 'sawtooth', 0, 0.22, 0.1, at, 1800);
        tone(880, 560, 'sawtooth', 0.22, 0.32, 0.1, at, 1600);
      } else if (kind === 'snore') {
        burst(at, 'lowpass', 380, 0.7, 1.0, 0.16);
        tone(62, 48, 'sawtooth', 1.05, 0.9, 0.09, at, 260);
        burst(at, 'lowpass', 260, 0.7, 0.9, 0.12);
      } else if (kind === 'coffee') {
        for (let i = 0; i < 6; i++) burst(at, 'bandpass', 700 + i * 140, 4, 0.18, 0.12);
        tone(880, 880, 'square', 0.9, 0.08, 0.05, at);
        tone(1175, 1175, 'square', 1.0, 0.1, 0.05, at);
      } else if (kind === 'clap') {
        for (let i = 0; i < 5; i++) window.setTimeout(() => burst(at, 'bandpass', 1700, 1.2, 0.07, 0.35), i * 180);
      } else if (kind === 'bump') {
        burst(at, 'lowpass', 220, 0.8, 0.28, 0.5);
        tone(90, 50, 'triangle', 0, 0.22, 0.22, at, 300);
      } else if (kind === 'clunk') {
        burst(at, 'lowpass', 700, 1.2, 0.12, 0.4);
        tone(160, 90, 'square', 0.02, 0.12, 0.1, at, 600);
      } else if (kind === 'door') {
        burst(at, 'bandpass', 500, 1, 0.16, 0.35);
        tone(120, 70, 'triangle', 0, 0.14, 0.14, at, 500);
      } else if (kind === 'whirr') {
        tone(90, 460, 'sawtooth', 0, 1.2, 0.06, at, 900);
        tone(460, 470, 'sawtooth', 1.2, 1.6, 0.06, at, 900);
        tone(470, 70, 'sawtooth', 2.8, 1.4, 0.05, at, 800);
      } else if (kind === 'water') {
        for (let i = 0; i < 8; i++) window.setTimeout(() => burst(at, 'highpass', 3000, 0.5, 0.2, 0.07), i * 90);
      } else {
        tone(500, 900, 'sine', 0, 0.08, 0.1, at);
      }
    },
    step(surface, running) {
      if (mute || !context()) return;
      const k = running ? 1.25 : 1;
      if (surface === 'metal') {
        burst(undefined, 'bandpass', 900 + Math.random() * 200, 2, 0.1, 0.18 * k);
        tone(300 + Math.random() * 40, 260, 'triangle', 0, 0.09, 0.05, undefined, 900);
      } else if (surface === 'grass') {
        burst(undefined, 'lowpass', 700 + Math.random() * 200, 0.5, 0.11, 0.1 * k);
      } else if (surface === 'tile') {
        burst(undefined, 'highpass', 2200 + Math.random() * 400, 0.7, 0.05, 0.13 * k);
        burst(undefined, 'lowpass', 500, 0.7, 0.08, 0.06 * k);
      } else {
        burst(undefined, 'bandpass', 1500 + Math.random() * 300, 0.9, 0.07, 0.15 * k);
      }
    },
    setFires(spots) {
      fires = spots;
    },
    setSnore(at) {
      snoreAt = at;
      const audio = context();
      if (audio) {
        loadClips(audio);
        startSnore(audio);
      }
    },
    setAlarm(level) {
      alarmLevel = level;
    },
    setEngine(i, at, speed01, running) {
      const e = engines[i];
      if (!ctx || !e) return;
      const sp = spatial(at);
      const level = running && sp ? (0.03 + 0.07 * Math.min(1, Math.abs(speed01))) * sp.gain : 0;
      const now = ctx.currentTime;
      e.gain.gain.setTargetAtTime(mute ? 0 : level, now, 0.08);
      const f = 42 + Math.min(1, Math.abs(speed01)) * 85;
      e.osc.frequency.setTargetAtTime(f, now, 0.1);
      const sub = (e.osc as OscillatorNode & { sub?: OscillatorNode }).sub;
      sub?.frequency.setTargetAtTime(f / 2, now, 0.1);
    },
    setScooter(speed01, running) {
      const e = scooterEng;
      if (!ctx || !e) return;
      const now = ctx.currentTime;
      const level = running && !mute ? 0.025 + 0.04 * Math.min(1, Math.abs(speed01)) : 0;
      e.gain.gain.setTargetAtTime(level, now, 0.07);
      e.osc.frequency.setTargetAtTime(88 + Math.min(1, Math.abs(speed01)) * 140, now, 0.08);
    },
    setPropeller(speed01, running) {
      const e = propEng;
      if (!ctx || !e) return;
      const now = ctx.currentTime;
      const level = running && !mute ? 0.03 + 0.05 * Math.min(1, Math.abs(speed01)) : 0;
      e.gain.gain.setTargetAtTime(level, now, 0.08);
      e.osc.frequency.setTargetAtTime(64 + Math.min(1, Math.abs(speed01)) * 90, now, 0.1);
    },
    tick(dt) {
      if (!ctx || !master) return;
      const now = ctx.currentTime;
      // leaks and steam are outdoor sources: quick (~0.3 s) click-free fade in any building
      const lt = L.indoor ? 0 : 1;
      if (leakBus && lt !== leakTarget) {
        leakBus.gain.cancelScheduledValues(now);
        leakBus.gain.setValueAtTime(leakBus.gain.value, now);
        leakBus.gain.linearRampToValueAtTime(lt, now + 0.3);
      }
      leakTarget = lt;
      updateSnore(now);
      if (mute) return;
      let nearest = Infinity;
      for (const s of fires) nearest = Math.min(nearest, Math.hypot(s.x - L.x, s.z - L.z));
      const near = Math.pow(Math.max(0, 1 - nearest / 48), 1.6);
      if (fireRoar) fireRoar.gain.setTargetAtTime(0.1 * near, now, 0.15);
      crackle -= dt;
      if (near > 0.02 && crackle <= 0) {
        crackle = 0.04 + Math.random() * 0.2;
        const spot = fires[Math.floor(Math.random() * fires.length)];
        burst(spot, 'bandpass', 1800 + Math.random() * 3600, 1.3, 0.025 + Math.random() * 0.04, 0.14 + Math.random() * 0.2);
      }
      if (alarmGain && alarmOsc) {
        alarmPhase += dt;
        const period = alarmLevel > 0.7 ? 0.32 : 0.55;
        const hi = Math.floor(alarmPhase / period) % 2 === 1;
        alarmOsc.frequency.setTargetAtTime(hi ? 940 : 690, now, 0.02);
        alarmGain.gain.setTargetAtTime(alarmLevel > 0 ? 0.018 + alarmLevel * 0.03 : 0, now, 0.1);
      }
    },
  };
}
