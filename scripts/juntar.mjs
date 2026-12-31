// Gera JOGAR.html: o jogo inteiro num arquivo só, que abre com dois cliques e sem internet.
// O código vai num <script> comum (módulo não roda em file://) e cada GLB vai em base64
// num <script type="text/plain" id="glb-nome">, que carregar.js lê em vez de usar a rede.
import { build } from 'vite';
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DE_FORA } from '../src/config.js';

const raiz = fileURLToPath(new URL('../', import.meta.url));

// Mesmo código do dist/, mas num bloco único em vez de módulo.
const r = await build({
  root: raiz, logLevel: 'warn',
  build: { write: false, copyPublicDir: false, modulePreload: false, rollupOptions: { output: { format: 'iife' } } },
});
const saida = (Array.isArray(r) ? r[0] : r).output;
const js = saida.filter((a) => a.type === 'chunk').map((a) => a.code);
const css = saida.filter((a) => a.fileName.endsWith('.css')).map((a) => String(a.source)).join('\n');
const sobrou = saida.filter((a) => a.type === 'asset' && !/\.(css|html)$/.test(a.fileName));
if (js.length !== 1) throw new Error(`esperava um bloco de código, vieram ${js.length}`);
if (sobrou.length) throw new Error(`ficou arquivo de fora: ${sobrou.map((a) => a.fileName).join(', ')}`);

const modelos = readdirSync(`${raiz}public/modelos`).filter((n) => n.endsWith('.glb') && !DE_FORA.includes(n.slice(0, -4))).sort()
  .map((n) => `<script type="text/plain" id="glb-${n.slice(0, -4)}">${readFileSync(`${raiz}public/modelos/${n}`).toString('base64')}</script>`);

// Dentro de um <script>, estas sequências fechariam a etiqueta antes da hora.
const seguro = js[0].replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const pagina = readFileSync(`${raiz}index.html`, 'utf8')
  .replace('</head>', () => `<style>\n${css}\n</style>\n</head>`)
  .replace(/<script type="module"[^>]*><\/script>/, () => `${modelos.join('\n')}\n<script>\n${seguro}\n</script>`);

writeFileSync(`${raiz}JOGAR.html`, pagina);
console.log(`JOGAR.html pronto: ${(statSync(`${raiz}JOGAR.html`).size / 1048576).toFixed(1)} MB, ${modelos.length} modelos dentro`);
