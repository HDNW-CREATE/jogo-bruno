// Lâmpadas de verdade: um conjunto FIXO de PointLight que acompanha o jogador.
// Quantidade fixa = os materiais nunca recompilam no meio da corrida.
import * as THREE from 'three';
import { LUZ, EFEITOS } from './config.js';
import { criarRuido, criarSorteio, limitar, suave, misturar, amaciar } from './util.js';
import { CAMADA_FORA_DO_ESPELHO } from './pista.js';

export class Luzes {
  constructor(cena, camera, pista, qualidade) {
    this.cena = cena; this.pista = pista;
    this.hemi = new THREE.HemisphereLight(LUZ.hemisferio.ceu, LUZ.hemisferio.chao, LUZ.hemisferio.forca);
    this.hemi.layers.enableAll();
    cena.add(this.hemi);
    this.neblina = cena.fog = new THREE.FogExp2(LUZ.neblina.cor, LUZ.neblina.clara);
    cena.background = new THREE.Color(LUZ.fundo);

    this.pontos = [];
    for (let i = 0; i < LUZ.conjunto; i++) {
      const l = new THREE.PointLight(0xffffff, 0, LUZ.alcance, LUZ.queda);
      l.layers.enableAll();
      cena.add(l); this.pontos.push(l);
    }
    this.qualidade(qualidade);
    // luz fraca só para as mãos não sumirem no escuro
    this.maos = new THREE.PointLight(LUZ.maos.cor, 0, LUZ.maos.alcance, 2);
    this.maos.position.set(...LUZ.maos.pos); this.maos.layers.enableAll();
    camera.add(this.maos);

    const sorteio = criarSorteio(77);
    this.lampadas = pista.lampadas.map((l, i) => ({
      ...l, cor: new THREE.Color().setStyle(l.cor, THREE.LinearSRGBColorSpace), acesaBase: l.acesa, brilho: 1, falha: 0, proxima: 1 + sorteio() * 3,
      ruido: criarRuido(sorteio), banheiro: l.pos.z > 129, indice: i, estalo: false,
    }));
    this.sorteio = sorteio;
    this.mult = 1; this.multAlvo = 1;       // apagão da cena de captura
    this.falhaAtras = 0;                    // Bruno perto: as lâmpadas atrás de mim falham
    this.multBanheiro = LUZ.banheiro;
    this.ambar = null;                      // { pos, forca }
    this.extra = null;                      // lâmpadas próprias da cela
    this.eventos = [];
    this.tempo = 0;
    this._ordem = [];
  }

  /** Troca de qualidade: quantas luzes fazem sombra e o tamanho do mapa. */
  qualidade(q) {
    this.nSombras = EFEITOS.sombras ? q.sombras : 0;
    this.pontos.forEach((l, i) => {
      l.castShadow = i < this.nSombras; l.shadow.map?.dispose(); l.shadow.map = null;
      if (l.castShadow) { l.shadow.mapSize.set(q.mapaSombra, q.mapaSombra); l.shadow.camera.near = 0.2; l.shadow.camera.far = LUZ.alcance; l.shadow.bias = -0.004; l.shadow.normalBias = 0.03; l.shadow.radius = 3; }
    });
  }

  /** Escuridão: metade das lâmpadas apagadas. */
  modo(escuro) {
    let k = 0;
    for (const l of this.lampadas) {
      l.acesa = l.acesaBase;
      if (escuro && l.acesaBase && !l.banheiro && l.indice > 0) { l.acesa = k++ % 2 === 0; }
    }
  }

  piscar(l, dt) {
    if (!l.acesa) { l.brilho = 0; return; }
    let falhando = l.piscar;
    if (this.falhaAtras > 0.05 && l.pos.z < this.zRef + 1 && l.pos.z > this.zRef - 26) falhando = true;
    if (!falhando) { l.brilho = amaciar(l.brilho, 1, 14, dt); return; }
    l.proxima -= dt * (1 + this.falhaAtras * 2.5);
    if (l.proxima <= 0) {
      l.falha = 0.12 + this.sorteio() * 0.55; l.proxima = 0.5 + this.sorteio() * 3.4;
      this.eventos.push({ tipo: 'estalo', pos: l.pos });
    }
    l.falha -= dt;
    if (l.falha > 0) {
      const n = l.ruido(this.tempo * 21) * 0.6 + l.ruido(this.tempo * 47 + 9) * 0.4;
      l.brilho = n > 0.05 ? 0.95 : n > -0.25 ? 0.35 : 0.04;
    } else l.brilho = 0.93 + 0.07 * l.ruido(this.tempo * 9);
  }

  atualizar(dt, zCam, zRef = zCam) {
    this.tempo += dt; this.zRef = zRef;
    this.mult = amaciar(this.mult, this.multAlvo, 9, dt);
    const lista = this.extra || this.lampadas;
    for (const l of lista) {
      this.piscar(l, dt);
      if (l.tubo) {
        const v = l.brilho * (l.banheiro || this.extra ? 1 : this.mult);
        l.tubo.material.emissiveIntensity = l.tubo.material.userData.base * (0.02 + 0.98 * v);
      }
    }
    this.distribuir(lista, zCam);
    const escuro = suave(LUZ.escuroDe - 8, LUZ.escuroDe + 8, zCam) * (1 - suave(LUZ.escuroAte - 6, LUZ.escuroAte + 4, zCam));
    this.escuro = this.extra ? 0 : escuro;
    this.neblina.density = this.extra ? 0.012 : misturar(LUZ.neblina.clara, LUZ.neblina.escura, escuro);
    this.hemi.intensity = misturar(LUZ.hemisferio.forca, LUZ.hemisferio.forcaEscuro, this.escuro) * misturar(0.12, 1, this.extra ? 1 : this.mult);
  }

  /** Dá as luzes às lâmpadas mais próximas. As duas primeiras (com sombra) ficam com as duas mais perto. */
  distribuir(lista, zCam) {
    const ord = this._ordem; ord.length = 0;
    for (const l of lista) { l._d = Math.abs(l.pos.z - zCam) + (l.pos.z < zCam - 6 ? 14 : 0); if (l.acesa) ord.push(l); }
    ord.sort((a, b) => a._d - b._d);
    let livres = LUZ.conjunto;
    if (this.ambar) livres--;
    const usar = ord.slice(0, livres);
    // vaga fixa por paridade: a sombra não troca de dono sem precisar
    if (this.nSombras === 2 && usar.length > 1 && usar[0].indice % 2 === 1) [usar[0], usar[1]] = [usar[1], usar[0]];
    const corte = ord[livres]?._d ?? 90;
    for (let i = 0; i < LUZ.conjunto; i++) {
      const p = this.pontos[i], l = usar[i];
      if (!l) { p.intensity = 0; if (this.ambar && i === LUZ.conjunto - 1) this.porAmbar(p); continue; }
      const m = this.extra ? LUZ.cela : l.banheiro ? this.multBanheiro : LUZ.corredor * this.mult;
      const borda = 1 - suave(corte - 9, corte - 0.5, l._d); // some antes de perder a vaga
      p.position.copy(l.pos); p.position.y -= LUZ.abaixo; p.color.copy(l.cor);
      p.intensity = l.intensidade * m * l.brilho * (usar.length < livres ? 1 : borda);
      if (i < this.nSombras) p.shadow.intensity = this.extra ? 1 : 1 - suave(9, 13, Math.abs(l.pos.z - zCam));
    }
  }

  porAmbar(p) { p.position.copy(this.ambar.pos); p.color.setHex(0xff9a3c); p.intensity = this.ambar.forca; }
}

/** Capturas do próprio cenário para o reflexo de ambiente (sem HDRI). */
export class Ambientes {
  constructor(renderer, cena) {
    this.cena = cena; this.pmrem = new THREE.PMREMGenerator(renderer); this.mapas = {}; this.atual = null; this.forca = LUZ.ambiente;
  }
  capturar(nome, x, y, z) {
    // na segunda volta o próprio mapa ilumina a cena: ganha o rebatimento da luz nas paredes
    this.cena.environment = this.mapas[nome]?.texture ?? null; this.cena.environmentIntensity = this.forca;
    const piso = [];
    this.cena.traverse((o) => { if (o.isMesh && o.layers.mask === 2 && !o.isSkinnedMesh) { piso.push(o); o.layers.set(0); } });
    const e = this.pmrem.fromScene(this.cena, 0, 0.05, 60, { position: new THREE.Vector3(x, y, z), size: 256 });
    piso.forEach((o) => o.layers.set(CAMADA_FORA_DO_ESPELHO));
    this.mapas[nome]?.dispose(); this.mapas[nome] = e;
  }
  usar(nome) {
    if (this.atual === nome) return;
    this.atual = nome; this.cena.environment = this.mapas[nome].texture; this.cena.environmentIntensity = this.forca;
  }
  /** Troca conforme a posição, sempre debaixo de uma viga escura. */
  porPosicao(z) { this.usar(z > 129.4 ? 'banheiro' : z > LUZ.escuroDe && z < LUZ.escuroAte ? 'escuro' : 'claro'); }
  apagar(k) { this.cena.environmentIntensity = this.forca * k; }
}
export { CAMADA_FORA_DO_ESPELHO };
