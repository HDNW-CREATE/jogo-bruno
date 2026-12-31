// Um personagem na tela: esqueleto, clipes, LOD, sabonete na mão, toalha com mola.
import * as THREE from 'three';
import { Mola, RAD, limitar } from './util.js';
import { EFEITOS } from './config.js';

const UMA_VEZ = new Set(['escorregar', 'sabonete_pula', 'abaixar_e_pegar', 'olhar_para_tras', 'empurrao_leve', 'apitar']);
const VEL_CORRER = { corredor: 2.44, fiscal: 2.57 }, VEL_ANDAR = { corredor: 0.74, fiscal: 0.81 };
const ESFERA = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.75);
const q = new THREE.Quaternion(), eixoX = new THREE.Vector3(1, 0, 0), eixoZ = new THREE.Vector3(0, 0, 1);

/** Marca o material com um valor no alfa, para o desfoque saber quem é personagem. */
export function marcarAlfa(material, valor, extra) {
  const antes = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    antes?.call(material, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n gl_FragColor.a = ${valor.toFixed(2)};`);
    extra?.(s);
  };
  material.customProgramCacheKey = () => 'alfa' + valor + (extra ? 'x' : '');
}

export class Personagem {
  constructor(id, gltf, clipes, sabao, tipo = 'corredor') {
    this.id = id; this.tipo = tipo; this.cena = gltf.scene; this.grupo = new THREE.Group(); this.grupo.name = id; this.grupo.add(this.cena);
    this.ossos = {};
    this.cena.traverse((o) => {
      if (o.isBone) this.ossos[o.name] = o;
      if (!o.isMesh) return;
      // Folga à mão no lugar da caixa da pose parada: nunca some de lado, e cada
      // luz com sombra só redesenha quem está de fato na frente dela.
      if (o.isSkinnedMesh) o.boundingSphere = ESFERA; else o.frustumCulled = false;
      o.castShadow = true; o.receiveShadow = true;
      if (!o.material.transparent && !o.material.userData.marcado) { o.material.userData.marcado = true; marcarAlfa(o.material, 0.5); }
    });
    this.lod0 = this.cena.getObjectByName(id + '_LOD0'); this.lod1 = this.cena.getObjectByName(id + '_LOD1');
    this.escala = tipo === 'fiscal' ? 1 : this.ossos.raiz.scale.x;
    this.mixer = new THREE.AnimationMixer(this.cena);
    this.acoes = {};
    for (const c of clipes) {
      const a = this.acoes[c.name] = this.mixer.clipAction(c);
      if (UMA_VEZ.has(c.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    }
    this.atual = null; this.nomeAtual = '';
    if (sabao && this.ossos.sabonete) { this.sabonete = sabao.clone(); this.sabonete.traverse((o) => { o.castShadow = true; }); this.ossos.sabonete.add(this.sabonete); }
    this.toalha = tipo === 'corredor' ? { lado: new Mola(120, 14, 12 * RAD), frente: new Mola(120, 14, 12 * RAD), vx: 0, vz: 0 } : null;
    this.pes = [this.ossos.pe_E, this.ossos.pe_D];
    this.acumulado = 0; this.quadro = 0;
    this.usarLod(0);
  }

  usarLod(n) {
    if (this._lod === n) return;
    this._lod = n; this.lod0.visible = n === 0; this.lod1.visible = n === 1;
  }

  /** Troca de clipe com mistura. inicio: de 0 a 1 dentro do clipe. */
  tocar(nome, { mistura = 0.2, inicio = 0, vel = 1, forcar = false } = {}) {
    if (this.nomeAtual === nome && !forcar) return;
    const a = this.acoes[nome];
    if (!a) throw new Error(`clipe ${nome} não existe em ${this.id}`);
    const antes = this.atual;
    a.reset(); a.enabled = true; a.time = inicio * a.getClip().duration; a.timeScale = vel; a.setEffectiveWeight(1); a.play();
    if (antes && antes !== a && mistura > 0) antes.crossFadeTo(a, mistura, false);
    else if (antes && antes !== a) antes.stop();
    if (!antes || mistura <= 0) for (const k in this.acoes) if (this.acoes[k] !== a) this.acoes[k].stop();
    this.atual = a; this.nomeAtual = nome;
  }

  /** Corre (ou anda) com os pés presos ao chão: o ritmo do clipe segue a velocidade real. */
  correr(vel, mistura = 0.2) {
    const andando = vel < 1.25, nome = this.tipo === 'fiscal' ? (andando ? 'andar_pesado' : 'correr_atras') : andando ? 'andar_rapido' : 'correr';
    if (this.nomeAtual !== nome) this.tocar(nome, { mistura, inicio: Math.random() });
    const chao = (andando ? VEL_ANDAR : VEL_CORRER)[this.tipo];
    this.atual.timeScale = vel / (chao * this.escala);
  }

  posicionar(x, y, z, giro = 0) { this.grupo.position.set(x, y, z); this.grupo.rotation.y = giro; }

  /** pular: anima em quadros alternados quando está longe. */
  atualizar(dt, { pular = false, vx = 0, vz = 0 } = {}) {
    this.acumulado += dt; this.quadro++;
    if (pular && this.quadro % 2) return;
    const h = this.acumulado; this.acumulado = 0;
    this.mixer.update(h);
    if (this.toalha && h > 0) this.balancar(h, vx, vz);
  }

  balancar(dt, vx, vz) {
    const t = this.toalha, ax = limitar((vx - t.vx) / dt, -14, 14), az = limitar((vz - t.vz) / dt, -14, 14);
    t.vx = vx; t.vz = vz;
    if (!EFEITOS.molas) return;
    t.lado.empurrar(-ax * 0.13 * dt * 8); t.frente.empurrar(-az * 0.1 * dt * 8);
    const l = t.lado.passo(dt), f = t.frente.passo(dt), o = this.ossos;
    // os ossos da toalha apontam para baixo: gira em torno dos eixos do próprio osso
    for (const n of ['toalha_frente', 'toalha_tras']) o[n].quaternion.multiply(q.setFromAxisAngle(eixoX, f)).multiply(q.setFromAxisAngle(eixoZ, l * 0.7));
    for (const n of ['toalha_lado_E', 'toalha_lado_D']) o[n].quaternion.multiply(q.setFromAxisAngle(eixoZ, l)).multiply(q.setFromAxisAngle(eixoX, f * 0.5));
  }

  sorrir(v) { this.cena.traverse((o) => { const i = o.morphTargetDictionary?.sorriso; if (i !== undefined) o.morphTargetInfluences[i] = v; }); }
  mostrarSabonete(v) { if (this.sabonete) this.sabonete.visible = v; }
}

/** Sombra macia extra debaixo de cada pé: clareia quando o pé sobe. */
export class SombraDosPes {
  constructor(cena, camada, maximo = 30) {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    this.forca = new THREE.InstancedBufferAttribute(new Float32Array(maximo), 1);
    g.setAttribute('forca', this.forca);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'attribute float forca; varying vec2 v; varying float f; void main(){ v = uv - .5; f = forca; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 v; varying float f; void main(){ float r = length(v) * 2.; gl_FragColor = vec4(0., 0., 0., f * pow(max(0., 1. - r), 1.6)); }',
    });
    this.malha = new THREE.InstancedMesh(g, m, maximo); this.malha.frustumCulled = false; this.malha.renderOrder = 3; this.malha.layers.set(camada);
    this.malha.count = 0; this.maximo = maximo; cena.add(this.malha);
    this._m = new THREE.Matrix4(); this._p = new THREE.Vector3();
  }
  atualizar(personagens, zCam) {
    let n = 0;
    if (EFEITOS.sombraPe) {
      for (const p of personagens) {
        if (!p.grupo.visible || Math.abs(p.grupo.position.z - zCam) > 26) continue;
        for (const pe of p.pes) {
          if (n >= this.maximo) break;
          const v = this._p.setFromMatrixPosition(pe.matrixWorld), alto = limitar((v.y - 0.07) / 0.35, 0, 1), t = 0.34 + alto * 0.3;
          this._m.makeScale(t, 1, t * 1.35).setPosition(v.x, 0.004, v.z + 0.05);
          this.malha.setMatrixAt(n, this._m); this.forca.array[n] = 0.88 * (1 - alto) ** 1.7; n++;
        }
        // e uma mancha larga e fraca debaixo do corpo
        if (n < this.maximo) { const g = p.grupo.position; this._m.makeScale(1.15, 1, 1.35).setPosition(g.x, 0.0035, g.z); this.malha.setMatrixAt(n, this._m); this.forca.array[n] = 0.62; n++; }
      }
    }
    this.malha.count = n; this.malha.instanceMatrix.needsUpdate = true; this.forca.needsUpdate = true;
  }
}
