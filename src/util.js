// Funções pequenas usadas em todo o jogo.

export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;
export const limitar = (v, a, b) => (v < a ? a : v > b ? b : v);
export const misturar = (a, b, t) => a + (b - a) * t;
export const suave = (a, b, v) => { const t = limitar((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const aproximar = (a, b, passo) => (a < b ? Math.min(b, a + passo) : Math.max(b, a - passo));
/** Aproximação exponencial que não depende da taxa de quadros. */
export const amaciar = (a, b, taxa, dt) => a + (b - a) * (1 - Math.exp(-taxa * dt));
export const entraSai = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Sorteio com semente (mulberry32), para poder repetir uma corrida nos testes. */
export function criarSorteio(semente = (Math.random() * 2 ** 32) >>> 0) {
  let s = semente >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.entre = (a, b) => a + (b - a) * f();
  f.inteiro = (a, b) => Math.floor(a + (b - a + 1) * f());
  f.sinal = () => (f() < 0.5 ? -1 : 1);
  f.um = (lista) => lista[Math.floor(f() * lista.length)];
  f.embaralhar = (lista) => {
    for (let i = lista.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [lista[i], lista[j]] = [lista[j], lista[i]]; }
    return lista;
  };
  return f;
}

/** Ruído suave de uma dimensão, entre -1 e 1, próprio de cada semente. */
export function criarRuido(sorteio) {
  const v = new Float32Array(256);
  for (let i = 0; i < 256; i++) v[i] = sorteio() * 2 - 1;
  return (x) => {
    const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10);
    return v[i & 255] * (1 - u) + v[(i + 1) & 255] * u;
  };
}

/** Mola amortecida. Sempre se empurra a velocidade, nunca a posição. */
export class Mola {
  constructor(rigidez = 210, freio = 19, limite = Infinity) {
    this.k = rigidez; this.c = freio; this.limite = limite; this.x = 0; this.v = 0;
  }
  empurrar(dv) { this.v += dv; }
  zerar() { this.x = 0; this.v = 0; }
  passo(dt, alvo = 0) {
    // divide passos longos: a mola nunca explode com quadro lento
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-this.k * (this.x - alvo) - this.c * this.v) * h;
      this.x += this.v * h;
    }
    if (this.x > this.limite) { this.x = this.limite; this.v = Math.min(0, this.v); }
    if (this.x < -this.limite) { this.x = -this.limite; this.v = Math.max(0, this.v); }
    return this.x;
  }
}

export function formatarTempo(s) {
  const c = Math.max(0, Math.round(s * 100)), m = Math.floor(c / 6000);
  return `${m}:${String(Math.floor((c % 6000) / 100)).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
}
export const formatarCurto = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
