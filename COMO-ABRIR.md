# Bruno, o Terror do Chuveiro: como abrir

## Só jogar
Dê dois cliques em **`JOGAR.html`**. O jogo inteiro está nesse arquivo e funciona sem internet, no Chrome, Edge, Firefox ou Safari. O som começa depois do primeiro clique.

| | Computador | Celular |
|---|---|---|
| Ir para os lados | mouse, `A` `D` ou setas | arraste o dedo na metade de baixo |
| Olhar para trás | segure espaço ou o botão direito | segure o botão com o olho |
| Recomeçar | `R` ou `Enter` | botão DE NOVO |
| Pausar | `Esc` | botão de pausa |

Quando você vai para um lado, o sabonete escorrega para o outro. Olhar para trás afasta o Bruno, mas balança o sabonete na volta.

## Abrir o código
Precisa do [Node.js](https://nodejs.org) 22 ou mais novo. Na pasta do projeto:

```bash
npm install
```

```bash
npm run dev
```

Abra o endereço que aparecer. Para refazer o arquivo único depois de mudar algo:

```bash
npm run juntar
```

## Publicar
Envie o conteúdo da pasta `dist/` para qualquer hospedagem de site estático. Para gerar de novo: `npm run build`. No celular, jogue pelo endereço publicado, porque abrir o `JOGAR.html` direto dos arquivos nem sempre funciona nele.

Pelo GitHub Pages: rode `npm run publicar`, que atualiza o `JOGAR.html` e a pasta `docs/`, e envie as mudanças. No repositório, em **Settings > Pages**, escolha **Deploy from a branch**, a branch do jogo e a pasta **/docs**. Só precisa escolher uma vez.

## Onde mudar as coisas
Tudo em **`src/config.js`**, com comentário em cada número:

| O que | Onde |
|---|---|
| Título (aba e tela inicial) | `TITULO` |
| Nome de quem persegue (avisos e tela de derrota) | `NOME_PERSEGUIDOR` |
| Quem corre e quantos são (de 2 a 12) | `LARGADA` |
| Nomes, velocidades e jeito dos presos | `PRESOS` |
| Sua velocidade | `CORRIDA.velNormal`, `velEstavel`, `velPerigo` |
| Força dos rivais | `RIVAIS.ritmo` e `impulso` (maior = mais difícil passar) |
| Dificuldade do sabonete | `SABONETE.FUGA` e `TREMOR` (menor = mais fácil), `ATRITO` (maior = mais fácil) |
| Rapidez do Bruno | `BRUNO.chega` e `chegaExtra`; `recua` é quanto cada olhada o afasta |
| Modos | `MODOS` |
| Ligar e desligar efeitos | `EFEITOS` |

Depois de mexer na dificuldade, este comando joga 200 corridas sozinho e mostra quantas chegam ao fim:

```bash
node scripts/calibrar.mjs 200
```
