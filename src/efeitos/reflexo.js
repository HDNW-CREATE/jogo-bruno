// 9.3 Chão molhado: a cena é desenhada com a câmera espelhada em Y 0 e entra
// no material "poca" (nítida) e no "piso" (fraca, borrada na vertical).
import * as THREE from 'three';
import { EFEITOS, FORCAS } from '../config.js';

const ANEIS = 10;

export class Reflexo {
  constructor(renderer, cena) {
    this.renderer = renderer; this.cena = cena;
    this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(0);
    this.alvo = null;
    this.u = {
      tEspelho: { value: null }, uEspelhoM: { value: new THREE.Matrix4() }, uEspelho: { value: 0 }, uTempoA: { value: 0 },
      uAneis: { value: Array.from({ length: ANEIS }, () => new THREE.Vector4(0, 0, -99, 0)) }, uAspecto: { value: 1 },
    };
    this.proximo = 0; this.ligado = false;
  }

  /** Anel de onda no molhado: pingo ou pisada. */
  anel(x, z, forca = 1) { this.u.uAneis.value[this.proximo].set(x, z, this.u.uTempoA.value, forca); this.proximo = (this.proximo + 1) % ANEIS; }

  preparar(material, ehPoca) {
    const uniformes = this.u;
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniformes, { uForcaE: { value: ehPoca ? FORCAS.reflexoPoca : FORCAS.reflexoPiso } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uEspelhoM; varying vec4 vEspelho; varying vec3 vMundo;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n vec4 mundoE = modelMatrix * vec4(transformed, 1.); vMundo = mundoE.xyz; vEspelho = uEspelhoM * mundoE;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        uniform sampler2D tEspelho; uniform float uEspelho, uForcaE, uTempoA, uAspecto; uniform vec4 uAneis[${ANEIS}];
        varying vec4 vEspelho; varying vec3 vMundo;
        vec2 ondas(vec2 p){ vec2 s = vec2(0.); for (int i = 0; i < ${ANEIS}; i++) { float t = uTempoA - uAneis[i].z; if (t < 0. || t > 1.3) continue;
          vec2 d = p - uAneis[i].xy; float l = length(d), r = t * .55; float f = (l - r) * 34.;
          s += d / max(l, .01) * sin(f) * exp(-f * f * .06) * (1. - t / 1.3) * uAneis[i].w; } return s; }`)
        // com o espelho ligado, o reflexo de ambiente do piso cede lugar a ele
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          #ifdef USE_ENVMAP
          radiance *= 1. - uEspelho * ${ehPoca ? '.92' : '.75'};
          #endif`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 onda = ondas(vMundo.xz); normal = normalize(normal + (viewMatrix * vec4(onda.x, 0., onda.y, 0.)).xyz * ${ehPoca ? '.16' : '.05'});`)
        .replace('#include <fog_fragment>', /* glsl */`${ehPoca ? '' : 'gl_FragColor.rgb *= 1.28; // luz rebatida das paredes claras'}
        #include <fog_fragment>
        if (uEspelho > .001) {
          vec3 olho = normalize(cameraPosition - vMundo); vec3 nM = inverseTransformDirection(normal, viewMatrix);
          float dist = length(cameraPosition - vMundo);
          float fres = pow(1. - clamp(olho.y, 0., 1.), 3.6);
          vec2 uvE = vEspelho.xy / vEspelho.w + nM.xz * vec2(1., .6) * ${ehPoca ? '.045' : '.05'} / (1. + dist * .12);
          vec3 soma = vec3(0.); float peso = 0.;
          ${ehPoca ? `
          for (int i = -2; i <= 2; i++) { float k = 1. - abs(float(i)) * .28; soma += min(textureLod(tEspelho, uvE + vec2(0., float(i) * .0035), .6).rgb, vec3(5.)) * k; peso += k; }
          float forca = uForcaE * (.05 + .95 * fres) * uEspelho;
          gl_FragColor.rgb = gl_FragColor.rgb * (1. - forca * .6) + soma / peso * forca;
          gl_FragColor.a = mix(gl_FragColor.a, 1., forca * .5);`
          : `
          float seco = smoothstep(.16, .62, roughnessFactor), molhado = 1. - seco;
          float abre = mix(.05, .16, seco) * (1. + 2. / (1. + dist * .4));
          float grao = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
          for (int i = -5; i <= 5; i++) { float o = (float(i) + grao) / 5.; float k = exp(-o * o * 2.2);
            soma += min(textureLod(tEspelho, uvE + vec2(0., o * abre), 1.6 + seco * 2.4).rgb, vec3(6.)) * k; peso += k; }
          float forca = uForcaE * (.05 + .95 * fres) * mix(.25, 1., molhado) * uEspelho;
          gl_FragColor.rgb = gl_FragColor.rgb * (1. - .35 * molhado * forca) + soma / peso * forca;`}
        }`);
    };
    material.customProgramCacheKey = () => (ehPoca ? 'poca-espelho' : 'piso-espelho');
    material.needsUpdate = true;
  }

  tamanho(w, h) {
    const lw = Math.max(64, Math.floor(w * FORCAS.reflexoEscala)), lh = Math.max(64, Math.floor(h * FORCAS.reflexoEscala));
    if (this.alvo && this.alvo.width === lw && this.alvo.height === lh) return;
    this.alvo?.dispose();
    this.alvo = new THREE.WebGLRenderTarget(lw, lh, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.u.tEspelho.value = this.alvo.texture;
  }

  desenhar(camera, dt, ligado) {
    this.u.uTempoA.value += dt;
    this.u.uEspelho.value = ligado && EFEITOS.reflexo ? 1 : 0;
    if (!this.u.uEspelho.value) return;
    const v = this.cam, p = new THREE.Vector3(), alvo = this._alvo ??= new THREE.Vector3();
    camera.updateMatrixWorld();
    p.setFromMatrixPosition(camera.matrixWorld);
    const frente = this._f ??= new THREE.Vector3(), cima = this._c ??= new THREE.Vector3();
    camera.getWorldDirection(frente); cima.set(0, 1, 0).transformDirection(camera.matrixWorld);
    v.position.set(p.x, -p.y, p.z);
    v.up.set(cima.x, -cima.y, cima.z);
    alvo.set(p.x + frente.x, -p.y - frente.y, p.z + frente.z);
    v.lookAt(alvo); v.updateMatrixWorld();
    v.near = camera.near; v.far = 70; v.fov = camera.fov; v.aspect = camera.aspect; v.updateProjectionMatrix();
    this.u.uEspelhoM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const r = this.renderer, sombra = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false; // as sombras são as mesmas do quadro principal
    r.setRenderTarget(this.alvo); r.clear(); r.render(this.cena, v); r.setRenderTarget(null);
    r.shadowMap.autoUpdate = sombra;
  }
}
