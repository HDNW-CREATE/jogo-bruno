// Mouse, teclado e toque viram um comando só. Direita na tela = -X no mundo.
import { CORRIDA } from './config.js';
import { limitar } from './util.js';

const curva = (p, cheio) => { const z = CORRIDA.zonaMorta, a = limitar((Math.abs(p) - z) / (cheio - z), 0, 1); return Math.sign(p) * a * (0.55 + 0.45 * a); };

export class Controles {
  /** aoTecla(nome): 'recomecar' | 'pausar' */
  constructor(aoTecla, alvo = document) {
    this.modo = 'mouse'; this.mouse = 0; this.canto = 0; this.teclas = new Set(); this.botaoDireito = false; this.olhoTela = false; this.olharPreso = false; this.toque = false; this.dedo = null; this.dedoLado = 0;
    addEventListener('keydown', (e) => this.tecla(e, true, aoTecla)); addEventListener('keyup', (e) => this.tecla(e, false, aoTecla));
    addEventListener('blur', () => this.soltarTudo());
    alvo.addEventListener('pointermove', (e) => this.mover(e)); alvo.addEventListener('pointerdown', (e) => this.apertar(e));
    for (const n of ['pointerup', 'pointercancel']) alvo.addEventListener(n, (e) => this.soltar(e));
    alvo.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** O clique em JOGAR deixa o ponteiro num canto. Até ele passar pelo centro, parado ali não vale como direção. */
  estacionarMouse() { this.canto = Math.abs(this.mouse) < 0.3 ? 0 : this.mouse; }
  soltarTudo() { this.teclas.clear(); this.botaoDireito = false; this.olhoTela = false; this.dedo = null; this.dedoLado = 0; }

  tecla(e, baixou, aoTecla) {
    const c = e.code;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(c)) e.preventDefault();
    if (!baixou) { this.teclas.delete(c); return; }
    if (e.repeat) return;
    this.teclas.add(c); this.toque = true;
    if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(c)) this.modo = 'teclado';
    if (c === 'Space') this.olharPreso = true;
    if (c === 'KeyR' || c === 'Enter') { if (c === 'Enter' && document.activeElement?.tagName === 'BUTTON') return; aoTecla('recomecar'); }
    if (c === 'Escape') aoTecla('pausar');
  }

  mover(e) {
    if (e.pointerType === 'touch') {
      if (this.dedo !== e.pointerId) return;
      const alcance = Math.max(46, Math.min(innerWidth, 620) * 0.17); let d = e.clientX - this.ancora;
      // a âncora acompanha o dedo: inverter o lado responde na hora
      if (Math.abs(d) > alcance) { this.ancora = e.clientX - Math.sign(d) * alcance; d = Math.sign(d) * alcance; }
      this.dedoLado = curva(d / alcance, 1); return;
    }
    const p = (e.clientX / innerWidth) * 2 - 1;
    if (this.modo !== 'mouse' && Math.abs(p - this.mouseAntes) < 0.03) return;
    this.modo = 'mouse'; this.mouse = this.mouseAntes = p;
    if (this.canto && (Math.abs(p) < 0.3 || p * this.canto < 0)) this.canto = 0;
  }
  apertar(e) {
    this.toque = true;
    if (e.pointerType === 'touch') { if (this.dedo === null && e.clientY > innerHeight * 0.4) { this.dedo = e.pointerId; this.ancora = e.clientX; this.dedoLado = 0; this.modo = 'dedo'; } return; }
    if (e.button === 2) { this.botaoDireito = true; this.olharPreso = true; }
  }
  soltar(e) { if (e.pointerId === this.dedo) { this.dedo = null; this.dedoLado = 0; } if (e.button === 2) this.botaoDireito = false; }
  olhoDaTela(v) { this.olhoTela = v; if (v) { this.olharPreso = true; this.toque = true; } }

  /** lateral: +1 é +X do mundo (esquerda da tela). */
  comando() {
    const t = this.teclas; let direita = 0;
    if (this.modo === 'teclado') direita = (t.has('KeyD') || t.has('ArrowRight') ? 1 : 0) - (t.has('KeyA') || t.has('ArrowLeft') ? 1 : 0);
    else if (this.modo === 'dedo') direita = this.dedoLado; else direita = this.canto ? curva(Math.sign(this.canto) * Math.max(0, Math.abs(this.mouse) - Math.abs(this.canto)), 0.2) : curva(this.mouse, 0.62);
    const c = (this._c ??= {}); c.lateral = -direita; c.olhar = t.has('Space') || this.botaoDireito || this.olhoTela || this.olharPreso; c.toque = this.toque;
    return c;
  }
  /** Depois do passo que usou o comando, limpa os toques curtos. */
  consumir() { this.toque = false; this.olharPreso = false; }
}
