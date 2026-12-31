// Copia o jogo pronto (dist/) para docs/, a pasta que o GitHub Pages mostra como site.
import { cpSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../', import.meta.url));
// Só apaga o que este mesmo script cria; LEIA-ME.md e capa.jpg ficam.
for (const n of ['assets', 'modelos', 'index.html']) rmSync(`${raiz}docs/${n}`, { recursive: true, force: true });
cpSync(`${raiz}dist`, `${raiz}docs`, { recursive: true });
writeFileSync(`${raiz}docs/.nojekyll`, ''); // os arquivos já estão prontos: o GitHub não precisa processar nada
console.log('docs/ pronto para o GitHub Pages');
