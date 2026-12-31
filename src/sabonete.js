// O coração do jogo: o sabonete solto sobre as palmas, e a queda dele no chão.
import { SABONETE as S, QUEDA } from './config.js';
import { limitar } from './util.js';

/** Sabonete na mão. x lateral (+X = esquerda da tela), z frente/trás, a partir do centro da palma. */
export class SaboneteNaMao {
  constructor(sorteio, ruido) { this.sorteio = sorteio; this.ruido = ruido; this.zerar(); }

  zerar() {
    this.x = 0; this.z = 0; this.vx = 0; this.vz = 0; this.molhado = 0; this.giro = 0; this.vGiro = 0; this.caiu = 0; this.eixo = null;
    this.fase = this.sorteio() * 200;
  }

  empurrar(vx, vz = 0) { this.vx += vx; this.vz += vz; this.vGiro += vx * 6 + vz * 3; }

  passo(dt, tempo, aLat, aFrente, passada) {
    const atrito = S.ATRITO * (this.molhado > 0 ? S.atritoMolhado : 1);
    this.molhado = Math.max(0, this.molhado - dt);
    const n = this.ruido(this.fase + tempo * S.ruidoFreq) * 1.35;
    const depois = Math.max(0, tempo - S.carencia);
    const forca = tempo < S.carencia ? 0 : S.TREMOR * (S.tremorInicio + (1 - S.tremorInicio) * Math.min(1, depois / S.tremorCheio));
    const ax = S.FUGA * this.x - atrito * this.vx - S.INERCIA * aLat + forca * limitar(n, -1, 1);
    this.vx += ax * dt; this.x += this.vx * dt;
    // eixo frente/trás: a palma é uma tigela rasa, o sabonete sempre quer voltar
    const az = -S.z.mola * this.z - S.z.freio * this.vz - S.z.freada * aFrente * 0.12 + passada * S.z.passada;
    this.vz += az * dt; this.z += this.vz * dt;
    // gira devagar enquanto desliza
    this.vGiro += (this.vx * 5.5 - this.vGiro * 2.2 - this.giro * 1.1) * dt; this.giro += this.vGiro * dt;
    if (Math.abs(this.x) > S.BORDA) { this.caiu = Math.sign(this.x); this.eixo = 'lado'; }
    else if (this.z > S.z.frente) { this.caiu = 1; this.eixo = 'frente'; }
    else if (this.z < S.z.tras) { this.caiu = 1; this.eixo = 'tras'; }
    return this.caiu;
  }

  /** 0 no centro, 1 na borda. */
  get risco() { return limitar(Math.abs(this.x) / S.BORDA, 0, 1); }
}

/** Sabonete solto no mundo: cai, quica e desliza no chão molhado. */
export class SaboneteSolto {
  constructor() { this.p = { x: 0, y: 0, z: 0 }; this.v = { x: 0, y: 0, z: 0 }; this.r = { x: 0, y: 0, z: 0 }; this.w = { x: 0, y: 0, z: 0 }; this.ativo = false; this.quiques = 0; }
  soltar(p, v, sorteio) {
    Object.assign(this.p, p); Object.assign(this.v, v); this.r.x = this.r.z = 0; this.r.y = 0;
    this.w.x = sorteio.entre(4, 9) * sorteio.sinal(); this.w.z = sorteio.entre(4, 9) * sorteio.sinal(); this.w.y = sorteio.entre(-4, 4);
    this.ativo = true; this.quiques = 0;
  }
  passo(dt, aoQuicar) {
    if (!this.ativo) return;
    const { p, v, r, w } = this, chao = 0.013;
    v.y -= QUEDA.gravidade * dt;
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    r.x += w.x * dt; r.y += w.y * dt; r.z += w.z * dt;
    if (p.y < chao) {
      p.y = chao;
      const bate = -v.y;
      if (this.quiques < 2) {
        v.y = Math.max(bate * QUEDA.quique, this.quiques === 0 ? 1.7 : 0.95); this.quiques++;
        w.x *= 0.55; w.z *= 0.55; w.y += v.x * 4; aoQuicar?.(this.quiques, bate);
      } else {
        if (v.y < 0) v.y = 0;
        if (this.quiques === 2) { this.quiques = 3; aoQuicar?.(3, bate); }
      }
    }
    if (this.quiques >= 3) {
      const k = Math.exp(-QUEDA.atritoChao * dt); v.x *= k; v.z *= k; w.y *= Math.exp(-0.9 * dt);
      const a = Math.exp(-16 * dt); // deita no chão
      r.x = Math.round(r.x / Math.PI) * Math.PI * (1 - a) + r.x * a; r.z = Math.round(r.z / Math.PI) * Math.PI * (1 - a) + r.z * a; w.x *= a; w.z *= a;
    }
    if (p.x > 2.3 || p.x < -2.3) { p.x = limitar(p.x, -2.3, 2.3); v.x *= -0.5; }
  }
}
