// O perseguidor: parado no escuro enquanto encaro, correndo quando viro as costas.
import * as THREE from 'three';
import { OLHADA, EFEITOS, BRUNO } from './config.js';
import { Personagem } from './corredor.js';
import { RAD, suave, amaciar, limitar, entraSai } from './util.js';

const q = new THREE.Quaternion(), eixo = new THREE.Vector3(0, 0, 1);

export class Perseguidor {
  constructor(gltf, cena, camada) {
    this.p = new Personagem('fiscal', gltf, gltf.animations, null, 'fiscal');
    this.pos = { x: 0, z: 0 }; this.passo = 0; this.cabeca = 0; this.fase = 0; this.lado = 0;
    this.criarSombra(cena, camada);
    cena.add(this.p.grupo); this.esconder();
  }
  esconder() { this.p.grupo.visible = false; this.sombra.visible = false; }
  arrumar(x, z) { this.pos.x = x * 0.4; this.pos.z = z; this.cabeca = 0; this.passo = 0; this.p.grupo.visible = true; this.p.tocar('correr_atras', { mistura: 0, inicio: 0 }); }

  /** Sombra esticada dele no chão, passando por mim quando está a menos de 4 m. */
  criarSombra(cena, camada) {
    this.uS = { uForca: { value: 0 }, uFase: { value: 0 } };
    const g = new THREE.PlaneGeometry(3.6, 6.4, 1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, 3.2);
    this.sombra = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      // Multiplica o chão: escurece dentro da silhueta e clareia em volta, como a lâmpada atrás dele.
      // O alfa do quadro fica intocado, porque ele guarda a máscara de cenário/personagem.
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'varying vec2 v; void main(){ v = vec2(position.x, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // pernas, tronco, ombros, cabeça com boné e o escovão, com a borda mais mole quanto mais longe
      fragmentShader: `varying vec2 v; uniform float uForca, uFase;
        float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
        void main(){ vec2 p = v; float k = 1. + p.y * .12; p.x = (p.x + sin(uFase) * .05 * p.y) / k; float s = sin(uFase) * .5;
          float d = min(cap(p, vec2(.14, 0.), vec2(.15, 2.3 + s * .3), .11), cap(p, vec2(-.14, 0.), vec2(-.15, 2.3 - s * .3), .11));
          d = min(d, cap(p, vec2(0., 2.5), vec2(0., 4.1), .30)); d = min(d, cap(p, vec2(-.32, 4.2), vec2(.32, 4.2), .13)); d = min(d, cap(p, vec2(0., 4.75), vec2(0., 5.15), .15));
          d = min(d, cap(p, vec2(.42, 4.1), vec2(.62, 2.9 + s), .08)); d = min(d, cap(p, vec2(.58, 2.4 + s), vec2(.86, 5.5 + s), .035));
          float mole = .05 + p.y * .035; float a = smoothstep(mole, -mole, d) * smoothstep(6.3, 4.4, v.y) * smoothstep(0., .4, v.y);
          float luz = smoothstep(1.75, .7, abs(v.x)) * smoothstep(6.3, 3.6, v.y) * smoothstep(0., 1.2, v.y) * (1. - a);
          gl_FragColor = vec4(vec3(1., .93, .78) * luz * uForca * 1.7, a * uForca); }` }));
    this.sombra.layers.set(camada); this.sombra.renderOrder = 4; this.sombra.visible = false; cena.add(this.sombra);
  }

  /** Durante a corrida. virada: 0 a 1; devolve true quando a bota bate no chão. */
  correndo(dt, c, virada) {
    const b = c.bruno, o = c.olhada, encarado = !!o.fase;
    this.pos.x = amaciar(this.pos.x, limitar(c.eu.x * 0.55, -0.9, 0.9), encarado ? 0 : 1.6, dt); this.pos.z = c.eu.z - b.dist;
    this.p.posicionar(this.pos.x, 0, this.pos.z, 0);
    this.p.grupo.visible = virada > 0.02; // de costas ninguém o vê: não gasta desenho
    let bateu = false;
    if (encarado) {
      if (this.p.nomeAtual !== 'parado_no_escuro') this.p.tocar('parado_no_escuro', { mistura: 0 });
      this.cabeca = o.fase === 'olhando' ? OLHADA.cabecaGraus * RAD * entraSai(limitar(o.t / OLHADA.cabecaTempo, 0, 1)) : amaciar(this.cabeca, 0, o.fase === 'volta' ? 5 : 20, dt);
    } else {
      this.cabeca = 0; const cad = 3.1 + 1.1 * (1 - limitar(b.dist / BRUNO.distMax, 0, 1)); const antes = Math.floor(this.passo);
      this.passo += dt * cad; bateu = Math.floor(this.passo) !== antes;
    }
    this.p.atualizar(dt); this.inclinarCabeca();
    const f = EFEITOS.sombraPe && !encarado ? suave(BRUNO.pertinho + 0.4, 1.6, b.dist) : 0;
    this.uS.uForca.value = amaciar(this.uS.uForca.value, f * 0.8, encarado ? 20 : 4, dt); this.sombra.visible = this.uS.uForca.value > 0.01;
    this.uS.uFase.value = this.passo * Math.PI; 
    // Passa pelo lado mais livre: bem no meio ela sumiria atrás das minhas mãos.
    this.lado = amaciar(this.lado, c.eu.x > 0 ? -1 : 1, 1.5, dt);
    this.sombra.scale.set(1.25, 1, 1.75); this.sombra.rotation.y = this.lado * 0.1;
    this.sombra.position.set(this.pos.x * 0.5 + c.eu.x * 0.5 + this.lado * 0.45, 0.006, c.eu.z - b.dist);
    return bateu;
  }
  /** Soma a inclinação no osso da cabeça depois que o clipe já posou. */
  inclinarCabeca() { if (this.cabeca) this.p.ossos.cabeca.quaternion.multiply(q.setFromAxisAngle(eixo, this.cabeca)); }

  /** Vindo para cima de mim na cena da captura. */
  avancar(dt, x, z, vel) {
    this.sombra.visible = false; this.p.grupo.visible = true; this.p.correr(vel, 0); this.p.posicionar(x, 0, z, 0); this.pos.x = x; this.pos.z = z; this.p.atualizar(dt);
  }
}
