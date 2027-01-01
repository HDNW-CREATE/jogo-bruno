// ============================================================================
//  CONFIGURAÇÃO DO JOGO
//  Todos os números que valem a pena ajustar moram aqui.
//  Medidas em metros, tempos em segundos, ângulos em graus.
// ============================================================================

/** Nome do jogo: aba do navegador e tela inicial. */
export const TITULO = 'Bruno, o Molestador';

/** Nome curto do perseguidor, usado nos avisos e na tela de derrota. */
export const NOME_PERSEGUIDOR = 'Bruno';

// ---------------------------------------------------------------- corredores
/**
 * Quem corre, na ordem das vagas. As 4 primeiras são a fileira da frente
 * (da direita para a esquerda da tela); cabem até 12, em três fileiras de 4.
 * Troque por qualquer id de PRESOS. O 'teco' é você: precisa estar na lista.
 */
export const LARGADA = ['duda', 'teco', 'ramon', 'pipoca'];

// Todos os presos do jogo. vel: velocidade média (m/s)
// jeito: características lidas por rivais.js
// Para trocar um nome, mude só o "nome". O "id" é o arquivo do modelo 3D
// (public/modelos/id.glb) e o que a LARGADA usa: se mudar, o jogo não abre.
export const PRESOS = [
  { id: 'duda',     nome: 'Ronaldo',         vel: 3.55, cor: '#3f7fd0', raio: 0.42, jeito: { desvio: 0.35, massa: 1.6 } },
  { id: 'kenji',    nome: 'Pedro Lucio',     vel: 3.95, cor: '#f2f2f2', cor2: '#1b1b1b', raio: 0.34, jeito: { desvio: 0.8 } },
  { id: 'ramon',    nome: 'João victor',     vel: 3.80, cor: '#8a4fc0', raio: 0.34, jeito: { desvio: 0.9, massa: 2.4 } },
  { id: 'pipoca',   nome: 'Neguin',          vel: 3.70, cor: '#b6e23a', raio: 0.34, jeito: { desvio: 1.2, inquieto: true } },
  { id: 'nino',     nome: 'JulioDOANUS',     vel: 3.75, cor: '#3fae5a', raio: 0.34, jeito: { desvio: 1.3, miudo: true, massa: 0.7 } },
  { id: 'caroco',   nome: 'Boinardo',        vel: 3.65, cor: '#35c9c0', raio: 0.34, jeito: { desvio: 1, fecha: true } },
  { id: 'jamal',    nome: 'Davi Molestitos', vel: 3.90, cor: '#f0cf3a', raio: 0.34, jeito: { desvio: 1, arranque: true } },
  { id: 'ferrugem', nome: 'Jamal',           vel: 3.45, cor: '#ee8a34', raio: 0.42, jeito: { desvio: 0.7, massa: 1.8, escorrega: true } },
  { id: 'seu_ari',  nome: 'igor',            vel: 3.40, cor: '#d8433a', raio: 0.34, jeito: { desvio: 0.8, firme: true } },
  { id: 'teco',     nome: 'Teco',     vel: 4.15, cor: '#ffffff', raio: 0.34, eu: true, jeito: {} },
  { id: 'bigode',   nome: 'Bigode',   vel: 3.60, cor: '#9a6a43', raio: 0.34, jeito: { desvio: 0.9, empurra: true, massa: 1.3 } },
  { id: 'tonho',    nome: 'Tonho',    vel: 3.50, cor: '#f29bbd', raio: 0.34, jeito: { desvio: 1 } },
];

// Só quem está na largada. vaga: objeto largada_NN do cenário
export const CORREDORES = LARGADA.map((id, i) => ({ ...PRESOS.find((p) => p.id === id), vaga: i + 1 }));

/** Presos que não correm: os modelos deles nem são carregados. */
export const DE_FORA = PRESOS.map((p) => p.id).filter((id) => !LARGADA.includes(id));

// ------------------------------------------------------------------- corrida
export const CORRIDA = {
  passo: 1 / 120,             // passo fixo da física
  chegadaZ: 130.75,           // conferido com o ponto "chegada" do cenário
  velNormal: 4.15,
  velEstavel: 4.35,           // sabonete no meio por tempoEstavel
  velPerigo: 3.70,            // sabonete perto da borda
  tempoEstavel: 2.0,
  meioDaMao: 0.35,            // fração da borda que conta como "no meio"
  largadaSuave: 0.9,          // tempo até pegar a velocidade
  latMax: 2.2,                // velocidade lateral máxima
  latAcel: 9.0,               // aceleração lateral
  xMin: -1.65, xMax: 1.45,    // +X fica à ESQUERDA da tela
  zonaMorta: 0.04,            // mouse: 4% do centro
  raio: 0.34,
  esbarraoVel: 0.88,          // perco 12% da velocidade...
  esbarraoTempo: 0.5,         // ...por meio segundo
};

// ------------------------------------------------------------------ sabonete
export const SABONETE = {
  FUGA: 1.6,                  // quanto maior, mais depressa ele foge do centro
  ATRITO: 1.6,                // quanto maior, mais ele segura
  INERCIA: 0.11,              // quanto meu movimento lateral o empurra
  TREMOR: 0.05,               // vontade própria do sabonete
  BORDA: 0.105,               // passou daqui, caiu
  tremorInicio: 0.45,         // força do tremor no começo (0 a 1)
  tremorCheio: 22,            // segundos até o tremor chegar ao máximo
  carencia: 1.5,              // segundos sem tremor na largada
  ruidoFreq: 1.3,             // mudanças de direção por segundo do tremor
  aviso: 0.70,                // fração da borda que liga o aviso de perigo
  atritoMolhado: 0.5,         // em cima de poça o atrito cai para isto
  tempoMolhado: 0.6,
  empurrao: { corredorMin: 0.096, corredorMax: 0.132, parede: 0.06, poca: 0.03, olhada: 0.036 },
  // frente e trás (movimento menor)
  z: { mola: 9, freio: 4.2, passada: 4.0, freada: 0.16, frente: 0.062, tras: -0.046 },
};

// Queda do sabonete no mundo
export const QUEDA = {
  gravidade: 9.8, quique: 0.35, atritoChao: 0.55,
  camLenta: 1.2,              // segunda chance: duração da câmera lenta
  camLentaRitmo: 0.16,
  janela: [0.35, 0.95],       // instante certo do toque para salvar
  tVirar: 1.0, tVirado: 1.5, tCorte: 2.8, tTela: 3.2,
};

// ------------------------------------------------------------ olhar para trás
export const OLHADA = {
  girar: 0.5,                 // ida e volta
  minimo: 0.6, maximo: 1.1,   // tempo encarando o Bruno
  ritmoGiro: 0.4,             // o mundo corre a 40% durante os giros
  cabecaGraus: 14, cabecaTempo: 1.0,
  velVolta: 0.70, recupera: 0.8,
  recarga: 2.5,
};

// --------------------------------------------------------------------- Bruno
export const BRUNO = {
  distInicial: 12, distMax: 12,
  chega: 0.95, chegaExtra: 0.30, chegaTempo: 33,   // m/s que ele ganha de mim
  recua: 7.5,                 // cada olhada completa o afasta
  captura: 1.1,
  perto: 7, pertinho: 4,      // limiares de respiração/luz e de coração
  maxBanhos: 3,               // quantos rivais ele tira por corrida
};

// -------------------------------------------------------------------- rivais
// ritmo, impulso e tombos estão acertados para 4 na largada, com você na fileira
// da frente. Para voltar aos 12: ritmo 1, impulso 0.16, tombosMin 2, tombosMax 4.
export const RIVAIS = {
  ritmo: 1.08,                // multiplica a velocidade de todos eles
  variacao: 0.06,            // variação lenta de velocidade
  elastico: 0.04,             // ajuste discreto para sempre ter alguém por perto
  visao: 4.0,                 // enxergam 4 m à frente
  latMax: 1.35, latAcel: 5.5,
  tombosMin: 0, tombosMax: 2,
  arranqueMetros: 30, arranque: 1.09,   // Jamal
  impulso: 0.30, impulsoTempo: 5,      // largada forte: o pelotão abre antes de eu chegar nele
  gentileza: 1.6,             // quanto abrem espaço para quem vem atrás (0 = nada)
  xMin: -1.68, xMax: 1.68,
};

// --------------------------------------------------------------------- modos
export const MODOS = [
  { id: 'um_tombo', nome: 'Um tombo só',     desc: 'Caiu, acabou.',                 chances: 0 },
  { id: 'segunda',  nome: 'Segunda chance',  desc: 'Toque na hora certa e salve.',  chances: 1 },
  { id: 'escuro',   nome: 'Escuridão',       desc: 'Menos luz, Bruno mais rápido.', chances: 0, escuro: true, bruno: 1.15 },
];

// --------------------------------------------------------------------- cenas
export const CENAS = {
  contagem: { cam: [0.3, 1.6, 0.9], alvo: [0.1, 1.2, -6], fov: 62, voo: 0.8, primeira: 5, seguintes: 3 },
  derrota: {
    cam: [-0.05, 1.6, 0.12], alvo: [-0.1, 1.0, 3], alvoEmPe: [-0.24, 0.95, 3], fovDeitado: 62, fovEmPe: 66,
    bruno: { pos: [0.12, 0, 2.75], giro: 190 }, teco: { pos: [-0.5, 0, 1.75], giro: 180 },
  },
  vitoria: {
    cam: [-2.05, 1.6, 133.9], alvo: [-2.12, 1.75, 138], alvoEmPe: [-2.27, 1.55, 138], fov: 52,
    teco: { pos: [-2.5, 0, 136.75], giro: 180 },
  },
};

// -------------------------------------------------------------------- câmera
export const CAMERA = {
  altura: 1.62, fovDeitado: 62, fovEmPe: 70, fovExtra: 5,
  balancoY: 0.022, giroPassada: 0.6, inclina: 2.6,
  pescoco: -2.0,              // olhar um pouco para baixo
  mola: { rigidez: 210, freio: 19 },
};

// ---------------------------------------------------------------------- mãos
export const MAOS = {
  posDeitado: [0, 0, 0], posEmPe: [0, -0.03, -0.12],
  sobe: 0.008,                // folga entre sabonete e palma
};

// ----------------------------------------------------------------------- luz
export const LUZ = {
  exposicao: 1.1,
  fundo: 0x050807,
  neblina: { cor: 0x0a1210, clara: 0.02, escura: 0.03 },
  hemisferio: { ceu: 0xcfe8d8, chao: 0x1a2a22, forca: 0.95, forcaEscuro: 0.5 },
  corredor: 9, banheiro: 5, vitoria: 2.2, cela: 5,   // multiplicadores
  alcance: 14, queda: 2, abaixo: 0.24,
  conjunto: 6,                // PointLight no total, nunca muda
  maos: { cor: 0xf2fff6, forca: 0.35, alcance: 1.6, pos: [0, 0.25, 0.05] },
  ambiente: 0.9,
  escuroDe: 34, escuroAte: 122,   // trecho escuro do corredor
};

// ------------------------------------------------------- efeitos (liga/desliga)
export const EFEITOS = {
  sombras: true,
  reflexo: true,        // 9.3 reflexo planar no chão molhado
  oclusao: true,        // 9.4 oclusão de ambiente
  sombraPe: true,       // 9.4 sombra de contato dos pés
  cones: true,          // 9.5 cone de luz e poeira
  neblinaChao: true,    // 9.5 neblina rala no chão
  portal: true,         // 9.5 luz e vapor do portal
  raios: true,          // 9.5 raios de luz
  particulas: true,     // 9.6
  molas: true,          // 9.7
  desfoque: true,       // 9.8
  brilho: true,         // 9.9 bloom
  cinema: true,         // 9.9 cor, vinheta e grão
};

// Forças dos efeitos
export const FORCAS = {
  reflexoEscala: 0.4, reflexoPoca: 0.9, reflexoPiso: 0.55,
  oclusaoRaio: 0.55, oclusao: 0.85,
  desfoque: 0.55, desfoqueGiro: 1.0,
  brilho: 0.24, vinheta: 0.18, grao: 0.018,
};

// ----------------------------------------------------------------- qualidade
export const QUALIDADE = [
  { nome: 'Baixa', dpr: 1.0, msaa: 0, sombras: 1, mapaSombra: 256,  reflexo: false, raios: false, oclusao: false, desfoque: false, neblinaChao: false, particulas: 220 },
  { nome: 'Média', dpr: 1.4, msaa: 0, sombras: 1, mapaSombra: 512,  reflexo: false, raios: true,  oclusao: true,  desfoque: true,  neblinaChao: true,  particulas: 420 },
  { nome: 'Alta',  dpr: 2.0, msaa: 4, sombras: 2, mapaSombra: 512,  reflexo: true,  raios: true,  oclusao: true,  desfoque: true,  neblinaChao: true,  particulas: 600 },
];
export const DPR_MAX_CELULAR = 1.6;
