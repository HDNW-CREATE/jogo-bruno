// Roda muitas corridas só com a simulação e mostra a taxa de chegada do piloto.
// Uso: node scripts/calibrar.mjs [corridas] [indice do modo]
import { readFileSync } from 'node:fs';
import { Corrida } from '../src/corrida.js';
import { Piloto } from '../src/piloto.js';
import { MODOS, CORRIDA } from '../src/config.js';

export function lerMapa() {
  const b = readFileSync(new URL('../public/modelos/pista_completa.glb', import.meta.url));
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
  const m = { vagas: {}, colisoes: [], pocas: [], chegada: 0 };
  for (const n of j.nodes) {
    const t = n.translation || [0, 0, 0];
    if (n.name.startsWith('largada_')) m.vagas[+n.name.slice(-2)] = { x: t[0], z: t[2] };
    if (n.name === 'chegada') m.chegada = t[2];
    if (n.name.startsWith('col_')) {
      const a = j.accessors[j.meshes[n.mesh].primitives[0].attributes.POSITION];
      m.colisoes.push({ nome: n.name, x0: t[0] + a.min[0], x1: t[0] + a.max[0], z0: t[2] + a.min[2], z1: t[2] + a.max[2] });
    }
  }
  for (const [z0, z1] of [[6.6, 7.6], [26.6, 27.6], [66.6, 67.6], [96.6, 97.6]]) m.colisoes.push({ nome: 'col_porta_aberta', x0: 1.81, x1: 2.53, z0, z1 });
  for (const [z0, z1, x0, x1] of [[14.3, 15.6, -0.84, 1.07], [36, 37.6, -2.24, 0.65], [54.3, 55.6, -1.09, 0.82], [86, 87.6, -2.24, 0.65], [104.3, 105.6, -0.84, 1.07], [126, 127.6, -2.24, 0.65]]) m.pocas.push({ z0, z1, x0, x1 });
  return m;
}

export function correr(mapa, modo, semente, piloto, vigiar) {
  const c = new Corrida(mapa, modo, semente);
  let t = 0; const ev = {};
  while (!c.fim && t < 120) {
    c.passo(CORRIDA.passo, piloto.pilotar(c, CORRIDA.passo)); t += CORRIDA.passo;
    for (const e of c.eventos) ev[e.tipo] = (ev[e.tipo] || 0) + 1;
    c.eventos.length = 0; vigiar?.(c);
  }
  return { fim: c.fim, tempo: c.tempo, dist: c.distancia, pos: c.posicao, real: t, ev, c };
}

if (process.argv[1]?.endsWith('calibrar.mjs')) {
  const n = +(process.argv[2] || 200), modo = MODOS[+(process.argv[3] || 0)], mapa = lerMapa();
  const testar = (nome, criar) => {
    const r = []; for (let i = 0; i < n; i++) r.push(correr(mapa, modo, 1000 + i * 7919, criar()));
    const ok = r.filter((x) => x.fim === 'chegou'), med = (l, f) => l.length ? (l.reduce((s, x) => s + f(x), 0) / l.length).toFixed(2) : '-';
    const ev = {}; r.forEach((x) => Object.entries(x.ev).forEach(([k, v]) => { ev[k] = +((ev[k] || 0) + v / n).toFixed(3); }));
    console.log(`${nome}: chegou ${(100 * ok.length / n).toFixed(1)}% | queda ${r.filter((x) => x.fim === 'queda').length} captura ${r.filter((x) => x.fim === 'captura').length} | tempo ${med(ok, (x) => x.tempo)} s, posição ${med(ok, (x) => x.pos)} | quem perde faz ${med(r.filter((x) => x.fim !== 'chegou'), (x) => x.dist)} m`);
    console.log('   por corrida:', JSON.stringify(ev));
  };
  console.log(`modo ${modo.nome}, ${n} corridas`);
  testar('sem mexer      ', () => ({ pilotar: () => ({ lateral: 0, olhar: false, toque: false }) }));
  testar('só equilibrando', () => new Piloto({ ultrapassa: false }));
  testar('piloto completo', () => new Piloto());
}
