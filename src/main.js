// Liga tudo: carrega os modelos, monta a cena, escolhe a qualidade e roda o laço.
import './estilo.css';
import * as THREE from 'three';
import { QUALIDADE, LUZ, EFEITOS, DPR_MAX_CELULAR, NOME_PERSEGUIDOR } from './config.js';
import { carregarModelos } from './carregar.js';
import { montarPista, CAMADA_FORA_DO_ESPELHO } from './pista.js';
import { Luzes, Ambientes } from './luzes.js';
import { Elenco } from './elenco.js';
import { SombraDosPes } from './corredor.js';
import { Perseguidor } from './bruno.js';
import { Maos } from './maos.js';
import { Cela } from './cela.js';
import { Imagem } from './efeitos/pos.js';
import { Reflexo } from './efeitos/reflexo.js';
import { Ar, Particulas } from './efeitos/ar.js';
import { Hud, PlacaResultado, TituloGigante } from './hud.js';
import { Som } from './som.js';
import { Controles } from './controles.js';
import { Recordes } from './recordes.js';
import { Jogo } from './cenas.js';

const canvas = document.getElementById('tela'), celular = matchMedia('(pointer: coarse)').matches;
const recordes = new Recordes(), som = new Som(); som.mudo = recordes.d.mudo;
let jogo = null;
const hud = new Hud(document.getElementById('hud'), {
  jogar: () => jogo?.jogar(), denovo: () => jogo?.denovo(), recomecar: () => jogo?.denovo(), trocarModo: () => jogo?.trocarModo(), pausar: () => jogo?.pausar(), mudo: () => jogo?.calar(), sair: () => jogo?.sair(),
  olhar: (v) => controles.olhoDaTela(v), trocarQualidade: () => { const n = (jogo.nQ + 1) % QUALIDADE.length; recordes.d.qualidade = n; recordes.gravar(); jogo.usarQualidade(n); aquecer(); },
});
const controles = new Controles((acao) => { if (jogo) acao === 'pausar' ? jogo.pausar() : jogo.pausado ? null : jogo.recomecar(); });
hud.mostrarMudo(som.mudo);

const respirar = () => new Promise((r) => { let f = false; const ok = () => { if (!f) { f = true; r(); } }; requestAnimationFrame(ok); setTimeout(ok, 60); });

let renderer, escala = 1;
async function iniciar() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setPixelRatio(1); renderer.info.autoReset = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); hud.erro('A placa de vídeo reiniciou. Recarregue a página para continuar.'); });
  const modelos = await carregarModelos((p) => hud.progresso(p * 0.9)); await document.fonts?.load('800 40px Placa').catch(() => {});
  montar(modelos); hud.progresso(0.93); await respirar();
  capturarAmbientes(); hud.progresso(0.96); await respirar();
  retratoDoTeco(); await escolherQualidade(); hud.progresso(1);
  jogo.irInicio(); hud.carregou(); requestAnimationFrame(laco); window.pronto = true;
}

function montar(m) {
  const cena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.05, 160); camera.layers.enable(CAMADA_FORA_DO_ESPELHO); cena.add(camera);
  const pista = montarPista(m.pista_completa); cena.add(pista.raiz); pista.raiz.updateMatrixWorld(true);
  const luzes = new Luzes(cena, camera, pista, QUALIDADE[2]), ambientes = new Ambientes(renderer, cena), elenco = new Elenco(m, cena);
  const bruno = new Perseguidor(m.fiscal, cena, CAMADA_FORA_DO_ESPELHO), maos = new Maos(m.bracos, elenco.moldes.sabonete, camera), cela = new Cela(m.cela, pista, cena);
  const reflexo = new Reflexo(renderer, cena); reflexo.preparar(pista.materiais.piso, false); reflexo.preparar(pista.materiais.poca, true);
  const ar = new Ar(pista), particulas = new Particulas(ar, 600), imagem = new Imagem(renderer, cena, camera, ar.cena); imagem.q = QUALIDADE[2];
  jogo = new Jogo({ renderer, cena, camera, pista, luzes, ambientes, elenco, bruno, maos, cela, reflexo, ar, particulas, imagem, hud, som, controles, recordes, sombras: new SombraDosPes(cena, CAMADA_FORA_DO_ESPELHO, 42), placaTela: new PlacaResultado(pista.placaTela), titulo: new TituloGigante(`${NOME_PERSEGUIDOR.toUpperCase()} TE PEGOU`) });
  jogo.redimensionar = redimensionar; elenco.esconderTodos(); redimensionar(); ganchos();
}

/** O reflexo de ambiente vem do próprio cenário. Duas voltas: a segunda já traz a luz rebatida. */
function capturarAmbientes() {
  const { luzes: L, ambientes: A, pista, cela } = jogo; jogo.portal.visible = false;
  for (let k = 0; k < 2; k++) {
    for (const [n, z] of [['claro', 4], ['escuro', 75], ['banheiro', 134]]) { for (let i = 0; i < 20; i++) L.atualizar(0.03, z); A.capturar(n, 0, 1.2, z); }
    pista.raiz.visible = false; cela.grupo.visible = true; L.extra = cela.lampadas; for (let i = 0; i < 4; i++) L.atualizar(0.03, 1); A.capturar('cela', 0, 1.3, 1.6); L.extra = null; pista.raiz.visible = true; cela.grupo.visible = false;
  }
  A.atual = null; A.usar('claro');
}

/** Fotografa o rosto do Teco para o marcador da barra de progresso. */
function retratoDoTeco() {
  const { elenco, pista, cena, luzes, portal } = jogo, p = elenco.teco, n = 128, alvo = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType });
  pista.raiz.visible = portal.visible = false; p.grupo.visible = true; p.usarLod(0); p.posicionar(0.2, 0, 2.6, 0); p.tocar('parado_com_sabonete', { mistura: 0 }); p.atualizar(0.01); p.grupo.updateMatrixWorld(true); luzes.atualizar(0.02, 3);
  const c = new THREE.PerspectiveCamera(20, 1, 0.1, 10), o = new THREE.Vector3().setFromMatrixPosition(p.ossos.cabeca.matrixWorld); c.position.set(o.x, o.y + 0.1, o.z + 1.05); c.lookAt(o.x, o.y + 0.085, o.z);
  const fundo = cena.background, neblina = cena.fog; cena.background = new THREE.Color(0x2c7d64); renderer.setRenderTarget(alvo); renderer.clear(); renderer.render(cena, c); renderer.setRenderTarget(null); cena.background = fundo; cena.fog = neblina;
  const d = new Uint16Array(n * n * 4); renderer.readRenderTargetPixels(alvo, 0, 0, n, n, d); const tela = document.createElement('canvas'); tela.width = tela.height = n; const g = tela.getContext('2d'), im = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = ((n - 1 - y) * n + x) * 4, b = (y * n + x) * 4; for (let k = 0; k < 3; k++) { const v = THREE.DataUtils.fromHalfFloat(d[a + k]) * 1.15; im.data[b + k] = 255 * Math.pow(Math.min(1, v / (1 + v * 0.28)), 1 / 2.2); } im.data[b + 3] = 255; }
  g.putImageData(im, 0, 0); hud.rosto(tela.toDataURL('image/png')); alvo.dispose(); p.grupo.visible = false; pista.raiz.visible = portal.visible = true;
}

/** Desenha cada cena uma vez escondida: nada compila no meio da corrida. */
function aquecer() {
  if (jogo.estado !== 'carregando') return;
  const { elenco, bruno, cela, pista, camera, luzes, ambientes, maos } = jogo; elenco.formar(pista.vagas); jogo.luzes.maos.intensity = LUZ.maos.forca; maos.altura = maos.alturaAlvo = 1; maos.atualizar(0.01, { x: 0, z: 0, giro: 0, passada: 0, ax: 0 }); bruno.p.grupo.visible = true; bruno.p.posicionar(0, 0, -7); bruno.p.tocar('parado_no_escuro', { mistura: 0 }); bruno.p.atualizar(0.01); jogo.malhaSolta.visible = true; jogo.dtMundo = 0.016;
  camera.position.set(0.3, 1.6, 0.9); camera.rotation.set(0, 0, 0); for (const p of elenco.lista) p.atualizar(0.01); jogo.ar.halo.visible = jogo.ar.fresta.visible = true; bruno.sombra.visible = true; luzes.atualizar(0.016, 1); jogo.sombras.atualizar(elenco.lista, 0); jogo.ar.vapor.visible = jogo.ar.agua.visible = jogo.ar.raios.visible = true; jogo.desenhar(0.016);
  camera.position.set(-2.05, 1.6, 133.9); camera.rotation.set(0, Math.PI, 0); ambientes.usar('banheiro'); luzes.atualizar(0.016, 134); jogo.desenhar(0.016);
  jogo.arrumarCenario('cela'); imagemTexto(true); ambientes.usar('cela'); camera.position.copy(cela.cam); luzes.atualizar(0.016, 1); jogo.desenhar(0.016); imagemTexto(false); jogo.arrumarCenario('pista'); elenco.esconderTodos();
}

const imagemTexto = (v) => { jogo.titulo.animar(1, innerWidth, innerHeight); jogo.imagem.texto = v ? jogo.titulo : null; };

/** Mede cerca de um segundo de desenho de verdade e escolhe o nível. */
async function escolherQualidade() {
  const salva = recordes.d.qualidade; let n = salva ?? (celular ? 1 : 2);
  for (;;) {
    jogo.usarQualidade(n); aquecer(); if (salva !== null || n === 0) break;
    jogo.elenco.formar(jogo.pista.vagas); jogo.camera.position.set(0.3, 1.6, 0.9); jogo.camera.rotation.set(-0.05, 0, 0); jogo.luzes.atualizar(0.016, 1); jogo.ambientes.usar('claro'); await respirar(); await respirar();
    const ini = performance.now(); let quadros = 0; const px = new Uint8Array(4), gl = renderer.getContext();
    while (performance.now() - ini < 900 && quadros < 70) { for (const p of jogo.elenco.lista) p.atualizar(0.016); jogo.desenhar(0.016); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); quadros++; await respirar(); }
    const ms = (performance.now() - ini) / quadros; jogo.elenco.esconderTodos(); if (ms < (n === 2 ? 19.5 : 30)) break; n = ms > 45 ? 0 : n - 1;
  }
}

// ---------------------------------------------------------------------- tamanho
function redimensionar() {
  if (!jogo) return; const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, jogo.q.dpr, celular ? DPR_MAX_CELULAR : 2) * escala, W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr));
  renderer.setSize(W, H, false); jogo.camera.aspect = w / h; jogo.camera.updateProjectionMatrix(); jogo.cam.emPe = h > w; jogo.maos.verticais(h > w); jogo.imagem.tamanho(W, H); jogo.reflexo.tamanho(W, H); hud.redimensionar(w, h);
}
addEventListener('resize', redimensionar); document.addEventListener('visibilitychange', () => { if (document.hidden) jogo?.pausar(true); });

/** Quadro lento por um segundo: baixa a resolução. Sobrando folga por um tempo: sobe de novo. */
const ritmo = { soma: 0, n: 0, bons: 0 };
function vigiarRitmo(ms) {
  if (ms > 250) return; ritmo.soma += ms; ritmo.n++; if (ritmo.soma < 1000) return; const media = ritmo.soma / ritmo.n; ritmo.soma = ritmo.n = 0;
  if (media > 25 && escala > 0.55) { escala = Math.max(0.55, escala * 0.86); ritmo.bons = 0; redimensionar(); } else if (media < 17.4 && escala < 1 && ++ritmo.bons > 12) { escala = Math.min(1, escala * 1.08); ritmo.bons = 0; redimensionar(); }
}

let antes = 0, parado = false;
function laco(agora) {
  requestAnimationFrame(laco); const ms = agora - antes; antes = agora; if (parado || document.hidden) return;
  const dt = Math.min(ms / 1000, 0.1); if (!(dt > 0)) return; renderer.info.reset(); jogo.avancar(dt); jogo.desenhar(jogo.pausado ? 0 : dt); if (!jogo.pausado) vigiarRitmo(ms);
}

/** Ganchos de teste no console do navegador. */
function ganchos() {
  const J = window.jogo = {
    J: jogo, parar: (v = true) => { parado = v; }, qualidade: (n) => { jogo.usarQualidade(n); escala = 1; redimensionar(); }, efeito: (nome, ligado) => { EFEITOS[nome] = ligado; if (nome === 'sombras') jogo.luzes.qualidade(jogo.q); },
    piloto: (v = true, op) => { jogo.usarPiloto = v; jogo.opPiloto = op; },
    correr() { if (jogo.estado !== 'corrida') { if (jogo.estado !== 'contagem') jogo.irContagem(3); J.simular(3.05 - 0, false); if (jogo.estado !== 'corrida') J.simular(2, false); } },
    ir(z) { J.correr(); const c = jogo.corrida; c.eu.z = z; c.tempo = Math.max(c.tempo, (z + 5) / 4.15); let i = 0; for (const r of c.rivais.lista) { r.z = z + 2 + i++ * 1.7; r.vz = r.base; } c.sabao.x = c.sabao.vx = 0; },
    simular(s, desenhar = true) { const n = Math.max(1, Math.round(s * 60)); for (let i = 0; i < n - 1; i++) jogo.avancar(1 / 60); if (desenhar) jogo.desenhar(1 / 60); jogo.avancar(1 / 60); if (desenhar) { renderer.info.reset(); jogo.desenhar(1 / 60); } return jogo.estado; },
    olhar(v = true) { controles.olhoDaTela(v); }, derrubar() { J.correr(); const s = jogo.corrida.sabao; s.x = 0.104; s.vx = 0.4; }, vencer() { J.correr(); jogo.corrida.eu.z = jogo.corrida.chegada - 0.05; }, capturar() { J.correr(); jogo.corrida.bruno.dist = 1; }, info: () => ({ ...renderer.info.render, ...renderer.info.memory, programas: renderer.info.programs.length }),
  };
}

iniciar().catch((e) => { console.error(e); hud.erro(String(e.message || e)); });
