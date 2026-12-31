// Piloto automático, com reação humana de 0,3 s. Serve para calibrar a dificuldade.
import { SABONETE as S, CORRIDA as C } from './config.js';
import { limitar } from './util.js';

export class Piloto {
  constructor(op = {}) {
    this.reacao = op.reacao ?? 0.3; this.ultrapassa = op.ultrapassa ?? true; this.erro = op.erro ?? 0.012;
    this.fila = []; this.relogio = 0; this.alvoX = null; this.decidir = 0; this.comando = { lateral: 0, olhar: false, toque: false };
    this.ruidoMao = 0; this.folga = op.folga ?? 0.95; this.kFaixa = op.kFaixa ?? 0.35;
  }

  pilotar(c, dt) {
    this.relogio += dt;
    this.fila.push({ t: this.relogio, x: c.sabao.x, vx: c.sabao.vx, v: c.eu.vx });
    while (this.fila.length > 1 && this.fila[1].t <= this.relogio - this.reacao) this.fila.shift();
    const visto = this.fila[0];
    // enxerga o sabonete com atraso e um pouco de erro
    this.ruidoMao += (-this.ruidoMao * 1.5 + (Math.random() - 0.5) * 9) * dt;
    const x = visto.x + this.ruidoMao * this.erro, vx = visto.vx;
    this.decidir -= dt;
    if (this.decidir <= 0) { this.decidir = 0.25; this.alvoX = this.ultrapassa ? this.caminho(c) : 0; }
    // Corre para o lado para onde o sabonete foge. "tomba" junta posição e
    // velocidade dele no único número que cresce sozinho; anular esse número é equilibrar.
    const lambda = (-S.ATRITO + Math.sqrt(S.ATRITO * S.ATRITO + 4 * S.FUGA)) / 2;
    const tomba = (S.FUGA / lambda) * x + vx + S.INERCIA * visto.v;
    const forca = (lambda + this.folga) / (S.INERCIA * (S.FUGA / lambda - S.ATRITO));
    // para trocar de faixa é preciso antes deixar o sabonete pender para o outro lado
    const faixa = limitar(c.eu.x - this.alvoX, -1.1, 1.1) * this.kFaixa;
    this.comando.lateral = limitar((forca * tomba + faixa) / C.latMax, -1, 1);
    this.comando.olhar = !c.olhada.fase ? c.bruno.dist < 4.6 && Math.abs(c.sabao.x) < S.BORDA * 0.5 || c.bruno.dist < 2.6 : false;
    this.comando.toque = !!c.salvar && c.salvar.t > 0.45 && c.salvar.t < 0.5;
    return this.comando;
  }

  caminho(c) {
    let melhor = c.eu.x, custo = 1e9;
    for (let i = 0; i <= 12; i++) {
      const x = C.xMin + 0.15 + (C.xMax - C.xMin - 0.3) * i / 12;
      let k = Math.abs(x - c.eu.x) * 0.5 + Math.abs(x) * 0.12;
      for (const r of c.rivais.lista) {
        if (r.fora || r.sumido) continue;
        const dz = r.z - c.eu.z; if (dz < -0.8 || dz > 7) continue;
        const falta = Math.max(0, 0.95 - Math.abs(r.x - x)); if (falta) k += falta * (8 - dz) * 0.7;
        if (dz < 0.8 && (r.x - c.eu.x) * (r.x - x) < 0) k += 6;
      }
      if (k < custo) { custo = k; melhor = x; }
    }
    return melhor;
  }
}
