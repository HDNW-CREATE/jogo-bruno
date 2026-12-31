// Carrega os GLB. Funciona de dois jeitos:
//  - pela rede, a partir de public/modelos (npm run dev, dist/)
//  - embutidos em base64 na própria página (JOGAR.html, sem servidor)
import { TextureLoader } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DE_FORA } from './config.js';

const TAMANHOS = { // bytes, só para a barra ter porcentagem real antes de cada resposta chegar
  pista_completa: 5320872, cela: 3631144, teco: 1091716, duda: 1040084, ramon: 1003020, caroco: 1025912, pipoca: 1148504,
  tonho: 1059736, ferrugem: 1158416, jamal: 1018968, bigode: 1041308, nino: 1100024, seu_ari: 1246008, kenji: 1040084,
  fiscal: 1308028, bracos: 919736, sabonete: 623356, animacoes: 277196,
};
const PRIMEIROS = ['pista_completa', 'teco', 'bracos', 'sabonete'];

function base64ParaBuffer(texto) {
  const bin = atob(texto.replace(/\s+/g, ''));
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return b.buffer;
}

/**
 * Alguns sites que hospedam o jogo proíbem fetch() de endereços blob:, que é como o GLTFLoader
 * lê as texturas de dentro do GLB. Nesse caso, as mesmas texturas são lidas como imagem comum.
 */
async function prepararTexturas(loader) {
  const url = URL.createObjectURL(new Blob(['ok']));
  try { await fetch(url); } catch { loader.register((parser) => { parser.textureLoader = new TextureLoader(parser.options.manager); return { name: 'texturas_como_imagem' }; }); }
  URL.revokeObjectURL(url);
}

async function baixar(nome, aoAndar) {
  const embutido = document.getElementById('glb-' + nome);
  if (embutido) {
    const b = base64ParaBuffer(embutido.textContent);
    embutido.remove(); // devolve a memória do texto
    aoAndar(b.byteLength);
    return b;
  }
  const r = await fetch(`${import.meta.env.BASE_URL}modelos/${nome}.glb`);
  if (!r.ok) throw new Error(`não achei modelos/${nome}.glb (resposta ${r.status})`);
  if (!r.body) { const b = await r.arrayBuffer(); aoAndar(b.byteLength); return b; }
  const leitor = r.body.getReader(), partes = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(value); total += value.length; aoAndar(total);
  }
  const b = new Uint8Array(total);
  let p = 0;
  for (const x of partes) { b.set(x, p); p += x.length; }
  return b.buffer;
}

/** Carrega tudo e devolve { nome: gltf }. aoProgredir recebe de 0 a 1. */
export async function carregarModelos(aoProgredir) {
  const nomes = Object.keys(TAMANHOS).filter((n) => !DE_FORA.includes(n)), loader = new GLTFLoader(), saida = {}, andou = {}, pronto = {};
  const soma = nomes.reduce((s, n) => s + TAMANHOS[n], 0);
  const avisar = () => {
    let v = 0;
    // baixar vale 80%, abrir o modelo e as texturas vale 20%
    for (const n of nomes) v += TAMANHOS[n] * (0.8 * Math.min(1, (andou[n] || 0) / TAMANHOS[n]) + (pronto[n] ? 0.2 : 0));
    aoProgredir(v / soma);
  };
  const um = async (nome) => {
    try {
      const b = await baixar(nome, (n) => { andou[nome] = n; avisar(); });
      saida[nome] = await loader.parseAsync(b, '');
      pronto[nome] = true; avisar();
      await new Promise((r) => setTimeout(r, 0)); // deixa a barra desenhar
    } catch (e) {
      throw new Error(`O modelo "${nome}.glb" não carregou: ${e.message || e}`);
    }
  };
  await prepararTexturas(loader);
  await Promise.all(PRIMEIROS.map(um));
  await Promise.all(nomes.filter((n) => !PRIMEIROS.includes(n)).map(um));
  return saida;
}
