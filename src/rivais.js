// Os adversários: velocidade, escolha de caminho, encontrões, tombos e banhos.
import { RIVAIS as R, CORRIDA, BRUNO } from './config.js';
import { criarRuido, limitar, aproximar } from './util.js';

export const DURACAO = { pula: 0.98, pegar: 1.766, escorregar: 1.366, empurrao: 0.666, olhar: 1.333 };

export class Rivais {
  constructor(corredores, vagas, sorteio, pocas) {
    this.sorteio = sorteio; this.pocas = pocas; this.banhos = 0;
    this.lista = corredores.filter((c) => !c.eu).map((c) => ({
      cfg: c, id: c.id, x: vagas[c.vaga].x, z: vagas[c.vaga].z, vx: 0, vz: 0, r: c.raio, massa: c.jeito.massa || 1,
      base: c.vel * R.ritmo * (1 + sorteio.entre(-0.012, 0.012)), ruido: criarRuido(sorteio), fase: sorteio() * 100,
      estado: 'correr', t: 0, alvoX: vagas[c.vaga].x, decidir: sorteio() * 0.2, troca: sorteio.entre(0.8, 2), espera: 0, reacao: sorteio.entre(0, 0.22),
      olhar: sorteio.entre(4, 14), fora: false, sumido: false, chegou: false, gesto: null, faixa: 0,
    }));
    // cada um prefere uma faixa: o pelotão se espalha em zigue-zague e sobra vão
    const lados = sorteio.sinal();
    this.lista.forEach((r, i) => { r.faixa = lados * (i % 2 ? 1 : -1) * sorteio.entre(0.75, 1.45) * (sorteio() < 0.15 ? 0.2 : 1); });
    this.planejarTombos();
  }

  planejarTombos() {
    const s = this.sorteio, n = s.inteiro(R.tombosMin, R.tombosMax);
    this.tombos = [];
    for (let i = 0; i < n; i++) this.tombos.push({ t: 4.5 + (i + s.entre(0.1, 0.9)) * (23 / n), feito: false });
  }

  passo(dt, m) {
    this.verTombos(m);
    for (const r of this.lista) if (!r.fora && !r.sumido) this.andar(r, dt, m);
    // três voltas de separação: ninguém atravessa ninguém
    for (let k = 0; k < 3; k++) this.separar(m);
    this.verBruno(m);
  }

  limites(r) {
    let max = R.xMax, min = R.xMin;
    for (const p of this.m.portas) if (r.z > p.z0 - 1.6 && r.z < p.z1 + 0.5) max = Math.min(max, p.x0 - r.r - 0.02);
    for (const a of this.m.armarios) if (r.z > a.z0 - 1.6 && r.z < a.z1 + 0.5) min = Math.max(min, a.x1 + r.r + 0.02);
    return [min, Math.max(min + 0.1, max)];
  }

  velocidade(r, m) {
    const j = r.cfg.jeito;
    let v = r.base * (1 + R.variacao * r.ruido(r.fase + m.tempo * 0.16));
    const vao = r.z - m.eu.z; // ajuste discreto: quem abriu demais afrouxa, quem ficou logo atrás aperta
    v *= 1 - R.elastico * limitar((vao - 9) / 14, 0, 1) + R.elastico * limitar((-vao - 1) / 6, 0, 1) * (vao > -9 ? 1 : 0);
    v *= 1 + R.impulso * (1 - limitar((m.tempo - 1.5) / R.impulsoTempo, 0, 1)); // pelotão sai forte e abre caminho
    if (j.arranque && r.z > m.chegada - R.arranqueMetros) v *= R.arranque;
    return v;
  }

  andar(r, dt, m) {
    this.m = m;
    r.t += dt; r.espera = Math.max(0, r.espera - dt);
    const largou = limitar((m.tempo - r.reacao) / 0.9, 0, 1);
    let vAlvo = this.velocidade(r, m) * largou, parado = false;
    if (r.estado === 'pula') { vAlvo = 0; parado = true; if (r.t > DURACAO.pula) this.mudar(r, 'pegar'); }
    else if (r.estado === 'pegar') { vAlvo = 0; parado = true; if (r.t > DURACAO.pegar) this.mudar(r, 'correr'); }
    else if (r.estado === 'escorregar') { vAlvo = r.t < 0.8 ? 1.5 : 0.5; parado = true; if (r.t > DURACAO.escorregar) this.mudar(r, 'correr'); }
    r.vz = aproximar(r.vz, vAlvo, (parado ? 5.5 : 3.2) * dt);
    if (!parado) this.escolher(r, dt, m);
    const [min, max] = this.limites(r);
    const dx = limitar(r.alvoX, min, max) - r.x, j = r.cfg.jeito;
    const vMax = R.latMax * (j.miudo ? 1.2 : 1) * (parado ? 0 : Math.min(1, r.vz / 2));
    r.vx = aproximar(r.vx, limitar(dx * 3.2, -vMax, vMax), R.latAcel * dt);
    r.x += r.vx * dt; r.z += r.vz * dt;
    if (r.x < min) { r.x = Math.min(min, r.x + 1.6 * dt); r.vx = Math.max(0, r.vx); }
    if (r.x > max) { r.x = Math.max(max, r.x - 1.6 * dt); r.vx = Math.min(0, r.vx); }
    this.gestos(r, dt, m);
    if (r.z > m.chegada && !r.chegou) { r.chegou = true; m.eventos.push({ tipo: 'rival_chegou', id: r.id }); }
    if (r.z > m.chegada + 2.2) r.sumido = true;
  }

  gestos(r, dt, m) {
    if (r.gesto && (r.gesto.t -= dt) <= 0) r.gesto = null;
    const medo = m.bruno.dist < 6 && r.z < m.eu.z + 3 ? 3.2 : 1;
    r.olhar -= dt * medo;
    if (r.olhar <= 0 && r.estado === 'correr') { r.olhar = this.sorteio.entre(6, 16); if (!r.gesto) r.gesto = { nome: 'olhar_para_tras', t: DURACAO.olhar }; }
  }

  /** Olha 4 m à frente e escolhe a faixa mais livre. */
  escolher(r, dt, m) {
    const j = r.cfg.jeito, s = this.sorteio;
    r.decidir -= dt; r.troca -= dt;
    if (r.decidir > 0) return;
    r.decidir = 0.12 + s() * 0.1;
    const [min, max] = this.limites(r);
    let gosto = m.tempo < 1.2 ? r.x : r.faixa;
    if (j.inquieto && r.troca <= 0) { r.troca = s.entre(0.9, 2.1); r.faixa = gosto = s.entre(min, max); }
    if (j.fecha && m.eu.z < r.z && r.z - m.eu.z < 3.2) gosto = m.eu.x;
    let melhor = r.alvoX, custoMelhor = 1e9;
    const N = 12;
    for (let i = 0; i <= N; i++) {
      const x = i === N ? limitar(gosto, min, max) : min + (max - min) * (i / (N - 1));
      let c = Math.abs(x - r.x) * 0.55 + Math.abs(x - gosto) * (j.fecha ? 1.3 : 0.45) + Math.abs(x) * 0.06;
      c += this.custo(r, x, m.eu, CORRIDA.raio) * (j.fecha ? 0.25 : 1);
      if (!j.fecha) c += this.ceder(r, x, m.eu);
      for (const o of this.lista) if (o !== r && !o.fora && !o.sumido) c += this.custo(r, x, o, o.r);
      if (c < custoMelhor) { custoMelhor = c; melhor = x; }
    }
    r.alvoX = r.alvoX + (melhor - r.alvoX) * Math.min(1, j.desvio ?? 1);
  }

  /** Ouviu alguém chegando nas costas: abre um pouco de espaço. */
  ceder(r, x, eu) {
    const dz = r.z - eu.z;
    if (dz < 0.6 || dz > 2.4) return 0;
    return Math.max(0, 0.9 - Math.abs(eu.x - x)) * R.gentileza;
  }

  custo(r, x, o, raio) {
    const dz = o.z - r.z, soma = r.r + raio + (r.cfg.jeito.miudo ? 0.02 : 0.12);
    if (dz > R.visao || dz < -1.0) return 0;
    if (Math.abs(dz) < soma) { // está ao lado: não dá para passar por dentro
      const cruza = (o.x - r.x) * (o.x - x) < 0 || Math.abs(o.x - x) < soma;
      return cruza ? 5 : 0;
    }
    if (dz < 0) return 0;
    const fecha = r.vz - o.vz;
    if (fecha < 0.05) return Math.abs(o.x - x) < soma * 0.8 ? 0.25 : 0;
    const falta = Math.max(0, soma - Math.abs(o.x - x)) / soma;
    return falta > 0 ? (0.6 + falta) * (R.visao - dz + 0.6) * (o.estado && o.estado !== 'correr' ? 1.8 : 0.9) : 0;
  }

  separar(m) {
    const L = this.lista;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (a.fora || a.sumido) continue;
      for (let k = i + 1; k < L.length; k++) {
        const b = L[k]; if (b.fora || b.sumido) continue;
        const dx = b.x - a.x, dz = b.z - a.z, s = a.r + b.r, d2 = dx * dx + dz * dz;
        if (d2 >= s * s) continue;
        const d = Math.sqrt(d2) || 0.001, falta = s - d, pa = b.massa / (a.massa + b.massa);
        const nx = d2 > 1e-6 ? dx / d : 1, nz = d2 > 1e-6 ? dz / d : 0;
        a.x -= nx * falta * pa; a.z -= nz * falta * pa; b.x += nx * falta * (1 - pa); b.z += nz * falta * (1 - pa);
        // quem vem de trás não atropela: acompanha a velocidade de quem está na frente
        if (Math.abs(nz) > 0.6) { const [tras, frente] = nz > 0 ? [a, b] : [b, a]; tras.vz = Math.min(tras.vz, frente.vz + 0.05); }
        if (!a.espera && !b.espera && a.estado === 'correr' && b.estado === 'correr' && m.tempo > 1.5) {
          const quem = a.cfg.jeito.empurra ? a : b.cfg.jeito.empurra ? b : this.sorteio() < 0.35 ? a : null;
          a.espera = b.espera = 2.5;
          if (quem) quem.gesto = { nome: 'empurrao_leve', t: DURACAO.empurrao };
        }
      }
      this.m = m; const [min, max] = this.limites(a);
      a.x = limitar(a.x, Math.min(min, a.x + 0.02), Math.max(max, a.x - 0.02)); a.x = limitar(a.x, -2.1, 2.1);
    }
  }

  mudar(r, estado) { r.estado = estado; r.t = 0; r.gesto = null; }

  verTombos(m) {
    for (const t of this.tombos) {
      if (t.feito || m.tempo < t.t) continue;
      const frente = this.lista.filter((r) => !r.fora && !r.sumido && r.estado === 'correr' && !r.cfg.jeito.firme && !r.jaCaiu && r.z - m.eu.z > 2.6 && r.z - m.eu.z < 17 && r.z < m.chegada - 8);
      const molhado = frente.filter((r) => this.pocas.some((p) => r.z > p.z0 && r.z < p.z1 && r.x > p.x0 - 0.2 && r.x < p.x1 + 0.2));
      const cansou = m.tempo > t.t + 3.2;
      if (!molhado.length && !(cansou && frente.length)) { if (m.tempo > t.t + 8) t.feito = true; continue; }
      const lista = molhado.length ? molhado : frente, pesado = lista.find((r) => r.cfg.jeito.escorrega);
      const r = pesado || this.sorteio.um(lista);
      t.feito = true; r.jaCaiu = true;
      this.mudar(r, molhado.length && this.sorteio() < 0.4 ? 'escorregar' : 'pula');
      m.eventos.push({ tipo: 'tombo', id: r.id, x: r.x, z: r.z, como: r.estado });
    }
  }

  /** Quem ficou para trás do Bruno vai para o banho (no máximo 3). */
  verBruno(m) {
    const zb = m.eu.z - m.bruno.dist;
    for (const r of this.lista) {
      if (r.fora || r.sumido || r.z > zb - 0.3 || m.tempo < 3) continue;
      if (this.banhos >= BRUNO.maxBanhos) { r.sumido = true; continue; }
      this.banhos++; r.fora = true; r.estado = 'banho'; r.vz = r.vx = 0;
      const ocupado = (lado) => m.colisoes.some((c) => c.z0 < r.z + 0.6 && c.z1 > r.z - 0.6 && (lado > 0 ? c.x0 > 1.2 && c.x0 < 2.3 : c.x1 < -1.2 && c.x1 > -2.3));
      r.lado = ocupado(-1) ? 1 : -1; r.x = r.lado * 2.05;
      m.eventos.push({ tipo: 'banho', id: r.id, nome: r.cfg.nome, x: r.x, z: r.z });
    }
  }
}
