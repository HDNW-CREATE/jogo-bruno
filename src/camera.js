// Câmera em primeira pessoa: passada, inclinação, giro da olhada e sustos, tudo por mola.
import * as THREE from 'three';
import { CAMERA as K, OLHADA, EFEITOS, CORRIDA } from './config.js';
import { Mola, RAD, limitar, amaciar, entraSai, suave } from './util.js';

export class CameraJogo {
  constructor(camera) {
    this.c = camera; camera.rotation.order = 'YXZ';
    const { rigidez: k, freio: f } = K.mola;
    this.lado = new Mola(k, f, 0.12); this.cima = new Mola(k, f, 0.12); this.inclina = new Mola(120, 15, 9 * RAD); this.cabeceio = new Mola(k, f, 8 * RAD);
    this.fov = K.fovDeitado; this.arfagem = 0; this.emPe = false; this.guinada = 0; this.velGiro = 0;
  }
  zerar() { for (const m of [this.lado, this.cima, this.inclina, this.cabeceio]) m.zerar(); this.fov = this.fovBase; this.guinada = 0; }
  get fovBase() { return this.emPe ? K.fovEmPe : K.fovDeitado; }

  /** Quanto a cabeça já virou, de 0 (frente) a 1 (180 graus). */
  static virada(olhada) {
    if (!olhada.fase) return 0;
    const p = limitar(olhada.t / OLHADA.girar, 0, 1);
    return olhada.fase === 'ida' ? entraSai(p) : olhada.fase === 'olhando' ? 1 : 1 - entraSai(p);
  }

  esbarrar(lado, forca = 1) { this.inclina.empurrar(lado * 1.5 * forca); this.lado.empurrar(-lado * 0.9 * forca); this.cabeceio.empurrar(-0.5 * forca); }
  tremer(f) { this.cima.empurrar((Math.random() - 0.5) * f); this.lado.empurrar((Math.random() - 0.5) * f); }

  /** Olhos do Teco. +X do mundo é a esquerda da tela. */
  primeiraPessoa(dt, eu, olhada, tempo) {
    const c = this.c, molas = EFEITOS.molas, anda = limitar(eu.vz / CORRIDA.velNormal, 0, 1.1), p = eu.passada, v = CameraJogo.virada(olhada);
    const alvoInc = -limitar(-eu.vx / CORRIDA.latMax, -1, 1) * K.inclina * RAD; // direita da tela = -X
    const inc = this.inclina.passo(dt, molas ? alvoInc : 0) + (molas ? Math.sin(p) * K.giroPassada * RAD * anda : 0);
    const giroAntes = this.guinada; this.guinada = v * Math.PI;
    this.velGiro = dt > 0 ? Math.abs(this.guinada - giroAntes) / dt : 0;
    c.position.set(eu.x + this.lado.passo(dt) + (molas ? Math.sin(p) * 0.012 * anda : 0),
      K.altura + this.cima.passo(dt) + (molas ? -Math.abs(Math.sin(p)) * K.balancoY * 2 * anda + K.balancoY * anda : 0) + Math.sin(tempo * 1.7) * 0.004, eu.z);
    c.rotation.set((K.pescoco * (1 - v) - 1 * v) * RAD + this.cabeceio.passo(dt) + this.arfagem, Math.PI + this.guinada, inc + Math.sin(v * Math.PI) * 6 * RAD);
    this.abrir(dt, this.fovBase + K.fovExtra * suave(3.6, 4.4, eu.vz) - v * 4);
  }

  abrir(dt, alvo) { this.fov = amaciar(this.fov, alvo, 5, dt); this.usarFov(this.fov); }
  usarFov(f) { if (Math.abs(this.c.fov - f) > 0.01) { this.c.fov = f; this.c.updateProjectionMatrix(); } }

  parada(pos, alvo, fov, balanco = 0, tempo = 0) {
    const b = balanco; this.c.position.set(pos[0] + Math.sin(tempo * 0.63) * b, pos[1] + Math.sin(tempo * 0.91) * b * 0.7, pos[2]);
    this.c.up.set(0, 1, 0); this.c.lookAt(alvo[0] + Math.sin(tempo * 0.47) * b, alvo[1] + Math.cos(tempo * 0.71) * b, alvo[2]);
    this.fov = fov; this.usarFov(fov);
  }
}
export const vetor = (a) => new THREE.Vector3(a[0], a[1], a[2]);
