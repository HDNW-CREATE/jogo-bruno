// Cela da derrota: usa as mesmas texturas da pista e tem a própria lâmpada.
import * as THREE from 'three';
import { criarRuido, criarSorteio } from './util.js';

export class Cela {
  constructor(gltf, pista, cena) {
    const g = this.grupo = gltf.scene, M = pista.materiais, trocar = { metal: M.metal, parede: M.parede, chao: M.chao, decalques: M.decalques };
    const velhos = new Set(); this.bolhas = [];
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      if (o.name.startsWith('col_')) { o.visible = false; return; }
      if (!o.isMesh) return;
      const novo = trocar[o.material.name]; if (novo && novo !== o.material) { velhos.add(o.material); o.material = novo; }
      o.receiveShadow = true; o.castShadow = o.material === M.metal && !/luminaria/.test(o.name);
      if (/_bolha_/.test(o.name)) this.bolhas.push({ o, y: o.position.y, f: Math.random() * 6 });
    });
    for (const m of velhos) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); } // textura repetida não fica na memória
    this.cam = g.getObjectByName('camera_derrota').getWorldPosition(new THREE.Vector3());
    this.parede = g.getObjectByName('cela_parede_removivel');
    // a parede fica em Z 0: só atrapalha se a câmera estiver do lado de fora
    const caixa = new THREE.Box3().setFromObject(this.parede); this.parede.visible = caixa.max.z < this.cam.z - 0.02;
    const l = g.getObjectByName('luz_01'), tubo = g.getObjectByName('cela_luminaria_tubo'); tubo.material = tubo.material.clone(); tubo.material.userData.base = tubo.material.emissiveIntensity; tubo.castShadow = false;
    this.lampadas = [{ nome: 'cela', pos: l.getWorldPosition(new THREE.Vector3()), ...l.userData, tubo, cor: new THREE.Color().setStyle(l.userData.cor, THREE.LinearSRGBColorSpace), brilho: 1, falha: 0, proxima: 1, ruido: criarRuido(criarSorteio(3)), banheiro: false, indice: 0 }];
    g.visible = false; cena.add(g);
  }
  animar(t) { for (const b of this.bolhas) if (b.y > 0.2) b.o.position.y = b.y + Math.sin(t * 0.8 + b.f) * 0.035; }
}
