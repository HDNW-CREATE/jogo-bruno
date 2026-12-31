// Prepara o cenário que veio pronto no GLB: separa o que se mexe, junta o que
// é fixo (por trecho e material) e lê lâmpadas, vagas, colisões, poças e pingos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAD, Mola } from './util.js';

const SOLTAS = /_tubo$|_folha$|_correr$|_placa_resultado|_poca_|_luminaria|_toalha_\d|_bolha_/;
export const CAMADA_FORA_DO_ESPELHO = 1; // piso, poças e mãos não entram no reflexo

/** Divide a geometria do material "chao" em piso (Y 0, virado para cima) e resto (teto e vigas). */
function separarPiso(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, idx = geo.index.array, piso = [], resto = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    const baixo = pos.getY(a) < 0.02 && pos.getY(b) < 0.02 && pos.getY(c) < 0.02;
    (baixo && nor.getY(a) > 0.7 ? piso : resto).push(a, b, c);
  }
  const fazer = (lista) => {
    if (!lista.length) return null;
    const g = geo.clone(); g.setIndex(lista); g.computeBoundingSphere(); return g;
  };
  return [fazer(piso), fazer(resto)];
}

function juntarFixas(grupo, materiais) {
  const porMaterial = new Map(), remover = [];
  grupo.traverse((o) => {
    if (!o.isMesh) return;
    let p = o;
    while (p && p !== grupo) { if (SOLTAS.test(p.name)) return; p = p.parent; }
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    g.deleteAttribute('uv1');
    const n = o.material.name;
    if (!porMaterial.has(n)) porMaterial.set(n, []);
    porMaterial.get(n).push(g);
    remover.push(o);
  });
  const saida = [];
  for (const [nome, geos] of porMaterial) {
    const g = mergeGeometries(geos, false);
    if (!g) throw new Error('não consegui juntar as peças de ' + grupo.name + ' / ' + nome);
    geos.forEach((x) => x.dispose());
    const partes = nome === 'chao' ? separarPiso(g) : [g];
    partes.forEach((geo, i) => {
      if (!geo) return;
      const ehPiso = nome === 'chao' && i === 0;
      const m = new THREE.Mesh(geo, ehPiso ? materiais.piso : materiais[nome]);
      m.name = `${grupo.name}_${ehPiso ? 'piso' : nome}`;
      m.receiveShadow = true;
      m.castShadow = nome === 'metal';
      if (ehPiso) m.layers.set(CAMADA_FORA_DO_ESPELHO);
      if (nome === 'decalques') m.renderOrder = 1;
      m.matrixAutoUpdate = false;
      saida.push(m);
    });
  }
  return { malhas: saida, remover };
}

const zDe = (o) => o.getWorldPosition(new THREE.Vector3());

export function montarPista(gltf) {
  const raiz = gltf.scene;
  raiz.updateMatrixWorld(true);

  // um material de cada nome, com o piso separado para receber o reflexo
  const materiais = {};
  raiz.traverse((o) => { if (o.isMesh) materiais[o.material.name] ??= o.material; });
  materiais.piso = materiais.chao.clone(); materiais.piso.name = 'piso';

  const pista = {
    raiz, materiais, trechos: [], lampadas: [], colisoes: [], portas: [], grades: [], pocas: [], pingos: [],
    vapores: [], raios: [], vagas: {}, chegada: null, placa: null, placaTela: null, luminarias: [], bolhas: [],
  };

  const filhos = [...raiz.children];
  for (const o of filhos) {
    const n = o.name;
    if (n.startsWith('col_')) {
      const c = new THREE.Box3().setFromObject(o);
      pista.colisoes.push({ nome: n, x0: c.min.x, x1: c.max.x, y0: c.min.y, y1: c.max.y, z0: c.min.z, z1: c.max.z });
      o.visible = false;
    } else if (n.startsWith('largada_')) {
      pista.vagas[+n.slice(-2)] = { x: o.position.x, z: o.position.z };
    } else if (n === 'chegada') pista.chegada = o.position.z;
    else if (n.startsWith('luz_')) pista.lampadas.push({ nome: n, pos: zDe(o), ...o.userData, tubo: null });
    else if (n.startsWith('pingo_')) pista.pingos.push({ pos: zDe(o), intervalo: o.userData.intervalo_s });
    else if (n.startsWith('vapor_')) pista.vapores.push({ nome: n, pos: zDe(o), origem: o.userData.origem });
    else if (n.startsWith('raio_')) pista.raios.push({ nome: n, pos: zDe(o), ...o.userData });
    else if (n.startsWith('pista_')) pista.trechos.push({ nome: n, grupo: o, z0: o.position.z, z1: o.position.z + o.userData.comprimento });
  }
  // portas abertas não trazem colisão: caixas invisíveis medidas no arquivo
  for (const [z0, z1] of [[6.6, 7.6], [26.6, 27.6], [66.6, 67.6], [96.6, 97.6]]) {
    pista.colisoes.push({ nome: 'col_porta_aberta', x0: 1.81, x1: 2.53, y0: 0, y1: 2.2, z0, z1 });
  }

  for (const t of pista.trechos) prepararTrecho(t, pista);
  casarTubos(pista);
  pista.trechos.sort((a, b) => a.z0 - b.z0);
  return pista;
}

function prepararTrecho(t, pista) {
  const { malhas, remover } = juntarFixas(t.grupo, pista.materiais);
  // guarda as peças que se mexem com a posição de mundo antes de limpar o trecho
  const novo = new THREE.Group(); novo.name = t.nome;
  t.grupo.parent.add(novo);
  const soltas = [];
  t.grupo.traverse((o) => { if (SOLTAS.test(o.name) && !soltas.some((s) => ehFilho(o, s))) soltas.push(o); });
  for (const o of soltas) novo.attach(o);
  malhas.forEach((m) => { novo.add(m); m.updateMatrix(); });
  t.grupo.removeFromParent();
  remover.forEach((o) => { if (!ehFilho(o, novo)) o.geometry.dispose(); });
  t.grupo = novo;

  novo.traverse((o) => {
    const n = o.name;
    if (n.endsWith('_folha')) {
      const giro = o.rotation.y;
      pista.portas.push({ o, z: zDe(o).z, x: zDe(o).x, giro, aberta: Math.abs(o.quaternion.y) > 0.1, mola: new Mola(60, 5), alvo: 0 });
      o.castShadow = o.receiveShadow = true;
    } else if (n.endsWith('_correr')) {
      pista.grades.push({ o, z: zDe(o).z, x: zDe(o).x, x0: o.position.x, corre: o.userData.corre_metros, t: 0, alvo: 0 });
      o.castShadow = o.receiveShadow = true;
    } else if (/_poca_/.test(n) && o.isMesh) {
      const c = new THREE.Box3().setFromObject(o);
      o.layers.set(CAMADA_FORA_DO_ESPELHO); o.renderOrder = 2; o.receiveShadow = true;
      pista.pocas.push({ o, x0: c.min.x, x1: c.max.x, z0: c.min.z, z1: c.max.z, corredor: c.min.z < 129 });
    } else if (/_luminaria(_\d)?$/.test(n)) {
      pista.luminarias.push({ o, z: zDe(o).z, torta: Math.abs(o.children[0]?.rotation.z || 0) > 0.01, mola: new Mola(14, 0.5, 0.12) });
      o.receiveShadow = true; o.traverse((k) => { k.castShadow = false; }); // a luz sai logo abaixo dela: faria uma mancha preta no teto
    } else if (n.endsWith('_placa_resultado')) {
      pista.placa = { o, mola: new Mola(38, 1.7), giro: o.rotation.z };
      o.castShadow = true;
    } else if (n.endsWith('_placa_resultado_tela')) pista.placaTela = o;
    else if (/_bolha_/.test(n)) { pista.bolhas.push({ o, y: o.position.y, fase: Math.random() * 6 }); o.renderOrder = 4; }
    else if (o.isMesh && /_toalha_\d/.test(n)) o.castShadow = o.receiveShadow = true;
  });
}

const ehFilho = (o, pai) => { while (o) { if (o === pai) return true; o = o.parent; } return false; };

/** Cada tubo aceso ganha o próprio brilho, para piscar sozinho. */
function casarTubos(pista) {
  const tubos = [];
  pista.raiz.traverse((o) => { if (o.isMesh && o.name.endsWith('_tubo') && o.material.name === 'tubo') tubos.push(o); });
  for (const t of tubos) {
    const p = zDe(t);
    let melhor = null, d = 1e9;
    for (const l of pista.lampadas) { const q = l.pos.distanceTo(p); if (q < d) { d = q; melhor = l; } }
    t.material = t.material.clone();
    t.material.userData.base = t.material.emissiveIntensity * (t.userData.fator ? 0.6 : 1);
    t.castShadow = false;
    if (melhor && d < 1) melhor.tubo = t;
  }
}

/** Mostra só os trechos à vista. Barato: 15 grupos. */
export function mostrarTrechos(pista, zCam, olhandoParaTras) {
  for (const t of pista.trechos) {
    const naFrente = t.z1 > zCam - 14, longe = t.z0 > zCam + 92, banheiro = t.nome === 'pista_banheiro';
    t.grupo.visible = olhandoParaTras ? t.z0 < zCam + 12 && t.z1 > zCam - 75 : naFrente && (!longe || banheiro);
  }
}

/** Portas, grades, luminárias tortas e placa: tudo por mola ou deslize. */
export function animarPista(pista, dt) {
  for (const p of pista.portas) {
    if (p.alvo === p.mola.x && Math.abs(p.mola.v) < 1e-4) continue;
    p.mola.passo(dt, p.alvo);
    p.o.rotation.y = p.giro + p.mola.x;
  }
  for (const g of pista.grades) {
    if (Math.abs(g.t - g.alvo) < 1e-4) continue;
    g.t += Math.sign(g.alvo - g.t) * Math.min(Math.abs(g.alvo - g.t), dt / 0.55);
    g.o.position.x = g.x0 + (g.corre - g.x0 * 0) * g.t * 0.62;
  }
  for (const l of pista.luminarias) {
    if (!l.torta && Math.abs(l.mola.v) + Math.abs(l.mola.x) < 1e-4) continue;
    if (l.torta && Math.random() < dt * 0.25) l.mola.empurrar((Math.random() - 0.5) * 0.12);
    l.o.rotation.z = l.mola.passo(dt);
  }
  if (pista.placa) pista.placa.o.rotation.z = pista.placa.giro + pista.placa.mola.passo(dt);
}

/** Susto: uma folha de porta bate ou uma grade corre, sem fechar o caminho. */
export function assustar(pista, sorteio, zJogador) {
  const perto = (o) => o.z > zJogador + 7 && o.z < zJogador + 16;
  const portas = pista.portas.filter((p) => perto(p) && !p.aberta), grades = pista.grades.filter(perto);
  const lista = [...portas.map((p) => ({ porta: p })), ...grades.map((g) => ({ grade: g }))];
  if (!lista.length) return null;
  const e = sorteio.um(lista);
  if (e.porta) { e.porta.alvo = -14 * RAD; e.porta.mola.empurrar(-5); return { tipo: 'porta', x: e.porta.x, z: e.porta.z, alvo: e.porta }; }
  e.grade.alvo = e.grade.alvo ? 0 : 1;
  return { tipo: 'grade', x: e.grade.x, z: e.grade.z, alvo: e.grade };
}

export function arrumarPista(pista) {
  for (const p of pista.portas) { p.alvo = 0; p.mola.zerar(); p.o.rotation.y = p.giro; }
  for (const g of pista.grades) { g.alvo = 0; g.t = 0; g.o.position.x = g.x0; }
  pista.placa?.mola.zerar();
}

export function naPoca(pocas, x, z) {
  for (const p of pocas) if (z > p.z0 && z < p.z1 && x > p.x0 && x < p.x1) return p;
  return null;
}
