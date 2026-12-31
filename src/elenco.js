// Os 12 presos em cena: quem corre, quem cai, quem foi pro banho.
import * as THREE from 'three';
import { CORREDORES } from './config.js';
import { Personagem, marcarAlfa } from './corredor.js';
import { amaciar, limitar } from './util.js';

const ORDEM_CLIPE = { pula: 'sabonete_pula', pegar: 'abaixar_e_pegar', escorregar: 'escorregar', banho: 'derrota' };

export class Elenco {
  constructor(modelos, cena) {
    const s = modelos.sabonete.scene, peca = (n) => { const o = s.getObjectByName(n); o.position.set(0, 0, 0); o.castShadow = o.receiveShadow = true; return o; };
    this.moldes = { sabonete: peca('sabonete'), colo: peca('espuma_colo'), cabeca: peca('espuma_cabeca') };
    marcarAlfa(this.moldes.sabonete.material, 0.5);
    this.gente = {}; this.lista = [];
    for (const c of CORREDORES) {
      const p = new Personagem(c.id, modelos[c.id], modelos.animacoes.animations, this.moldes.sabonete);
      p.cfg = c; p.giro = 0; p.pe = 0; this.gente[c.id] = p; this.lista.push(p); cena.add(p.grupo);
    }
    this.teco = this.gente.teco;
    this.espumas = [0, 1, 2, 3].map(() => ({ colo: this.moldes.colo.clone(), cabeca: this.moldes.cabeca.clone(), dono: null }));
    this._v = new THREE.Vector3();
  }

  /** Cobre alguém de espuma: colo na escala do corpo, cabeça presa ao osso. */
  ensaboar(p) {
    const e = this.espumas.find((x) => !x.dono || x.dono === p); if (!e || e.dono === p) return;
    e.dono = p; e.colo.scale.setScalar(p.escala); p.grupo.add(e.colo); e.cabeca.position.set(0, 0.15, 0); p.ossos.cabeca.add(e.cabeca); p.mostrarSabonete(false);
  }
  enxaguar() { for (const e of this.espumas) { e.dono?.mostrarSabonete(true); e.dono = null; e.colo.removeFromParent(); e.cabeca.removeFromParent(); } }

  arrumar() {
    this.enxaguar();
    for (const p of this.lista) { p.sorrir(0); p.giro = 0; p.mostrarSabonete(true); p.grupo.visible = true; p.grupo.rotation.set(0, 0, 0); p.toalha.lado.zerar(); p.toalha.frente.zerar(); p.toalha.vx = p.toalha.vz = 0; }
  }
  esconderTodos() { for (const p of this.lista) p.grupo.visible = false; }

  /** Largada: todos parados, cada um num ponto diferente do clipe. */
  formar(vagas) {
    this.arrumar();
    this.lista.forEach((p, i) => { const v = vagas[p.cfg.vaga]; p.usarLod(0); p.posicionar(v.x, 0, v.z, (i % 3 - 1) * 0.06); p.tocar('parado_com_sabonete', { mistura: 0, inicio: (i * 0.381) % 1, vel: 0.92 + (i % 4) * 0.05, forcar: true }); });
  }

  /** Um rival durante a corrida. Devolve true no quadro em que um pé bate no chão. */
  correr(r, dt, sobra, zCam) {
    const p = this.gente[r.id], z = r.z + r.vz * sobra, x = r.x + r.vx * sobra;
    p.grupo.visible = !r.sumido; if (r.sumido) return false;
    const longe = Math.abs(z - zCam); p.usarLod(longe < 12 ? 0 : 1);
    if (r.estado === 'correr') this.pernas(p, r); else this.cena(p, r);
    const alvo = r.estado === 'banho' ? -r.lado * Math.PI / 2 : Math.atan2(r.vx, Math.max(1.2, r.vz)) * 0.75;
    p.giro = r.estado === 'banho' ? alvo : amaciar(p.giro, alvo, 9, dt); p.posicionar(x, 0, z, p.giro);
    p.atualizar(dt, { pular: longe > 25, vx: r.vx, vz: r.vz });
    if (r.estado !== 'correr' || r.vz < 1) return false;
    const a = p.atual, fase = Math.floor((a.time / a.getClip().duration) * 2), bateu = fase !== p.pe; p.pe = fase; return bateu;
  }

  pernas(p, r) {
    const g = r.gesto, a = p.atual, fim = a && a.loop === THREE.LoopOnce && a.time >= a.getClip().duration - 0.12;
    if (g && p.gestoVisto !== g) { p.gestoVisto = g; p.tocar(g.nome, { mistura: 0.12, forcar: true }); }
    const noGesto = p.nomeAtual === 'olhar_para_tras' || p.nomeAtual === 'empurrao_leve';
    if (noGesto && !fim) { p.atual.timeScale = limitar(r.vz / (2.44 * p.escala), 0.8, 1.7); return; }
    p.correr(Math.max(0.3, r.vz), noGesto || p.nomeAtual === 'abaixar_e_pegar' || p.nomeAtual === 'escorregar' ? 0.18 : 0.22);
  }

  cena(p, r) {
    const nome = ORDEM_CLIPE[r.estado]; if (p.nomeAtual === nome) return;
    if (r.estado === 'banho') { p.tocar('derrota', { mistura: 0, inicio: Math.random() }); p.usarLod(0); this.ensaboar(p); return; }
    p.tocar(nome, { mistura: 0.12 });
  }

  /** Ponto logo acima da cabeça, para o nome. */
  topo(p, v = new THREE.Vector3()) { v.setFromMatrixPosition(p.ossos.cabeca.matrixWorld); v.y += 0.30; return v; }
}
