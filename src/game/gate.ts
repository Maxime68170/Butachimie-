/**
 * Light client-side access screen shown before the boot loader and any
 * WebSocket. The expected secret is stored only as a SHA-256 digest.
 */
const KEY = 'butachimie-gate-v1';
const DIGEST = '9baf3a40312f39849f46dad1040f2f039f1cffa1238c41e9db675315cfad39b6';

function normalize(raw: string): string {
  return raw.trim().toLowerCase();
}

function hexOf(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function rotr(n: number, x: number): number {
  return (x >>> n) | (x << (32 - n));
}

/** SHA-256 when Web Crypto is unavailable (insecure context, older WebViews). */
function sha256Fallback(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array((bytes.length + 9 + 63) & ~63);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 4, bitLen >>> 0);
  const w = new Uint32Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
}

async function digest(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const buf = await subtle.digest('SHA-256', data);
    return hexOf(new Uint8Array(buf));
  }
  return sha256Fallback(text);
}

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let miss = 0;
  for (let i = 0; i < a.length; i++) miss |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return miss === 0;
}

function storedOk(): boolean {
  try {
    return localStorage.getItem(KEY) === 'ok';
  } catch {
    return false;
  }
}

function remember(): void {
  try {
    localStorage.setItem(KEY, 'ok');
  } catch {
    /* private mode: access lasts for this visit only */
  }
}

export function gateOpen(): boolean {
  if (storedOk()) return true;
  try {
    return new URLSearchParams(location.search).get('debug') === '1';
  } catch {
    return false;
  }
}

function markOpen(): void {
  document.documentElement.classList.add('gate-ok');
}

/**
 * Resolves once the visitor may load the game (already remembered, debug
 * flag, or a valid form submission). Does not connect the network or start
 * the 3D boot itself.
 */
export function unlockGate(): Promise<void> {
  if (gateOpen()) {
    markOpen();
    return Promise.resolve();
  }

  const root = document.getElementById('gate');
  const form = document.getElementById('gate-form') as HTMLFormElement | null;
  const field = document.getElementById('gate-pass') as HTMLInputElement | null;
  const error = document.getElementById('gate-err');
  if (!root || !form || !field) {
    markOpen();
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const done = (): void => {
      remember();
      markOpen();
      field.blur();
      resolve();
    };

    const fail = (): void => {
      if (error) {
        error.hidden = false;
        error.textContent = 'Mot de passe incorrect';
      }
      field.value = '';
      field.focus();
      field.setAttribute('aria-invalid', 'true');
      root.classList.remove('shake');
      void root.offsetWidth;
      root.classList.add('shake');
    };

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = normalize(field.value);
      if (!value) {
        fail();
        return;
      }
      const submit = form.querySelector('button');
      if (submit) submit.disabled = true;
      void digest(value).then((hex) => {
        if (submit) submit.disabled = false;
        if (same(hex, DIGEST)) done();
        else fail();
      });
    });

    window.setTimeout(() => field.focus(), 80);
  });
}
