// Todos os sons são feitos na hora com Web Audio. Nenhum arquivo, nenhuma música.
import { limitar, suave, misturar } from './util.js';

const ESPACOS = { corredor: 1.8, banheiro: 2.6, cela: 0.5 };
const NADA = 0.0001;

export class Som {
  constructor() { this.ctx = null; this.mudo = false; this.espaco = 'corredor'; this.abafado = 0; this.relogio = {}; this.vol = 0.9; }

  /** Só pode começar depois do primeiro toque da pessoa. */
  ligar() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.geral = c.createGain(); this.geral.gain.value = this.mudo ? 0 : this.vol;
    this.filtro = c.createBiquadFilter(); this.filtro.type = 'lowpass'; this.filtro.frequency.value = 20000;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.soma = c.createGain(); this.soma.connect(this.filtro).connect(comp).connect(this.geral).connect(c.destination);
    this.branco = this.criarRuido(2.5, 0); this.marrom = this.criarRuido(3, 1);
    this.ecoEntra = c.createGain(); this.ecos = {};
    for (const n in ESPACOS) {
      const v = c.createConvolver(), g = c.createGain(); v.buffer = this.criarEco(ESPACOS[n]); g.gain.value = n === this.espaco ? 1 : 0;
      this.ecoEntra.connect(g).connect(v).connect(this.soma); this.ecos[n] = g;
    }
    this.seco = c.createGain(); this.seco.connect(this.soma);
    this.molhado = c.createGain(); this.molhado.gain.value = 0.35; this.seco.connect(this.molhado).connect(this.ecoEntra);
    this.panos = []; this.panosBruno = []; this.vezP = 0; this.vezB = 0;
    for (let i = 0; i < 14; i++) this.panos.push(this.criarPano('equalpower'));
    for (let i = 0; i < 5; i++) this.panosBruno.push(this.criarPano('HRTF'));
    this.criarContinuos();
  }

  criarRuido(seg, marrom) {
    const c = this.ctx, b = c.createBuffer(1, Math.floor(c.sampleRate * seg), c.sampleRate), d = b.getChannelData(0); let u = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (marrom) { u = (u + 0.02 * w) / 1.02; d[i] = u * 3.5; } else d[i] = w; }
    return b;
  }
  /** Eco: ruído estéreo que decai e vai escurecendo, com os primeiros rebatimentos do corredor. */
  criarEco(seg) {
    const c = this.ctx, n = Math.floor(c.sampleRate * seg), b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k); let f = 0;
      for (let i = 0; i < n; i++) { const t = i / n, a = 0.55 - 0.45 * t; f += ((Math.random() * 2 - 1) - f) * a; d[i] = f * Math.pow(1 - t, 2.6) * 0.5; }
      for (const [ms, g] of [[13, 0.5], [23, -0.42], [37, 0.3], [61, -0.22]]) { const i = Math.floor((ms + k * 3) * c.sampleRate / 1000); if (i < n) d[i] += g; }
    }
    return b;
  }
  criarPano(modelo) {
    const c = this.ctx, p = c.createPanner(); p.panningModel = modelo; p.distanceModel = 'inverse'; p.refDistance = 1.6; p.rolloffFactor = 1.25; p.maxDistance = 60;
    const g = c.createGain(); g.gain.value = modelo === 'HRTF' ? 0.5 : 0.4; p.connect(this.soma); p.connect(g).connect(this.ecoEntra); return p;
  }
  onde(pos, bruno) {
    if (!pos) return this.seco;
    const L = bruno ? this.panosBruno : this.panos, p = bruno ? L[this.vezB = (this.vezB + 1) % L.length] : L[this.vezP = (this.vezP + 1) % L.length];
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y ?? 0.1; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y ?? 0.1, pos.z);
    return p;
  }

  // ------------------------------------------------------------- blocos de som
  sopro({ t = 0, dur = 0.1, tipo = 'bandpass', f = 1000, f2 = f, q = 1, vol = 0.3, ataque = 0.004, pos, bruno, buf }) {
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime + t, s = c.createBufferSource(), fi = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf || this.branco; s.loop = true; fi.type = tipo; fi.Q.value = q; fi.frequency.setValueAtTime(f, t0); fi.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    g.gain.setValueAtTime(NADA, t0); g.gain.linearRampToValueAtTime(vol, t0 + ataque); g.gain.exponentialRampToValueAtTime(NADA, t0 + dur);
    s.connect(fi).connect(g).connect(this.onde(pos, bruno)); s.start(t0, Math.random() * 1.8); s.stop(t0 + dur + 0.03);
  }
  nota({ t = 0, dur = 0.2, forma = 'sine', f = 440, f2 = f, vol = 0.2, ataque = 0.004, pos, bruno }) {
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
    o.type = forma; o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(Math.max(10, f2), t0 + dur);
    g.gain.setValueAtTime(NADA, t0); g.gain.linearRampToValueAtTime(vol, t0 + ataque); g.gain.exponentialRampToValueAtTime(NADA, t0 + dur);
    o.connect(g).connect(this.onde(pos, bruno)); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  metal(f, vol, dur, pos, t = 0) { [1, 1.51, 2.27, 2.93, 4.1, 5.37].forEach((k, i) => this.nota({ t, f: f * k * (1 + (Math.random() - 0.5) * 0.01), dur: dur / (1 + i * 0.45), vol: vol / (1 + i * 0.7), forma: i % 2 ? 'triangle' : 'sine', pos })); }

  // ------------------------------------------------------------------ contínuos
  continuo(fonte, ganho = 0, ...filtros) {
    const g = this.ctx.createGain(); g.gain.value = ganho; let n = fonte;
    for (const f of filtros) { n.connect(f); n = f; }
    n.connect(g).connect(this.seco); fonte.start(); return g;
  }
  filtroDe(tipo, f, q = 0.7) { const x = this.ctx.createBiquadFilter(); x.type = tipo; x.frequency.value = f; x.Q.value = q; return x; }
  oscilador(forma, f) { const o = this.ctx.createOscillator(); o.type = forma; o.frequency.value = f; return o; }
  laco(buf) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s; }

  criarContinuos() {
    this.zumbido = this.continuo(this.oscilador('sawtooth', 120), 0, this.filtroDe('bandpass', 480, 1.4));
    this.zumbido2 = this.continuo(this.oscilador('sine', 60), 0);
    this.canos = this.continuo(this.laco(this.marrom), 0, this.filtroDe('lowpass', 210));
    this.fAgua = this.filtroDe('bandpass', 3200, 0.35); this.agua = this.continuo(this.laco(this.branco), 0, this.fAgua);
    this.aguaGrave = this.continuo(this.laco(this.marrom), 0, this.filtroDe('bandpass', 620, 0.5));
    this.oGrave = [this.oscilador('sawtooth', 41.2), this.oscilador('sawtooth', 43.4), this.oscilador('sine', 61.7)];
    this.fGrave = this.filtroDe('lowpass', 160, 2); this.grave = this.ctx.createGain(); this.grave.gain.value = 0;
    this.oGrave.forEach((o) => { o.connect(this.fGrave); o.start(); }); this.fGrave.connect(this.grave).connect(this.seco);
    this.oGuincho = this.oscilador('triangle', 1700); this.fGuincho = this.filtroDe('bandpass', 2100, 3);
    this.tremGuincho = this.ctx.createGain(); this.tremGuincho.gain.value = 0.6; const lfo = this.oscilador('square', 23), lg = this.ctx.createGain(); lg.gain.value = 0.4; lfo.connect(lg).connect(this.tremGuincho.gain); lfo.start();
    this.guincho = this.continuo(this.oGuincho, 0, this.fGuincho, this.tremGuincho);
    this.fDesliza = this.filtroDe('bandpass', 1100, 1.2); this.desliza = this.continuo(this.laco(this.branco), 0, this.fDesliza);
  }
  ir(param, v, tempo = 0.08) { param.setTargetAtTime(v, this.ctx.currentTime, tempo); }

  // -------------------------------------------------------------- som por quadro
  /** e: { cam:{x,y,z}, frente:{x,y,z}, cena, dist, risco, z, olhando, correndo, vel, lampada, dtSom } */
  quadro(dt, e) {
    const c = this.ctx; if (!c) return;
    const L = c.listener;
    if (L.positionX) { L.positionX.value = e.cam.x; L.positionY.value = e.cam.y; L.positionZ.value = e.cam.z; L.forwardX.value = e.frente.x; L.forwardY.value = e.frente.y; L.forwardZ.value = e.frente.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(e.cam.x, e.cam.y, e.cam.z); L.setOrientation(e.frente.x, e.frente.y, e.frente.z, 0, 1, 0); }
    const esp = e.cena === 'cela' ? 'cela' : e.z > 128 ? 'banheiro' : 'corredor';
    if (esp !== this.espaco) { this.espaco = esp; for (const n in this.ecos) this.ir(this.ecos[n].gain, n === esp ? 1 : 0, 0.15); }
    const calado = e.silencio ? 0 : 1, mundo = (e.olhando ? 0.25 : 1) * calado;
    this.ir(this.filtro.frequency, e.silencio ? 60 : misturar(20000, 520, e.abafar || 0), 0.05); this.ir(this.soma.gain, calado, e.silencio ? 0.004 : 0.03);
    this.ir(this.zumbido.gain, 0.011 * (e.lampada ?? 1) * mundo); this.ir(this.zumbido2.gain, 0.014 * mundo);
    this.ir(this.canos.gain, (e.cena === 'cela' ? 0.02 : 0.055) * mundo);
    const banho = e.cena === 'vitoria' ? 1 : e.cena === 'cela' ? 0 : suave(60, 132, e.z);
    this.ir(this.agua.gain, 0.10 * banho * banho * mundo); this.ir(this.fAgua.frequency, 1500 + 2200 * banho); this.ir(this.aguaGrave.gain, 0.12 * banho * banho * mundo);
    // nota grave que cresce com o Bruno e some quando olho para ele
    const perto = e.correndo && !e.olhando ? 1 - limitar((e.dist - 1) / 11, 0, 1) : 0;
    this.ir(this.grave.gain, (e.grave ?? perto * perto * 0.20) * calado, e.olhando ? 0.05 : 0.2); this.ir(this.fGrave.frequency, 110 + 260 * perto); this.oGrave.forEach((o, i) => this.ir(o.detune, perto * 260 + i * 4, 0.4));
    const r = e.correndo && !e.olhando ? suave(0.55, 1, e.risco) : 0;
    this.ir(this.guincho.gain, r * 0.05 * calado, 0.03); this.ir(this.oGuincho.frequency, 1350 + r * 1300 + Math.random() * 160, 0.02);
    const d = limitar(e.desliza || 0, 0, 1); this.ir(this.desliza.gain, d * 0.10 * calado, 0.03); this.ir(this.fDesliza.frequency, 600 + d * 1500);
    if (e.silencio) return;
    this.respirar(dt, e); this.distantes(dt, e);
  }

  cada(nome, dt, periodo) { const r = this.relogio; r[nome] = (r[nome] ?? periodo * 0.5) - dt; if (r[nome] > 0) return false; r[nome] = periodo; return true; }

  respirar(dt, e) {
    if (e.respira) {
      const ritmo = e.respira === 'correndo' ? 0.66 : e.respira === 'susto' ? 0.42 : 2.3, v = e.respira === 'calmo' ? 0.035 : 0.055;
      if (this.cada('teco', dt, ritmo)) { const s = this.relogio.lado = !this.relogio.lado; this.sopro({ dur: ritmo * (s ? 0.55 : 0.75), f: s ? 1500 : 850, f2: s ? 2300 : 480, q: 0.9, vol: v * (s ? 0.7 : 1), ataque: ritmo * 0.2 }); }
    }
    if (e.bruno && e.dist < 7) {
      const k = 1 - limitar((e.dist - 1) / 6, 0, 1);
      if (this.cada('respBruno', dt, 0.95)) { const s = this.relogio.ladoB = !this.relogio.ladoB; this.sopro({ dur: 0.85, f: s ? 620 : 300, f2: s ? 900 : 170, q: 1.4, vol: (0.25 + 0.5 * k) * (s ? 0.6 : 1), ataque: 0.2, pos: { x: e.bruno.x, y: 1.75, z: e.bruno.z }, bruno: true }); }
      if (e.dist < 4 && !e.olhando && this.cada('coracao', dt, misturar(0.5, 0.85, limitar(e.dist / 4, 0, 1)))) { this.nota({ f: 62, f2: 38, dur: 0.16, vol: 0.5 }); this.nota({ t: 0.17, f: 54, f2: 34, dur: 0.2, vol: 0.34 }); }
    }
  }
  distantes(dt, e) {
    if (e.cena === 'cela' || e.olhando) return;
    if (this.cada('metalLonge', dt, 6 + Math.random() * 9)) { const pos = { x: (Math.random() - 0.5) * 4, y: 1.5, z: e.z + (Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 14) }; Math.random() < 0.5 ? this.metal(170 + Math.random() * 160, 0.7, 1.6, pos) : this.sopro({ dur: 0.9, f: 300, f2: 90, q: 3, vol: 1.4, buf: this.marrom, pos }); }
  }

  // ----------------------------------------------------------------- receitas
  pe(pos, forca = 1, poca = false) {
    const k = 0.85 + Math.random() * 0.3;
    this.sopro({ dur: 0.055, tipo: 'lowpass', f: 420 * k, f2: 130, q: 0.8, vol: 0.55 * forca, ataque: 0.002, pos }); // calcanhar
    this.sopro({ t: 0.012, dur: poca ? 0.2 : 0.085, f: (poca ? 1500 : 2300) * k, f2: poca ? 3400 : 1200, q: 0.8, vol: (poca ? 0.42 : 0.2) * forca, pos }); // sola molhada
  }
  bota(pos, forca = 1) {
    this.nota({ f: 92, f2: 42, dur: 0.17, vol: 0.95 * forca, ataque: 0.002, pos, bruno: true });
    this.sopro({ dur: 0.07, tipo: 'lowpass', f: 900, f2: 220, vol: 0.7 * forca, ataque: 0.001, pos, bruno: true });
    this.sopro({ t: 0.05, dur: 0.12, f: 1900, f2: 900, q: 0.8, vol: 0.12 * forca, pos, bruno: true });
  }
  rangido(pos, forca = 1) { for (let i = 0; i < 5; i++) this.nota({ t: i * 0.07 + Math.random() * 0.02, forma: 'sawtooth', f: 260 + i * 34 + Math.random() * 40, f2: 200 + i * 30, dur: 0.07, vol: 0.07 * forca, pos, bruno: true }); }
  apito(pos) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime, o = this.oscilador('square', 2450), l = this.oscilador('sine', 36), lg = c.createGain(), g = c.createGain(), f = this.filtroDe('bandpass', 2600, 2.4);
    lg.gain.value = 190; l.connect(lg).connect(o.frequency); g.gain.setValueAtTime(NADA, t0);
    for (const [a, b] of [[0, 0.18], [0.27, 0.85]]) { g.gain.setTargetAtTime(0.55, t0 + a, 0.012); g.gain.setTargetAtTime(NADA, t0 + b, 0.03); }
    o.connect(f).connect(g).connect(this.onde(pos, true)); o.start(); l.start(); o.stop(t0 + 1.2); l.stop(t0 + 1.2); this.sopro({ dur: 0.8, f: 3600, q: 1.5, vol: 0.1, pos, bruno: true });
  }
  esbarrao(pos) { this.sopro({ dur: 0.13, tipo: 'lowpass', f: 700, f2: 160, vol: 0.9, pos }); this.sopro({ t: 0.02, dur: 0.16, f: 1800, f2: 700, q: 1.2, vol: 0.4, pos }); this.nota({ f: 210, f2: 90, dur: 0.1, vol: 0.3, pos }); }
  parede() { this.nota({ f: 120, f2: 60, dur: 0.14, vol: 0.5 }); this.sopro({ dur: 0.2, f: 900, f2: 500, vol: 0.22 }); }
  poca() { this.sopro({ dur: 0.28, f: 1100, f2: 3600, q: 0.7, vol: 0.4 }); }
  ploc() { this.nota({ f: 300, f2: 940, dur: 0.075, vol: 0.55 }); this.nota({ t: 0.06, f: 720, f2: 260, dur: 0.12, vol: 0.28 }); this.sopro({ dur: 0.08, f: 2600, q: 2, vol: 0.2 }); }
  quique(pos, n) { const v = [0, 0.9, 0.55, 0.3][n] || 0.3; this.nota({ f: 330 - n * 40, f2: 140, dur: 0.08, vol: v, pos }); this.sopro({ dur: 0.09, f: 1300, f2: 600, q: 1.4, vol: v * 0.7, pos }); }
  agarrou() { this.sopro({ dur: 0.1, f: 900, f2: 1700, vol: 0.5 }); this.nota({ f: 420, f2: 700, dur: 0.14, vol: 0.3 }); this.nota({ t: 0.12, f: 630, f2: 940, dur: 0.18, vol: 0.25 }); }
  tombo(pos) { this.quique(pos, 1); this.sopro({ t: 0.1, dur: 0.35, f: 1000, f2: 2600, vol: 0.35, pos }); }
  estalo(pos) { this.sopro({ dur: 0.03, tipo: 'highpass', f: 3000, vol: 0.5, ataque: 0.001, pos }); this.nota({ f: 120, dur: 0.09, forma: 'square', vol: 0.05, pos }); }
  pingo(pos) { const f = 900 + Math.random() * 900; this.nota({ f, f2: f * 1.7, dur: 0.06, vol: 0.5, pos }); this.nota({ t: 0.03, f: f * 1.5, f2: f * 0.8, dur: 0.07, vol: 0.2, pos }); }
  porta(pos) { this.metal(98, 1.3, 1.2, pos); this.sopro({ dur: 0.16, tipo: 'lowpass', f: 1500, f2: 200, vol: 1.4, pos }); this.metal(130, 0.6, 0.7, pos, 0.21); }
  grade(pos) { for (let i = 0; i < 8; i++) this.metal(240 + i * 9, 0.22, 0.12, pos, i * 0.062); this.metal(150, 1.1, 1.3, pos, 0.55); }
  lata() { this.metal(310, 0.32, 1.1); this.metal(287, 0.18, 0.8, null, 0.24); this.metal(296, 0.09, 0.6, null, 0.52); this.sopro({ dur: 0.05, tipo: 'highpass', f: 1800, vol: 0.3 }); }
  contagem(ultimo) { this.nota({ forma: 'triangle', f: ultimo ? 880 : 440, dur: ultimo ? 0.5 : 0.16, vol: 0.32 }); this.sopro({ dur: 0.04, f: 2200, vol: 0.18 }); }
  posicao(ganhou) { if (ganhou) { this.nota({ forma: 'triangle', f: 620, dur: 0.09, vol: 0.2 }); this.nota({ t: 0.07, forma: 'triangle', f: 930, dur: 0.14, vol: 0.2 }); } else this.nota({ forma: 'triangle', f: 380, f2: 250, dur: 0.18, vol: 0.16 }); }
  clique() { this.nota({ f: 520, f2: 760, dur: 0.06, vol: 0.2 }); }
  vapor() { this.sopro({ dur: 1.1, f: 900, f2: 5000, q: 0.4, vol: 0.55, ataque: 0.35 }); }
  derrota() { this.nota({ forma: 'triangle', f: 233, f2: 220, dur: 0.35, vol: 0.2, t: 0.1 }); this.nota({ forma: 'triangle', f: 207, f2: 196, dur: 0.35, vol: 0.2, t: 0.5 }); this.nota({ forma: 'triangle', f: 185, f2: 150, dur: 0.95, vol: 0.22, t: 0.9 }); }

  calar(v) { this.mudo = v; if (this.ctx) this.geral.gain.setTargetAtTime(v ? 0 : this.vol, this.ctx.currentTime, 0.02); }
  pausar(v) { if (this.ctx) v ? this.ctx.suspend() : this.ctx.resume(); }
}
