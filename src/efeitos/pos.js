// Caminho da imagem:
//   mundo (HDR + profundidade) -> oclusão -> composição (oclusão, desfoque, neblina do chão)
//   -> camada de ar (vapor, cones, partículas) -> brilho -> acabamento -> tela
// A curva ACES é aplicada UMA vez, no acabamento.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { EFEITOS, FORCAS, LUZ } from '../config.js';

const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const PROF = /* glsl */`
uniform sampler2D tProf; uniform mat4 uInvP; uniform float uPerto, uLonge;
float z01(vec2 u){ return texture2D(tProf, u).r; }
float distZ(float d){ float n = d * 2. - 1.; return 2. * uPerto * uLonge / (uLonge + uPerto - n * (uLonge - uPerto)); }
vec3 vista(vec2 u, float d){ vec4 p = uInvP * vec4(vec3(u, d) * 2. - 1., 1.); return p.xyz / p.w; }
`;

const passe = (uniforms, frag, defines = {}) => new THREE.ShaderMaterial({
  uniforms, defines, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false,
});
const alvo = (w, h, op = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...op });
const u = (value) => ({ value });

export class Imagem {
  constructor(renderer, cena, camera, cenaAr) {
    Object.assign(this, { renderer, cena, camera, cenaAr });
    this.quad = new FullScreenQuad();
    this.vpAnterior = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.primeiro = true;
    this.borrao = 1;           // controlado pela câmera (giro da olhada)
    this.preto = 0; this.branco = 0; this.perigo = 0; this.perigoLado = 0; this.vinhetaExtra = 0; this.desfoqueLados = 0;
    this.menosMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.tempo = 0; this.texto = null;
    this.montarPasses();
  }

  montarPasses() {
    const prof = () => ({ tProf: u(null), uInvP: u(new THREE.Matrix4()), uPerto: u(0.05), uLonge: u(160) });
    this.mAO = passe({ ...prof(), uPx: u(new THREE.Vector2()), uEsc: u(1), uRaio: u(FORCAS.oclusaoRaio) }, PROF + /* glsl */`
      varying vec2 v; uniform vec2 uPx; uniform float uEsc, uRaio;
      void main(){
        float d = z01(v); if (d >= .99999 || d < .12) { gl_FragColor = vec4(1., 0., 0., 1.); return; }
        vec3 p = vista(v, d); float dist = -p.z;
        // normal pela profundidade, escolhendo o vizinho mais próximo para não borrar quinas
        vec3 dx1 = vista(v + vec2(uPx.x, 0.), z01(v + vec2(uPx.x, 0.))) - p, dx0 = p - vista(v - vec2(uPx.x, 0.), z01(v - vec2(uPx.x, 0.)));
        vec3 dy1 = vista(v + vec2(0., uPx.y), z01(v + vec2(0., uPx.y))) - p, dy0 = p - vista(v - vec2(0., uPx.y), z01(v - vec2(0., uPx.y)));
        vec3 N = normalize(cross(abs(dx1.z) < abs(dx0.z) ? dx1 : dx0, abs(dy1.z) < abs(dy0.z) ? dy1 : dy0));
        float giro = 6.2831 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        float esc = min(uRaio * uEsc / dist, .18), s = 0.;
        for (int i = 0; i < 12; i++) {
          float k = (float(i) + .5) / 12., t = giro + float(i) * 2.4;
          vec2 q2 = v + vec2(cos(t) * uPx.x / uPx.y, sin(t)) * k * esc;
          float dq = z01(q2); if (dq < .12) continue;
          vec3 q = vista(q2, dq) - p; float l = dot(q, q);
          s += max(dot(q, N) - .012 - .002 * dist, 0.) / (l + .015) * step(l, uRaio * uRaio * 2.);
        }
        float ao = clamp(1. - s * .085, 0., 1.);
        ao = mix(ao, 1., smoothstep(14., 34., dist));
        gl_FragColor = vec4(ao, dist, 0., 1.);
      }`);
    this.mAOb = passe({ tAO: u(null), uPx: u(new THREE.Vector2()) }, /* glsl */`
      varying vec2 v; uniform sampler2D tAO; uniform vec2 uPx;
      void main(){ vec2 c = texture2D(tAO, v).rg; float s = 0., w = 0.;
        for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) {
          vec2 q = texture2D(tAO, v + (vec2(float(x), float(y)) + .5) * uPx).rg;
          float k = exp(-abs(q.g - c.g) / (.04 + c.g * .03)); s += q.r * k; w += k; }
        gl_FragColor = vec4(w > 0. ? s / w : 1., c.g, 0., 1.); }`);

    this.mComp = passe({
      ...prof(), tCor: u(null), tAO: u(null), uAO: u(0), uBorrao: u(0), uGiroForca: u(0), uInvVP: u(new THREE.Matrix4()), uVPant: u(new THREE.Matrix4()),
      uCam: u(new THREE.Vector3()), uT: u(0), uNevoa: u(0), uNevoaCor: u(new THREE.Color(0x9fc4b2)), uFundo: u(new THREE.Color(LUZ.neblina.cor)),
      uDens: u(0.02), uLuzP: u(Array.from({ length: 6 }, () => new THREE.Vector4())), uGente: u(Array.from({ length: 13 }, () => new THREE.Vector3(0, 0, -999))),
    }, PROF + /* glsl */`
      varying vec2 v; uniform sampler2D tCor, tAO; uniform float uAO, uBorrao, uGiroForca, uT, uNevoa, uDens; uniform mat4 uInvVP, uVPant;
      uniform vec3 uCam, uNevoaCor, uFundo; uniform vec4 uLuzP[6]; uniform vec3 uGente[13];
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float ru(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
      void main(){
        vec4 base = texture2D(tCor, v); float d = z01(v); vec3 cor = base.rgb;
        vec4 w = uInvVP * vec4(vec3(v, d) * 2. - 1., 1.); w.xyz /= w.w;
        float chiado = fract(52.9829189 * fract(dot(gl_FragCoord.xy + floor(uT * 60.) * 5.588238, vec2(.06711056, .00583715))));
        #ifdef DESFOQUE
        // máscara no alfa: 1 cenário, 0,5 corredor, 0 mãos e sabonete
        float quanto = base.a > .75 ? 1. : base.a > .25 ? uGiroForca : 0.;
        if (uBorrao > .001 && quanto > .001) {
          vec4 a = uVPant * vec4(w.xyz, 1.); vec2 vel = (v - (a.xy / a.w * .5 + .5)) * uBorrao * quanto;
          float l = length(vel); vel *= min(l, .06) / max(l, 1e-5);
          vec3 s = cor; float k = 1.;
          for (int i = 0; i < 8; i++) { vec4 q = texture2D(tCor, v + vel * ((float(i) + chiado) / 8. - .5));
            float p = base.a > .75 ? step(.75, q.a) : step(.25, q.a); s += min(q.rgb, vec3(6.)) * p; k += p; }
          cor = s / k;
        }
        #endif
        #ifdef OCLUSAO
        if (d > .12) { float ao = texture2D(tAO, v).r; float lum = dot(cor, vec3(.2126, .7152, .0722));
          cor *= mix(1., ao, uAO * (1. - smoothstep(.8, 2.5, lum))); }
        #endif
        #ifdef NEVOA
        // neblina rala junto ao chão: 5 passos dentro da faixa de 0 a 0,8 m
        if (uNevoa > .001 && d > .12) {
          vec3 dir = w.xyz - uCam; float total = min(length(dir), 60.); dir = normalize(dir);
          float topo = .8, ini = 0., fim = total;
          if (dir.y < -1e-4) ini = max(0., (topo - uCam.y) / dir.y); else if (uCam.y > topo) ini = 1e5;
          if (ini < fim) {
            float passo = (fim - ini) / 5., dens = 0.; vec3 luz = vec3(0.);
            for (int i = 0; i < 5; i++) {
              float t = ini + (float(i) + chiado) * passo; vec3 p = uCam + dir * t;
              float n = ru(p.xz * .9 + vec2(uT * .07, uT * .11)) * .65 + ru(p.xz * 2.3 - uT * .13) * .35;
              float k = smoothstep(.28, .85, n) * exp(-max(p.y, 0.) * 4.2);
              #ifdef NEVOA_ABRE
              for (int g = 0; g < 13; g++) k *= smoothstep(.12, .85, length(p.xz - uGente[g].xz));
              #endif
              k *= exp(-uDens * uDens * t * t);
              float il = .035; for (int j = 0; j < 6; j++) { vec3 e = p - uLuzP[j].xyz; il += uLuzP[j].w / (4. + dot(e, e)); }
              dens += k * passo; luz += uNevoaCor * il * k * passo;
            }
            float a = 1. - exp(-dens * uNevoa * .16);
            cor = cor * (1. - a * .3) + luz / max(dens, 1e-4) * a * .9;
          }
        }
        #endif
        gl_FragColor = vec4(cor, 1.);
      }`);

    this.mClaro = passe({ tCor: u(null), uPx: u(new THREE.Vector2()) }, /* glsl */`
      varying vec2 v; uniform sampler2D tCor; uniform vec2 uPx;
      void main(){ vec3 s = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., mod(float(i), 2.) < .5 ? -1. : 1.);
          vec3 c = min(texture2D(tCor, v + o * uPx).rgb, vec3(5.)); float l = max(c.r, max(c.g, c.b)); s += c * smoothstep(1.1, 3.2, l); }
        gl_FragColor = vec4(s * .25, 1.); }`);
    this.mDesce = passe({ tCor: u(null), uPx: u(new THREE.Vector2()) }, /* glsl */`
      varying vec2 v; uniform sampler2D tCor; uniform vec2 uPx;
      void main(){ vec3 s = texture2D(tCor, v).rgb * 4.; s += texture2D(tCor, v + uPx).rgb + texture2D(tCor, v - uPx).rgb
        + texture2D(tCor, v + vec2(uPx.x, -uPx.y)).rgb + texture2D(tCor, v - vec2(uPx.x, -uPx.y)).rgb; gl_FragColor = vec4(s / 8., 1.); }`);
    this.mSobe = passe({ tCor: u(null), uPx: u(new THREE.Vector2()), uK: u(1) }, /* glsl */`
      varying vec2 v; uniform sampler2D tCor; uniform vec2 uPx; uniform float uK;
      void main(){ vec3 s = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          float k = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); s += texture2D(tCor, v + vec2(float(x), float(y)) * uPx).rgb * k; }
        gl_FragColor = vec4(s / 16. * uK, 1.); }`);
    this.mSobe.blending = THREE.CustomBlending; this.mSobe.blendSrc = this.mSobe.blendDst = THREE.OneFactor; this.mSobe.transparent = true;

    this.mFim = passe({
      tCor: u(null), tBrilho: u(null), uExp: u(LUZ.exposicao), uBrilho: u(0), uCinema: u(1), uVinheta: u(FORCAS.vinheta), uGrao: u(FORCAS.grao),
      uT: u(0), uPreto: u(0), uBranco: u(0), uPerigo: u(new THREE.Vector2()), uLados: u(0), uAsp: u(1),
      tMasc: u(null), tTexto: u(null), uTexto: u(0), uTxCaixa: u(new THREE.Vector4(0, 0.7, 1, 0.2)), uTxDx: u(0), uTxBorra: u(0), uTxFrente: u(0),
    }, /* glsl */`
      varying vec2 v; uniform sampler2D tCor, tBrilho; uniform float uExp, uBrilho, uCinema, uVinheta, uGrao, uT, uPreto, uBranco, uLados, uAsp, uTexto, uTxDx, uTxBorra, uTxFrente; uniform vec2 uPerigo; uniform sampler2D tMasc, tTexto; uniform vec4 uTxCaixa;
      float letra(vec2 p){ vec2 q = (p - uTxCaixa.xy) / uTxCaixa.zw; return q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. ? 0. : texture2D(tTexto, q).a; }
      // mesma curva ACES do Three.js (Stephen Hill)
      vec3 aces(vec3 c){ c *= uExp / .6;
        c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c;
        vec3 a = c * (c + .0245786) - .000090537, b = c * (.983729 * c + .4329510) + .238081; c = a / b;
        c = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c; return clamp(c, 0., 1.); }
      void main(){
        vec3 c = texture2D(tCor, v).rgb;
        float chi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        if (uLados > .001) { vec3 s = c; for (int i = 0; i < 6; i++) { float o = (float(i) + .5 + chi) / 7. * uLados; s += texture2D(tCor, v + vec2(o, 0.)).rgb + texture2D(tCor, v - vec2(o, 0.)).rgb; } c = s / 13.; }
        if (uBrilho > .001) c += texture2D(tBrilho, v).rgb * uBrilho;
        c = mix(c, vec3(1.25, 1.35, 1.3), uBranco);
        vec3 f = aces(c); vec2 p = v - .5;
        if (uCinema > .001) {
          float l = dot(f, vec3(.2126, .7152, .0722)); vec3 g = f * vec3(1.035, .975, 1.015); // tira um pouco do verde
          g *= mix(vec3(.92, 1.01, .98), vec3(1.03, 1.0, .955), smoothstep(.03, .6, l)); // sombra petróleo, luz morna
          // o rosa do sabonete fica como a cor mais viva da tela
          float rosa = smoothstep(.10, .38, min(g.r - g.g, g.r - g.b * .82));
          g = mix(vec3(dot(g, vec3(.2126, .7152, .0722))), g, .94 + .34 * rosa);
          g = mix(g, g * g * (3. - 2. * g), .10);
          f = mix(f, g, uCinema);
        }
        f *= 1. - uVinheta * smoothstep(.12, .62, dot(p, p) * 1.35);
        float lado = uPerigo.y > 0. ? 1. - v.x : v.x; // perigo > 0: sabonete fugindo para a esquerda da tela
        f = mix(f, vec3(.95, .42, .58), uPerigo.x * .42 * smoothstep(.72, 1.02, uPerigo.y > 0. ? 1. - v.x : v.x));
        // título gigante atrás dos personagens: a máscara do alfa diz quem está na frente
        if (uTexto > .001 && v.y > uTxCaixa.y - .03) {
          float a = 0., b = 0.; vec2 q = v - vec2(uTxDx, 0.);
          for (int i = -5; i <= 5; i++) { a += letra(q + vec2((float(i) + chi - .5) / 5. * uTxBorra, 0.)); } a /= 11.;
          for (int i = -2; i <= 2; i++) b += letra(q + vec2(float(i) * .004, .012)); b /= 5.;
          float fundo = max(uTxFrente, smoothstep(.62, .92, texture2D(tMasc, v).a)) * uTexto; // em pé o escovão taparia as primeiras letras
          f = mix(f, f * .25, b * fundo * .8); f = mix(f, vec3(.823, .800, .644), a * fundo);
        }
        f *= 1. - uPreto;
        f = mix(f * 12.92, 1.055 * pow(max(f, vec3(0.)), vec3(.41666)) - .055, step(.0031308, f));
        f += (fract(sin(dot(gl_FragCoord.xy + fract(uT) * 91.7, vec2(12.9898, 78.233))) * 43758.5453) - .5) * uGrao * (1. - uPreto);
        gl_FragColor = vec4(f, 1.);
      }`);
  }

  qualidade(q) { this.q = q; this.liberar(); this.tamanho(this.w, this.h, true); }

  liberar() {
    for (const k of ['A', 'C', 'ao', 'aoB', 'b0', 'b1', 'b2', 'b3', 'b1s', 'b2s']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; }
  }

  tamanho(w, h, forcar) {
    w = Math.max(2, Math.floor(w)); h = Math.max(2, Math.floor(h));
    if (!forcar && w === this.w && h === this.h && this.A) return;
    this.w = w; this.h = h; this.liberar();
    if (!this.q) return;
    const prof = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.A = alvo(w, h, { depthBuffer: true, samples: this.q.msaa, depthTexture: prof });
    this.C = alvo(w, h);
    const w2 = w >> 1 || 1, h2 = h >> 1 || 1;
    if (this.q.oclusao) { this.ao = alvo(w2, h2); this.aoB = alvo(w2, h2); }
    for (let i = 0; i < 4; i++) this['b' + i] = alvo(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2)));
    this.primeiro = true;
  }

  passar(mat, destino) {
    this.quad.material = mat; this.renderer.setRenderTarget(destino); this.quad.render(this.renderer);
  }

  definir(mat, nome, ligado) {
    const tem = nome in mat.defines;
    if (ligado && !tem) { mat.defines[nome] = 1; mat.needsUpdate = true; } else if (!ligado && tem) { delete mat.defines[nome]; mat.needsUpdate = true; }
  }

  /** luzes: PointLight do conjunto; gente: posições que abrem a neblina. */
  desenhar(dt, { luzes, gente, neblinaForca = 1, densidade = 0.02 }) {
    const { renderer: r, camera: c, q } = this;
    this.tempo += dt;
    c.updateMatrixWorld(); this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    if (this.primeiro) { this.vpAnterior.copy(this.vp); this.primeiro = false; }

    r.setRenderTarget(this.A); r.clear(); r.render(this.cena, c);

    const prof = (m) => { const x = m.uniforms; x.tProf.value = this.A.depthTexture; x.uInvP.value.copy(c.projectionMatrixInverse); x.uPerto.value = c.near; x.uLonge.value = c.far; };
    const usaAO = EFEITOS.oclusao && q.oclusao, usaBorrao = EFEITOS.desfoque && q.desfoque && !this.menosMovimento, usaNevoa = EFEITOS.neblinaChao && q.neblinaChao;
    if (usaAO) {
      prof(this.mAO); this.mAO.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.mAO.uniforms.uEsc.value = c.projectionMatrix.elements[5] * 0.5;
      this.passar(this.mAO, this.ao);
      this.mAOb.uniforms.tAO.value = this.ao.texture; this.mAOb.uniforms.uPx.value.set(2 / this.w, 2 / this.h); this.passar(this.mAOb, this.aoB);
    }
    const m = this.mComp, x = m.uniforms; prof(m);
    this.definir(m, 'DESFOQUE', usaBorrao); this.definir(m, 'OCLUSAO', usaAO); this.definir(m, 'NEVOA', usaNevoa); this.definir(m, 'NEVOA_ABRE', usaNevoa && q.msaa > 0);
    x.tCor.value = this.A.texture; x.tAO.value = this.aoB?.texture || null; x.uAO.value = FORCAS.oclusao;
    // o mesmo borrão em 30 ou 144 quadros
    x.uBorrao.value = dt > 0 ? this.borrao * Math.min(2, (1 / 60) / dt) : 0; x.uGiroForca.value = this.giroForca || 0;
    x.uInvVP.value.copy(this.vp).invert(); x.uVPant.value.copy(this.vpAnterior); x.uCam.value.setFromMatrixPosition(c.matrixWorld);
    x.uT.value = this.tempo; x.uNevoa.value = neblinaForca; x.uDens.value = densidade;
    luzes.forEach((l, i) => { if (i < 6) x.uLuzP.value[i].set(l.position.x, l.position.y, l.position.z, l.intensity * 0.55); });
    gente?.forEach((g, i) => { if (i < 13) x.uGente.value[i].copy(g); });
    this.passar(m, this.C);
    this.vpAnterior.copy(this.vp);

    // camada de ar: testa a profundidade à mão, para esmaecer perto das superfícies
    if (this.cenaAr) {
      this.cenaAr.userData.profundidade(this.A.depthTexture, this.w, this.h, c);
      r.autoClear = false; r.setRenderTarget(this.C); r.render(this.cenaAr, c); r.autoClear = true;
    }
    this.fazerBrilho();
    const f = this.mFim.uniforms;
    f.tCor.value = this.C.texture; f.tBrilho.value = this.b0.texture; f.uBrilho.value = EFEITOS.brilho ? FORCAS.brilho : 0; f.uCinema.value = EFEITOS.cinema ? 1 : 0;
    f.uVinheta.value = (EFEITOS.cinema ? FORCAS.vinheta : 0) * 2 + this.vinhetaExtra; f.uGrao.value = EFEITOS.cinema ? FORCAS.grao : 0; f.uT.value = this.tempo % 7;
    f.uPreto.value = this.preto; f.uBranco.value = this.branco; f.uPerigo.value.set(this.perigo, this.perigoLado); f.uLados.value = this.desfoqueLados; f.uAsp.value = this.w / this.h;
    f.tMasc.value = this.A.texture; f.uTexto.value = this.texto ? 1 : 0;
    if (this.texto) { f.tTexto.value = this.texto.t; f.uTxCaixa.value.copy(this.texto.caixa); f.uTxDx.value = this.texto.dx; f.uTxBorra.value = this.texto.borra; f.uTxFrente.value = this.texto.frente; }
    this.passar(this.mFim, null);
  }

  fazerBrilho() {
    if (!EFEITOS.brilho) return;
    const px = (m, t) => m.uniforms.uPx.value.set(1 / t.width, 1 / t.height);
    this.mClaro.uniforms.tCor.value = this.C.texture; px(this.mClaro, this.C); this.passar(this.mClaro, this.b0);
    for (let i = 1; i < 4; i++) { const de = this['b' + (i - 1)]; this.mDesce.uniforms.tCor.value = de.texture; px(this.mDesce, de); this.passar(this.mDesce, this['b' + i]); }
    this.renderer.autoClear = false;
    for (let i = 3; i > 0; i--) { const de = this['b' + i]; this.mSobe.uniforms.tCor.value = de.texture; px(this.mSobe, de); this.mSobe.uniforms.uK.value = 0.8; this.passar(this.mSobe, this['b' + (i - 1)]); }
    this.renderer.autoClear = true;
  }
}
