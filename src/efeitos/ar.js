// Tudo que flutua no ar: cones de luz, poeira, vapor, raios, água do chuveiro, partículas.
// Nada aqui é modelo: são camadas de luz desenhadas depois do cenário, com a
// profundidade testada à mão para esmaecer ao encostar em paredes e corpos.
import * as THREE from 'three';
import { EFEITOS } from '../config.js';
import { criarSorteio } from '../util.js';

const TESTE = /* glsl */`
uniform sampler2D tProf; uniform vec2 uTam; uniform float uPerto, uLonge, uDens; varying float vZ;
float macio(float faixa){ float d = texture2D(tProf, gl_FragCoord.xy / uTam).r; float n = d * 2. - 1.;
  float z = 2. * uPerto * uLonge / (uLonge + uPerto - n * (uLonge - uPerto)); return clamp((z - vZ) / faixa, 0., 1.); }
float ar(){ return exp(-uDens * uDens * vZ * vZ); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float ru(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
`;

export class Ar {
  constructor(pista) {
    this.pista = pista; this.cena = new THREE.Scene();
    this.u = { tProf: { value: null }, uTam: { value: new THREE.Vector2(1, 1) }, uPerto: { value: 0.05 }, uLonge: { value: 160 }, uDens: { value: 0.02 }, uT: { value: 0 },
      uEscala: { value: 500 }, uLuzP: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uCam: { value: new THREE.Vector3() } };
    this.cena.userData.profundidade = (tex, w, h, cam) => {
      const u = this.u; u.tProf.value = tex; u.uTam.value.set(w, h); u.uPerto.value = cam.near; u.uLonge.value = cam.far;
      u.uEscala.value = h * 0.5 * cam.projectionMatrix.elements[5]; u.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    };
    const s = criarSorteio(5);
    this.criarCones(); this.criarPoeira(s); this.criarVapor(s); this.criarRaios(); this.criarAgua(s); this.criarHalo(); this.criarFresta();
  }

  material(op, vert, frag, extra = {}) {
    return new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...this.u, ...extra }, vertexShader: vert, fragmentShader: TESTE + frag, ...op });
  }

  criarCones() {
    const l = this.pista.lampadas.filter((x) => x.pos.z < 129.5 || x.pos.z > 131);
    const g = new THREE.CylinderGeometry(1, 1, 1, 28, 6, true); g.translate(0, -0.5, 0);
    const n = l.length; this.conesForca = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('forca', this.conesForca);
    const tam = new Float32Array(n * 3); l.forEach((x, i) => tam.set([0.16, x.pos.y, x.comprimento * 0.5], i * 3)); g.setAttribute('tam', new THREE.InstancedBufferAttribute(tam, 3));
    this.cones = new THREE.InstancedMesh(g, this.material({ side: THREE.DoubleSide }, /* glsl */`
      attribute float forca; attribute vec3 tam; varying float vZ, vF, vA; varying vec3 vN, vV, vP;
      void main(){ float d = -position.y; vA = d; vF = forca;
        float ax = tam.x + d * 1.25, az = tam.z + d * 1.15; vec3 p = vec3(position.x * ax, -d * tam.y, position.z * az);
        vec4 w = instanceMatrix * vec4(p, 1.); vP = w.xyz; vec4 m = viewMatrix * w; vZ = -m.z; vV = normalize(-m.xyz);
        vN = normalize(mat3(viewMatrix) * vec3(position.x / ax, .32 / tam.y, position.z / az)); gl_Position = projectionMatrix * m; }`, /* glsl */`
      varying float vF, vA; varying vec3 vN, vV, vP; uniform float uT;
      void main(){ float borda = pow(abs(dot(normalize(vN), normalize(vV))), 1.7);
        float cai = pow(1. - vA, 1.55) * smoothstep(0., .05, vA);
        float n = .72 + .28 * ru(vP.xy * 2.1 + vP.z * .7 + uT * .12);
        float a = borda * cai * n * vF * macio(.55) * smoothstep(.1, 1.6, vZ) * ar();
        gl_FragColor = vec4(vec3(.80, 1., .90) * a * .125, 1.); }`), n);
    const m = new THREE.Matrix4(); l.forEach((x, i) => this.cones.setMatrixAt(i, m.makeTranslation(x.pos.x, x.pos.y, x.pos.z)));
    this.cones.frustumCulled = false; this.conesLuz = l; this.cena.add(this.cones);
  }

  criarPoeira(s) {
    const n = 420, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), k = new Float32Array(n);
    for (let i = 0; i < n; i++) { p.set([s.entre(-2.4, 2.4), s.entre(0.1, 3), s() * 16], i * 3); k[i] = s(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('sorte', new THREE.BufferAttribute(k, 1));
    this.poeira = new THREE.Points(g, this.material({}, /* glsl */`
      attribute float sorte; uniform float uT, uEscala; uniform vec4 uLuzP[6]; uniform vec3 uCam; varying float vZ, vB;
      void main(){ vec3 p = position; p.x += sin(uT * .21 + sorte * 40.) * .3; p.y += sin(uT * .17 + sorte * 70.) * .25; p.z += uT * (.03 + sorte * .05);
        p.z = uCam.z - 8. + mod(p.z - uCam.z + 8., 16.);
        float b = 0.; for (int i = 0; i < 6; i++) { vec3 d = p - uLuzP[i].xyz; float cone = smoothstep(1.5, .1, length(d.xz * vec2(1., .7)) / (.5 + max(-d.y, 0.) * .5)); b += uLuzP[i].w * cone / (1. + dot(d, d)); }
        vec4 m = viewMatrix * vec4(p, 1.); vZ = -m.z; vB = min(b * .16, 1.6) * (.4 + .6 * sin(uT * (1. + sorte) + sorte * 90.)); gl_Position = projectionMatrix * m; gl_PointSize = clamp((.004 + .006 * sorte) * uEscala / max(vZ, .2), 1., 9.); }`, /* glsl */`
      varying float vB; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.85, 1., .92) * max(vB, 0.) * smoothstep(1., .1, r) * macio(.05) * smoothstep(.25, .8, vZ) * ar(), 1.); }`));
    this.poeira.frustumCulled = false; this.cena.add(this.poeira);
  }

  criarVapor(s) {
    const fontes = this.pista.vapores, porFonte = { portal: 34, chuveiro: 5, chuveiro_grande: 9 }, lista = [];
    for (const f of fontes) for (let i = 0; i < porFonte[f.origem]; i++) lista.push({ f, s: s() });
    const n = lista.length, g = new THREE.PlaneGeometry(1, 1);
    const pos = new Float32Array(n * 3), dado = new Float32Array(n * 4);
    lista.forEach(({ f, s: sorte }, i) => {
      const portal = f.origem === 'portal';
      pos.set(portal ? [f.pos.x + s.entre(-0.95, 0.95), s.entre(0.05, 2.5), f.pos.z + s.entre(-0.5, 0.7)] : [f.pos.x + s.entre(-0.3, 0.3), f.pos.y - s.entre(0.2, 1.6), f.pos.z + s.entre(-0.3, 0.3)], i * 3);
      dado.set([sorte, portal ? s.entre(1.3, 2.4) : s.entre(0.8, 1.5), portal ? 1 : 0.55, portal ? 1 : 0], i * 4);
    });
    g.setAttribute('centro', new THREE.InstancedBufferAttribute(pos, 3)); g.setAttribute('dado', new THREE.InstancedBufferAttribute(dado, 4));
    this.uVapor = { uForcaV: { value: 1 }, uClaro: { value: 1 } };
    const m = this.material({ blending: THREE.NormalBlending }, /* glsl */`
      attribute vec3 centro; attribute vec4 dado; uniform float uT, uClaro; varying float vZ, vA, vS; varying vec2 v; varying vec3 vC;
      void main(){ float vida = fract(uT * (dado.w > .5 ? .085 : .11) + dado.x), s = dado.y * (.55 + vida * .9); vS = dado.x;
        vec3 c = centro; if (dado.w > .5) { c.z -= vida * 2.9; c.y += vida * .55; c.x += sin(dado.x * 40. + vida * 4.) * .3; } else { c.y += vida * .8; c.x += sin(dado.x * 40. + vida * 3.) * .25; }
        float g = dado.x * 6.28 + vida * (dado.x - .5) * 1.5; vec2 q = mat2(cos(g), sin(g), -sin(g), cos(g)) * position.xy * s;
        vec4 m = viewMatrix * vec4(c, 1.); m.xy += q; vZ = -m.z; v = uv - .5; vA = dado.z * smoothstep(0., .18, vida) * smoothstep(1., .45, vida);
        vC = mix(vec3(.70, .78, .74), vec3(.95, 1.02, .98), dado.w) * uClaro; gl_Position = projectionMatrix * m; }`, /* glsl */`
      uniform float uForcaV; varying float vA, vS; varying vec2 v; varying vec3 vC;
      void main(){ float r = length(v) * 2.; float n = ru(v * 5. + vS * 50.) * .6 + ru(v * 11. - vS * 30.) * .4;
        float a = smoothstep(1., .15, r + (n - .5) * .7) * vA * uForcaV * macio(.5) * smoothstep(.15, 1.1, vZ);
        gl_FragColor = vec4(vC, a * .24 * mix(ar(), 1., .35)); }`, this.uVapor);
    this.vapor = new THREE.InstancedMesh(g, m, n); this.vapor.frustumCulled = false;
    const id = new THREE.Matrix4(); for (let i = 0; i < n; i++) this.vapor.setMatrixAt(i, id);
    this.cena.add(this.vapor);
  }

  /** Raios de luz do portal para o corredor e das luminárias do banheiro para o chão. */
  criarRaios() {
    this.raios = new THREE.Group(); this.uRaio = { uForcaR: { value: 1 } };
    const m = this.material({ side: THREE.DoubleSide }, /* glsl */`
      varying float vZ; varying vec2 v; varying vec3 vP; void main(){ v = uv; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vec4 q = viewMatrix * w; vZ = -q.z; gl_Position = projectionMatrix * q; }`, /* glsl */`
      uniform float uT, uForcaR; varying vec2 v; varying vec3 vP;
      void main(){ float lado = smoothstep(0., .5, v.x) * smoothstep(1., .5, v.x), longe = pow(1. - v.y, 1.35) * smoothstep(0., .03, v.y);
        float n = .55 + .45 * ru(vec2(vP.x * 5. + vP.y * 2., vP.z * .35 - uT * .25));
        gl_FragColor = vec4(vec3(.88, 1., .94) * lado * longe * n * uForcaR * macio(.45) * smoothstep(.1, 1.2, vZ) * .27, 1.); }`, this.uRaio);
    for (const r of this.pista.raios) {
      const portal = r.origem === 'portal', dir = portal ? new THREE.Vector3(0, -0.34, -0.94) : new THREE.Vector3(0, -1, 0);
      for (let k = 0; k < 3; k++) {
        const g = new THREE.PlaneGeometry(r.largura * (portal ? 1.25 : 0.9), r.alcance); g.translate(0, r.alcance / 2, 0); g.rotateY((k * Math.PI) / 3);
        const o = new THREE.Mesh(g, m); o.position.copy(r.pos); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()); o.frustumCulled = false; this.raios.add(o);
      }
    }
    this.cena.add(this.raios);
  }

  /** Água dos chuveiros: riscos finos caindo. */
  criarAgua(s) {
    const chuveiros = this.pista.vapores.filter((v) => v.origem !== 'portal'), lista = [];
    for (const c of chuveiros) { const grande = c.origem === 'chuveiro_grande', n = grande ? 230 : 34; for (let i = 0; i < n; i++) { const a = s() * 6.283, r = Math.sqrt(s()) * (grande ? 0.2 : 0.09); lista.push([c.pos.x + Math.cos(a) * r, grande ? 2.24 : c.pos.y, c.pos.z + Math.sin(a) * r, s(), Math.cos(a) * r, Math.sin(a) * r, grande ? 1 : 0]); } }
    const n = lista.length, g = new THREE.PlaneGeometry(1, 1), c = new Float32Array(n * 4), d = new Float32Array(n * 3);
    lista.forEach((x, i) => { c.set(x.slice(0, 4), i * 4); d.set(x.slice(4), i * 3); });
    g.setAttribute('c', new THREE.InstancedBufferAttribute(c, 4)); g.setAttribute('d', new THREE.InstancedBufferAttribute(d, 3));
    this.uAgua = { uForcaG: { value: 0 }, uCorpo: { value: new THREE.Vector4(0, 0, 0, 0) } };
    this.agua = new THREE.InstancedMesh(g, this.material({}, /* glsl */`
      attribute vec4 c; attribute vec3 d; uniform float uT, uForcaG; uniform vec4 uCorpo; varying float vZ, vA; varying vec2 v;
      void main(){ v = uv; float vel = 1.15 + c.w * .35, t = fract(uT * vel + c.w * 13.7), y = c.y - t * t * c.y * .55 - t * c.y * .45;
        vec3 p = vec3(c.x + d.x * t * .9, y, c.z + d.y * t * .9);
        // o que bate na cabeça e nos ombros escorre para fora
        if (uCorpo.w > .5) { vec2 e = p.xz - uCorpo.xz; float r = length(e), topo = mix(uCorpo.y, uCorpo.y - .32, smoothstep(.05, .25, r)); if (r < .27 && p.y < topo) { float k = topo - p.y; p.xz = uCorpo.xz + e / max(r, .02) * (.2 + r * .5 + k * .12); } }
        vec4 m = viewMatrix * vec4(p, 1.); float comp = .07 + .1 * t; m.xy += vec2(position.x * .0055, position.y * comp); vZ = -m.z; vA = (d.z > .5 ? uForcaG : .5) * (.5 + .5 * c.w); gl_Position = projectionMatrix * m; }`, /* glsl */`
      varying float vA; varying vec2 v; void main(){ float a = smoothstep(0., .5, v.x) * smoothstep(1., .5, v.x) * smoothstep(0., .4, v.y) * smoothstep(1., .5, v.y); gl_FragColor = vec4(vec3(.75, .9, .95) * a * vA * macio(.04) * .75, 1.); }`, this.uAgua), n);
    this.agua.frustumCulled = false; const id = new THREE.Matrix4(); for (let i = 0; i < n; i++) this.agua.setMatrixAt(i, id);
    this.cena.add(this.agua);
  }

  /** Halo macio reaproveitável: luz âmbar atrás do Bruno. */
  criarHalo() {
    this.uHalo = { uCorH: { value: new THREE.Color(1, 0.55, 0.18) }, uForcaH: { value: 0 } };
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material({}, 'varying float vZ; varying vec2 v; void main(){ v = uv - .5; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * vec2(modelMatrix[0][0], modelMatrix[1][1]); vZ = -m.z; gl_Position = projectionMatrix * m; }',
      'uniform vec3 uCorH; uniform float uForcaH; varying vec2 v; void main(){ float r = length(v) * 2.; float a = pow(max(0., 1. - r), 2.2) + .9 * smoothstep(.16, .02, r); gl_FragColor = vec4(uCorH * a * uForcaH * macio(.25), 1.); }', this.uHalo));
    this.halo.frustumCulled = false; this.halo.visible = false; this.cena.add(this.halo);
  }

  /** Braço de luz que sai pela fresta quando uma porta bate. */
  criarFresta() {
    this.uFresta = { uForcaF: { value: 0 } }; const g = new THREE.PlaneGeometry(1.9, 2.1, 1, 1); g.translate(0.95, 1.05, 0);
    this.fresta = new THREE.Group(); const m = this.material({ side: THREE.DoubleSide }, 'varying float vZ; varying vec2 v; void main(){ v = uv; vec4 m = modelViewMatrix * vec4(position, 1.); vZ = -m.z; gl_Position = projectionMatrix * m; }',
      'uniform float uForcaF, uT; varying vec2 v; void main(){ float a = pow(1. - v.x, 1.8) * smoothstep(0., .22, v.x) * smoothstep(0., .3, v.y) * smoothstep(1., .55, v.y) * (.7 + .3 * ru(vec2(v.y * 9., uT))); gl_FragColor = vec4(vec3(1., .93, .74) * a * uForcaF * macio(.4) * smoothstep(.4, 2., vZ) * .11, 1.); }', this.uFresta);
    for (const a of [-0.34, -0.12, 0.1, 0.32]) { const o = new THREE.Mesh(g, m); o.rotation.y = a; o.frustumCulled = false; this.fresta.add(o); }
    this.fresta.visible = false; this.cena.add(this.fresta);
  }
  acenderFresta(x, z) { this.fresta.position.set(x * 0.96, 0, z); this.fresta.rotation.y = x > 0 ? Math.PI : 0; this.uFresta.uForcaF.value = 1.6; this.fresta.visible = true; }

  /** onde: 'pista' ou 'cela' */
  atualizar(dt, { luzes, q, zCam, onde = 'pista', densidade }) {
    const u = this.u; u.uT.value += dt; u.uDens.value = densidade;
    if (this.fresta.visible) { this.uFresta.uForcaF.value -= dt * 1.1; this.fresta.visible = this.uFresta.uForcaF.value > 0 && onde === 'pista'; }
    luzes.pontos.forEach((l, i) => { if (i < 6) u.uLuzP.value[i].set(l.position.x, l.position.y, l.position.z, l.intensity * 0.55); });
    const pista = onde === 'pista';
    this.cones.visible = EFEITOS.cones && pista; this.poeira.visible = EFEITOS.cones;
    this.vapor.visible = EFEITOS.portal && pista && zCam > 60; this.raios.visible = EFEITOS.raios && q.raios && pista && zCam > 88; this.agua.visible = EFEITOS.particulas && pista && zCam > 112;
    for (let i = 0; i < this.conesLuz.length; i++) {
      const l = luzes.lampadas.find((x) => x.nome === this.conesLuz[i].nome);
      this.conesForca.array[i] = l.acesa ? l.brilho * Math.min(1.5, 0.35 + l.intensidade * (l.banheiro ? 0.28 : 0.85)) * (l.banheiro ? 1 : luzes.mult) : 0;
    }
    this.conesForca.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------- partículas
const TIPO = { gota: 0, espuma: 1, bolha: 2 };
/** Conjunto fixo, reaproveitado, desenhado em uma chamada só. */
export class Particulas {
  constructor(ar, maximo = 600) {
    this.n = maximo; this.prox = 0; this.ativas = maximo;
    const g = this.g = new THREE.BufferGeometry();
    this.p = new Float32Array(maximo * 3); this.a = new Float32Array(maximo * 4); this.v = new Float32Array(maximo * 3); this.vida = new Float32Array(maximo); this.dura = new Float32Array(maximo); this.tam = new Float32Array(maximo);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('a', new THREE.BufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
    this.tipo = new Uint8Array(maximo);
    this.malha = new THREE.Points(g, ar.material({ blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, /* glsl */`
      attribute vec4 a; uniform float uEscala; varying float vZ, vT, vA; varying float vG; uniform vec4 uLuzP[6]; varying float vL;
      void main(){ vec4 m = viewMatrix * vec4(position, 1.); vZ = -m.z; vT = a.y; vA = a.z; vG = a.w; gl_Position = projectionMatrix * m; gl_PointSize = a.z <= 0. ? 0. : clamp(a.x * uEscala / max(vZ, .15), 1., 420.);
        float l = .10; for (int i = 0; i < 6; i++) { vec3 d = position - uLuzP[i].xyz; l += uLuzP[i].w / (3. + dot(d, d)); } vL = min(l, 1.6); }`, /* glsl */`
      varying float vT, vA, vG, vL; uniform float uT;
      void main(){ if (vA <= 0.) discard; vec2 p = gl_PointCoord - .5; float r = length(p) * 2.; if (r > 1.) discard; float m = macio(.05) * smoothstep(.12, .3, vZ);
        vec3 c; float a;
        if (vT < .5) { a = smoothstep(1., .3, r) * .55; c = vec3(.75, .9, .92) * (.25 + 1.1 * smoothstep(.6, .1, length(p + vec2(.12, .15)) * 2.)); }
        else if (vT < 1.5) { float n = ru(p * 7. + vG * 40.); a = smoothstep(1., .55, r + (n - .5) * .5) * .92; c = vec3(.93, .96, .95) * (.62 + .38 * smoothstep(.5, -.5, p.y)); }
        else { float borda = pow(r, 3.5); vec3 cor = .55 + .45 * cos(6.283 * (r * 1.3 + vG + uT * .08) + vec3(0., 2.1, 4.2));
          float b1 = smoothstep(.2, .02, length(p - vec2(-.2, -.22))), b2 = smoothstep(.1, .01, length(p - vec2(.2, .24))); a = smoothstep(1., .94, r) * (borda * .42 + .03) + b1 * .8 + b2 * .4; c = mix(vec3(.9, 1., .97), cor, .4) * 1.1 + b1 * 1.4; }
        a *= vA * m; gl_FragColor = vec4(c * vL * a, a * (vT < 1.5 ? 1. : .55)); }`), );
    this.malha.frustumCulled = false; this.malha.renderOrder = 5; ar.cena.add(this.malha);
  }

  soltar(tipo, x, y, z, vx, vy, vz, tam, vida) {
    const i = this.prox; this.prox = (this.prox + 1) % this.ativas;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.tipo[i] = TIPO[tipo]; this.vida[i] = this.dura[i] = vida; this.tam[i] = tam; this.a[i * 4 + 1] = TIPO[tipo]; this.a[i * 4 + 3] = Math.random();
  }

  passo(dt) {
    if (dt <= 0) return;
    for (let i = 0; i < this.n; i++) {
      const j = i * 3, k = i * 4;
      if (this.vida[i] <= 0) { this.a[k + 2] = 0; continue; }
      this.vida[i] -= dt; const f = Math.max(0, this.vida[i] / this.dura[i]), t = this.tipo[i];
      if (t === 2) { this.v[j] += Math.sin(this.vida[i] * 3 + i) * 0.12 * dt; this.v[j + 1] += (0.12 - this.v[j + 1]) * dt; this.v[j] *= 1 - 0.8 * dt; this.v[j + 2] *= 1 - 0.8 * dt; }
      else { this.v[j + 1] -= (t === 1 ? 4.5 : 9.8) * dt; if (t === 1) { this.v[j] *= 1 - 1.6 * dt; this.v[j + 2] *= 1 - 1.6 * dt; } }
      this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt;
      if (this.p[j + 1] < 0.012) { this.p[j + 1] = 0.012; if (t === 0) this.vida[i] = Math.min(this.vida[i], 0.05); else { this.v[j] = this.v[j + 1] = this.v[j + 2] = 0; } }
      this.a[k] = this.tam[i] * (t === 1 ? 0.6 + 0.4 * f : 1); this.a[k + 2] = Math.min(1, f * (t === 2 ? 8 : 3));
    }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.a.needsUpdate = true; this.malha.visible = EFEITOS.particulas;
  }
  limpar() { this.vida.fill(0); this.a.fill(0); this.g.attributes.a.needsUpdate = true; }

  // receitas
  respingo(x, z, forca = 1) { const r = Math.random; for (let i = 0; i < 9 * forca; i++) { const a = r() * 6.283, v = 0.5 + r() * 1.3; this.soltar('gota', x, 0.02, z, Math.cos(a) * v, 1 + r() * 1.7 * forca, Math.sin(a) * v, 0.010 + r() * 0.014, 0.35 + r() * 0.3); } }
  espuma(x, y, z, n = 14, forca = 1) { const r = Math.random; for (let i = 0; i < n; i++) { const a = r() * 6.283, v = (0.3 + r()) * forca; this.soltar(r() < 0.3 ? 'gota' : 'espuma', x, y, z, Math.cos(a) * v, 0.6 + r() * 1.8 * forca, Math.sin(a) * v, 0.018 + r() * 0.05, 0.6 + r() * 0.9); } }
  bolhas(x, y, z, n = 4, abre = 0.3, tam = 1) { const r = Math.random; for (let i = 0; i < n; i++) this.soltar('bolha', x + (r() - 0.5) * abre, y + (r() - 0.5) * abre * 0.6, z + (r() - 0.5) * abre, (r() - 0.5) * 0.4, 0.1 + r() * 0.35, (r() - 0.5) * 0.4, (0.02 + r() * 0.06) * tam, 2.2 + r() * 3); }
}
