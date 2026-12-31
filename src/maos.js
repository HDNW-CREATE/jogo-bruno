// Mãos em primeira pessoa e o sabonete apoiado na palma.
// A altura do sabonete é medida na própria malha das mãos a cada quadro:
// ele encosta sempre, e nenhum dedo o atravessa.
import * as THREE from 'three';
import { MAOS, SABONETE as S, EFEITOS } from './config.js';
import { Mola, limitar, suave, amaciar, misturar } from './util.js';
import { marcarAlfa } from './corredor.js';

const CENTRO = { y: -0.190, z: 0.464 };           // repouso do sabonete no espaço das mãos
const MEIO = { x: 0.050, y: 0.0118, z: 0.031 };   // metade do tamanho do sabonete
// altura da palma medida na malha (reserva para quando não há vértice embaixo)
const alturaX = [[0, -0.22], [0.06, -0.20], [0.10, -0.17], [0.14, -0.13]];
const alturaZ = [[0.40, 0], [0.464, 0], [0.50, 0.03], [0.54, 0.07], [0.60, 0.12]];
const tabela = (t, v) => { for (let i = 1; i < t.length; i++) if (v <= t[i][0]) { const [a, b] = [t[i - 1], t[i]]; return misturar(a[1], b[1], limitar((v - a[0]) / (b[0] - a[0]), 0, 1)); } return t[t.length - 1][1]; };

/** Mãos sempre na frente do cenário: ocupam uma fatia só delas da profundidade. */
function naFrente(material) {
  marcarAlfa(material, 0, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = gl_Position.z * .05 - gl_Position.w * .95;');
  });
}

export class Maos {
  constructor(gltf, moldeSabao, camera) {
    this.cena = gltf.scene; this.camera = camera;
    this.grupo = new THREE.Group(); this.grupo.rotation.y = Math.PI; this.grupo.add(this.cena); camera.add(this.grupo);
    this.cena.traverse((o) => { if (o.isSkinnedMesh) this.malha = o; if (o.isMesh) { o.frustumCulled = false; o.receiveShadow = true; o.layers.set(1); } });
    naFrente(this.malha.material);
    this.osso = this.cena.getObjectByName('sabonete');
    // a física manda no sabonete: tira as faixas dele dos clipes
    this.mixer = new THREE.AnimationMixer(this.cena); this.acoes = {};
    for (const c of gltf.animations) {
      const k = c.clone(); k.tracks = k.tracks.filter((t) => !t.name.startsWith('sabonete.'));
      this.acoes[k.name] = this.mixer.clipAction(k);
    }
    for (const n of ['inclinar_esquerda', 'inclinar_direita', 'quase_cair', 'agarrar']) { const a = this.acoes[n]; a.play(); a.paused = true; a.setEffectiveWeight(0); }
    this.acoes.equilibrar.play();
    this.sabao = moldeSabao.clone(); this.sabao.material = moldeSabao.material.clone(); this.sabao.layers.set(1); this.sabao.frustumCulled = false; this.sabao.receiveShadow = true;
    naFrente(this.sabao.material);
    this.pivo = new THREE.Group(); this.pivo.add(this.sabao); this.osso.add(this.pivo);
    this.molaX = new Mola(210, 19, 0.05); this.molaY = new Mola(210, 19, 0.06); this.molaR = new Mola(170, 15, 0.2);
    this.altura = 1; this.alturaAlvo = 1; this.y = CENTRO.y; this.incX = 0; this.incZ = 0; this.quase = 0; this.gesto = null;
    this.prepararApoio();
    this.verticais(false);
  }

  verticais(emPe) { this.base = emPe ? MAOS.posEmPe : MAOS.posDeitado; }

  /** Separa os vértices da palma e dos dedos que podem tocar o sabonete. */
  prepararApoio() {
    const g = this.malha.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, lista = [];
    for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0.37 && Math.abs(p.getX(i)) < 0.2) lista.push(i);
    const n = lista.length; this.apoio = { n, pos: new Float32Array(n * 3), idx: new Uint8Array(n * 4), peso: new Float32Array(n * 4), sai: new Float32Array(n * 3) };
    lista.forEach((i, k) => {
      this.apoio.pos.set([p.getX(i), p.getY(i), p.getZ(i)], k * 3);
      this.apoio.idx.set([si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], k * 4);
      this.apoio.peso.set([sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)], k * 4);
    });
    this.matrizes = this.malha.skeleton.bones.map(() => new THREE.Matrix4()); this._inv = new THREE.Matrix4();
  }

  /** Posição de cada vértice da palma no espaço das mãos, com a pose deste quadro. */
  calcularPalma() {
    const a = this.apoio, sk = this.malha.skeleton;
    this.cena.updateMatrixWorld(true); this._inv.copy(this.cena.matrixWorld).invert();
    sk.bones.forEach((b, i) => this.matrizes[i].multiplyMatrices(this._inv, b.matrixWorld).multiply(sk.boneInverses[i]));
    for (let k = 0; k < a.n; k++) {
      const x = a.pos[k * 3], y = a.pos[k * 3 + 1], z = a.pos[k * 3 + 2]; let X = 0, Y = 0, Z = 0;
      for (let j = 0; j < 4; j++) {
        const w = a.peso[k * 4 + j]; if (!w) continue;
        const e = this.matrizes[a.idx[k * 4 + j]].elements;
        X += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); Y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); Z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
      }
      a.sai[k * 3] = X; a.sai[k * 3 + 1] = Y; a.sai[k * 3 + 2] = Z;
    }
  }

  /** Apoia o sabonete: inclina com a tigela da palma e sobe até nenhum vértice ficar dentro dele. */
  apoiar(x, z, giro, dt, firme) {
    const a = this.apoio, zc = CENTRO.z + z;
    // inclinação: média da altura da palma de cada lado
    let e = 0, ne = 0, d = 0, nd = 0, f = 0, nf = 0, t = 0, nt = 0;
    for (let k = 0; k < a.n; k++) {
      const dx = a.sai[k * 3] - x, dz = a.sai[k * 3 + 2] - zc, y = a.sai[k * 3 + 1];
      if (Math.abs(dx) > 0.06 || Math.abs(dz) > 0.045 || y > this.y + 0.03) continue;
      if (dx > 0.012) { e += y; ne++; } else if (dx < -0.012) { d += y; nd++; }
      if (dz > 0.008) { f += y; nf++; } else if (dz < -0.008) { t += y; nt++; }
    }
    const g = (v, px) => tabela(alturaX, Math.abs(px)) + tabela(alturaZ, v);
    const incX = ne > 4 && nd > 4 ? Math.atan2(e / ne - d / nd, 0.062) : Math.atan2(g(zc, x + 0.03) - g(zc, x - 0.03), 0.06);
    const incZ = nf > 4 && nt > 4 ? Math.atan2(f / nf - t / nt, 0.044) : 0;
    const taxa = firme ? 1 : 1 - Math.exp(-16 * dt);
    this.incX += (limitar(incX * 0.75, -0.6, 0.6) - this.incX) * taxa; this.incZ += (limitar(incZ * 0.55, -0.4, 0.4) - this.incZ) * taxa;
    // altura: o vértice mais alto debaixo da pegada decide
    const cg = Math.cos(giro), sg = Math.sin(giro), tx = Math.tan(this.incX), tz = Math.tan(this.incZ);
    let alto = -1;
    for (let k = 0; k < a.n; k++) {
      const dx = a.sai[k * 3] - x, dz = a.sai[k * 3 + 2] - zc;
      const u = (dx * cg - dz * sg) / MEIO.x, v = (dx * sg + dz * cg) / MEIO.z, r = u * u * u * u + v * v * v * v;
      if (r > 1.02) continue;
      const y = a.sai[k * 3 + 1] - dx * tx - dz * tz;
      if (y > this.y + 0.045) continue; // polegar por cima não conta como apoio
      const barriga = MEIO.y * Math.sqrt(Math.sqrt(Math.max(0, 1 - Math.min(1, r)))); // fundo arredondado
      alto = Math.max(alto, y + barriga);
    }
    if (alto < -0.9) alto = g(zc, x) + MEIO.y;
    const alvo = alto + 0.0015;
    // sobe na hora (nunca atravessa) e desce macio (nunca flutua mais que um instante)
    this.y = firme || alvo > this.y ? alvo : Math.max(alvo, this.y - 0.45 * dt, misturar(this.y, alvo, 1 - Math.exp(-30 * dt)));
    this.osso.position.set(-x, zc, this.y);
    this.osso.quaternion.identity();
    // eixos do osso: X = -X das mãos, Y = Z das mãos, Z = Y das mãos
    this._e ??= new THREE.Euler();
    this._m ??= new THREE.Matrix4(); this._q ??= new THREE.Quaternion(); this._base ??= new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
    this._e.set(-this.incZ, giro, this.incX, 'ZXY');
    this.pivo.quaternion.copy(this._base).multiply(this._q.setFromEuler(this._e));
  }

  /** est: { x, z, vx, risco, giro, passada, ax, molhado } */
  atualizar(dt, est, dtReal = dt) {
    const A = this.acoes, risco = Math.abs(est.x) / S.BORDA, n = suave(0.02, 0.9, risco);
    const lado = est.x > 0 ? 'inclinar_esquerda' : 'inclinar_direita', outro = est.x > 0 ? 'inclinar_direita' : 'inclinar_esquerda';
    A[lado].time = 0.766 * n; A[lado].setEffectiveWeight(n * 0.9); A[outro].setEffectiveWeight(0);
    // dedos tentando fechar quando está por um fio
    this.quase = amaciar(this.quase, this.gesto ? 0 : suave(S.aviso, 1, risco) * 0.35, 12, dt);
    A.quase_cair.time = est.x > 0 ? 0.42 : 0.95; A.quase_cair.setEffectiveWeight(this.quase);
    A.agarrar.setEffectiveWeight(0);
    if (this.gesto) this.fazerGesto(dt);
    const g = this.gesto ? this.gesto.peso : 0;
    A.equilibrar.setEffectiveWeight(Math.max(0.001, (1 - n * 0.9 - this.quase) * (1 - g)));
    if (g) { A[lado].setEffectiveWeight(n * 0.9 * (1 - g)); }
    this.mixer.update(dt);
    this.altura = amaciar(this.altura, this.alturaAlvo, this.alturaAlvo > this.altura ? 9 : 5.5, dtReal);
    if (EFEITOS.molas) { this.molaX.empurrar(-(est.ax || 0) * 0.011 * dt * 20); this.molaR.empurrar((est.ax || 0) * 0.02 * dt * 20); }
    const bx = this.molaX.passo(dt), by = this.molaY.passo(dt), br = this.molaR.passo(dt), p = est.passada || 0;
    this.grupo.position.set(-(this.base[0] + bx) + Math.sin(p) * 0.004, this.base[1] + by + Math.cos(p * 2) * 0.0055 - (1 - this.altura) * 0.42, this.base[2]);
    this.grupo.rotation.set((1 - this.altura) * 0.5, Math.PI, br);
    this.grupo.visible = this.altura > 0.03;
    if (this.sabao.visible && this.grupo.visible) { this.calcularPalma(); this.apoiar(est.x, est.z, est.giro, dt, est.firme); }
  }

  tocarGesto(nome, dur, voltar = true) { this.gesto = { nome, t: 0, dur, peso: 0, voltar }; }
  fazerGesto(dt) {
    const g = this.gesto, a = this.acoes[g.nome], D = a.getClip().duration; g.t += dt;
    g.peso = suave(0, 0.12, g.t) * (g.voltar ? 1 - suave(g.dur - 0.2, g.dur, g.t) : 1);
    a.time = limitar(g.t / g.dur, 0, 0.999) * D * (g.ate ?? 1); a.setEffectiveWeight(g.peso);
    if (g.nome !== 'quase_cair') this.acoes.quase_cair.setEffectiveWeight(0);
    if (g.t >= g.dur && g.voltar) this.gesto = null;
  }

  mostrarSabao(v) { this.sabao.visible = v; }
  posicaoSabao(v) { this.pivo.updateWorldMatrix(true, false); return v.setFromMatrixPosition(this.pivo.matrixWorld); }
  arrumar() { this.gesto = null; this.quase = 0; this.mostrarSabao(true); this.molaX.zerar(); this.molaY.zerar(); this.molaR.zerar(); this.y = CENTRO.y; this.incX = this.incZ = 0; this.acoes.quase_cair.setEffectiveWeight(0); }
}
