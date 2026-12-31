// Interface em HTML por cima do canvas.
import * as THREE from 'three';
import { TITULO, NOME_PERSEGUIDOR, CORREDORES, MODOS, OLHADA, QUALIDADE } from './config.js';
import { formatarTempo, formatarCurto, limitar } from './util.js';

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const ICONE = {
  pausa: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  som: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/><path class="ondas" d="M15.5 9.2a4 4 0 0 1 0 5.6M18.3 6.6a8 8 0 0 1 0 10.8"/></svg>',
  mudo: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
  chuveiro: '<svg class="chuveiro" viewBox="0 0 24 26" fill="none" stroke="#ece8d2" stroke-width="2" stroke-linecap="round"><path d="M3 24V6a4 4 0 0 1 8 0v2M6 13a5.5 5.5 0 0 1 11 0zM8 17v2M11.5 17v4M15 17v2"/></svg>',
  olho: '<svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="37" fill="none" stroke="rgba(236,232,210,.22)" stroke-width="5"/><circle class="anel" cx="42" cy="42" r="37" fill="none" stroke="#ece8d2" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="100" transform="rotate(-90 42 42)"/><path d="M20 42c7-11 14-15 22-15s15 4 22 15c-7 11-14 15-22 15s-15-4-22-15z" fill="none" stroke="#ece8d2" stroke-width="4"/><circle cx="42" cy="42" r="7" fill="#ece8d2"/></svg>',
};

export class Hud {
  constructor(raiz, acoes) {
    this.r = raiz; this.acoes = acoes; document.title = TITULO;
    const toque = matchMedia('(pointer: coarse)').matches;
    raiz.innerHTML = '';
    const [t1, ...t2] = TITULO.split(',');
    const partes = {
      nomes: '<div class="nomes" aria-hidden="true"></div>',
      topo: `<div class="topo" aria-hidden="true"><div class="trilho"></div>${ICONE.chuveiro}</div>`,
      canto: `<div class="canto"><div class="posicao placa"><b>${CORREDORES.length}</b><small>/${CORREDORES.length}</small></div><div class="tempo">0:00.00</div></div>`,
      botoes: `<div class="botoes"><button class="redondo pausar" aria-label="Pausar">${ICONE.pausa}</button><button class="redondo mudo" aria-label="Som">${ICONE.som}</button></div>`,
      olho: `<button class="olho pronto" aria-label="Olhar para trás">${ICONE.olho}<kbd>espaço</kbd></button>`,
      avisos: '<div class="avisos" role="status"></div>',
      contagem: '<div class="contagem placa"></div>',
      dica: '<div class="dica"></div>',
      salvar: '<div class="salvar placa oculto"><i></i><span>AGARRA!</span></div>',
      inicio: `<section class="tela inicio oculto"><h1 class="placa">${t1}${t2.length ? `,<em>${t2.join(',').trim()}</em>` : ''}</h1><div class="base"><div><p class="recorde"></p><div class="controles">${toque ? '<div><b>Arraste</b> para os lados</div><div><b>Segure o olho</b> para vigiar</div>' : '<div><b>Mouse</b> ou <b>A D</b> para os lados</div><div><b>Segure espaço</b> para olhar atrás</div>'}<div><b>Siga</b> o lado do sabonete</div></div></div><div class="acoes"><button class="pequeno modo"></button><button class="sabonete jogar">JOGAR</button></div></div></section>`,
      derrota: `<section class="tela derrota oculto"><h2 class="placa">${NOME_PERSEGUIDOR.toUpperCase()} TE PEGOU</h2><div class="base"><div class="marca placa"></div><div class="linha"><button class="sabonete denovo">DE NOVO</button></div><button class="pequeno modo"></button></div></section>`,
      vitoria: '<section class="tela vitoria oculto"><div class="base"><div class="ranking placa"></div><div class="linha"><button class="pequeno modo"></button><button class="sabonete denovo">DE NOVO</button></div></div></section>',
      pausa: '<section class="tela pausa oculto"><h2 class="placa">PAUSA</h2><button class="sabonete voltar">CONTINUAR</button><div class="linha"><button class="pequeno qualidade"></button><button class="pequeno recomecar">Recomeçar</button><button class="pequeno sair">Tela inicial</button></div></section>',
      carregar: '<section class="tela carregar"><div class="barra"><i></i></div><b class="placa">0%</b><p>Molhando o corredor</p></section>',
    };
    for (const k in partes) { this[k] = el(partes[k]); raiz.append(this[k]); }
    this.trilho = this.topo.querySelector('.trilho'); this.numero = this.canto.querySelector('b'); this.elTempo = this.canto.querySelector('.tempo');
    this.anel = this.olho.querySelector('.anel'); this.alvoSalvar = this.salvar.querySelector('i');
    this.criarCorredores(); this.ligarBotoes();
  }

  criarCorredores() {
    this.etiquetas = {}; this.bolas = {};
    for (const c of CORREDORES) {
      const cor = c.cor2 ? `repeating-linear-gradient(0deg, ${c.cor} 0 2px, ${c.cor2} 2px 4px)` : c.cor;
      const e = el(`<div${c.eu ? ' class="voce"' : ''}><i style="background:${cor}"></i><span>${c.eu ? 'VOCÊ' : c.nome}</span></div>`);
      e.style.opacity = 0; this.nomes.append(e); this.etiquetas[c.id] = { e, larg: 0, op: 0, x: 0, y: 0 };
      const b = el(`<div class="${c.eu ? 'eu' : 'bola'}"></div>`); if (!c.eu) b.style.background = cor;
      this.trilho.append(b); this.bolas[c.id] = b;
    }
  }

  ligarBotoes() {
    const a = this.acoes, clique = (sel, f) => this.r.querySelectorAll(sel).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); f(); b.blur(); }));
    clique('.jogar', a.jogar); clique('.denovo', a.denovo); clique('.modo', a.trocarModo); clique('.pausar', a.pausar); clique('.voltar', a.pausar);
    clique('.mudo', a.mudo); clique('.qualidade', a.trocarQualidade); clique('.sair', a.sair); clique('.recomecar', a.recomecar);
    this.olho.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.olho.setPointerCapture?.(e.pointerId); a.olhar(true); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) this.olho.addEventListener(n, () => a.olhar(false));
    this.r.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ------------------------------------------------------------------ telas
  mostrar(nome) {
    for (const t of ['inicio', 'derrota', 'vitoria']) this[t].classList.toggle('oculto', t !== nome);
    if (nome === 'inicio') { void this.inicio.offsetWidth; this.inicio.classList.add('vem'); } else this.inicio.classList.remove('vem');
    this.botoes.classList.toggle('sempre', nome === 'inicio' || nome === 'derrota' || nome === 'vitoria');
    this.botoes.querySelector('.pausar').classList.toggle('oculto', !!nome); this.botoes.classList.toggle('baixo', nome === 'derrota'); this.botoes.classList.toggle('alto', nome === 'inicio');
  }
  correndo(v) { this.r.classList.toggle('correndo', v); }
  mostrarPausa(v) { this.pausa.classList.toggle('oculto', !v); }
  progresso(p) {
    const i = this.carregar.querySelector('i'), k = 1 - p; // o sabonete gasta enquanto carrega
    i.style.width = `${12 + 88 * k}%`; i.style.height = `${34 + 66 * k}%`; this.carregar.querySelector('b').textContent = `${Math.round(p * 100)}%`;
  }
  carregou() { this.carregar.classList.add('sai'); setTimeout(() => this.carregar.remove(), 600); }
  erro(texto) {
    if (!this.carregar.isConnected) { this.r.append(this.carregar); this.carregar.classList.remove('sai'); }
    this.carregar.querySelector('.barra').classList.add('oculto'); this.carregar.querySelector('b').textContent = 'Deu defeito'; const p = this.carregar.querySelector('p'); p.textContent = texto; p.className = 'erro';
  }
  mostrarModo(modo, dados) {
    this.r.querySelectorAll('.modo').forEach((b) => { b.innerHTML = `TROCAR MODO<span>${modo.nome}: ${modo.desc}</span>`; });
    this.inicio.querySelector('.recorde').innerHTML = dados.melhor ? `Recorde <b class="placa">${formatarTempo(dados.melhor)}</b>` : 'Recorde <b class="placa">ainda nenhum</b>';
  }
  mostrarQualidade(n, auto) { this.r.querySelector('.qualidade').textContent = `Qualidade: ${QUALIDADE[n].nome}${auto ? ' (automática)' : ''}`; }
  mostrarMudo(v) { this.botoes.querySelector('.mudo').innerHTML = v ? ICONE.mudo : ICONE.som; }
  perdeu(dist, tempo) { this.derrota.querySelector('.marca').textContent = `${Math.floor(dist)} M · ${formatarCurto(tempo)}`; }
  ranking(pos, total, recorde) {
    const r = this.vitoria.querySelector('.ranking'); r.classList.remove('vem'); void r.offsetWidth;
    r.innerHTML = `${recorde ? '<span class="recordista">NOVO RECORDE</span><br>' : ''}RANKING ${pos}/${total}`; r.classList.add('vem');
  }
  limparRanking() { this.vitoria.querySelector('.ranking').classList.remove('vem'); }

  // ----------------------------------------------------------------- corrida
  contar(n) { const c = this.contagem; c.textContent = n || ''; c.classList.remove('bate'); if (n) { void c.offsetWidth; c.classList.add('bate'); } }
  avisar(texto) { const e = el(`<div>${texto}</div>`); this.avisos.append(e); setTimeout(() => e.remove(), 2200); while (this.avisos.children.length > 2) this.avisos.firstChild.remove(); }
  limparAvisos() { this.avisos.innerHTML = ''; this.dica.classList.remove('vem'); }
  dizer(texto) { if (texto) this.dica.innerHTML = texto; this.dica.classList.toggle('vem', !!texto); }
  rosto(url) { this.bolas.teco.style.backgroundImage = `url(${url})`; }

  atualizarCorrida(c, zInicio, chegada) {
    if (this._pos !== c.posicao) {
      const antes = this._pos; this._pos = c.posicao; this.numero.textContent = c.posicao; this.numero.className = '';
      if (antes) { void this.numero.offsetWidth; this.numero.className = c.posicao < antes ? 'ganhou' : 'perdeu'; }
    }
    const t = formatarTempo(c.tempo); if (t !== this._t) { this._t = t; this.elTempo.textContent = t; }
    const w = this.larguraTrilho || (this.larguraTrilho = this.trilho.clientWidth), f = (z) => limitar((z - zInicio) / (chegada - zInicio), 0, 1) * w;
    this.bolas.teco.style.transform = `translateX(${f(c.eu.z).toFixed(1)}px)`;
    for (const r of c.rivais.lista) { this.bolas[r.id].style.transform = `translateX(${f(r.z).toFixed(1)}px)`; this.bolas[r.id].classList.toggle('fora', r.fora); }
    const o = c.olhada, cheio = o.fase ? 0 : 1 - o.recarga / OLHADA.recarga;
    this.anel.style.strokeDashoffset = (100 * (1 - cheio)).toFixed(1); this.olho.classList.toggle('pronto', cheio >= 1); this.olho.classList.toggle('perigo', cheio >= 1 && c.bruno.dist < 5.2 && !o.fase);
    const s = c.salvar; this.salvar.classList.toggle('oculto', !s);
    if (s) { const k = 1.9 - s.t * 1.62; this.alvoSalvar.style.transform = `scale(${Math.max(0.2, k).toFixed(3)})`; this.salvar.classList.toggle('agora', s.t > 0.35 && s.t < 0.95); }
  }
  zerarCorrida() { this._pos = 0; this.numero.className = ''; }
  redimensionar(w, h) { this.w = w; this.h = h; this.larguraTrilho = 0; }

  /** Nomes por cima das cabeças, sem se sobrepor. lista: [{ id, pos: Vector3, dist, forcar }] */
  atualizarNomes(lista, camera, dt) {
    const v = this._v ??= new THREE.Vector3(), postos = this._postos ??= []; postos.length = 0;
    for (const id in this.etiquetas) this.etiquetas[id].alvo = 0;
    lista.sort((a, b) => a.dist - b.dist);
    for (const p of lista) {
      const e = this.etiquetas[p.id]; v.copy(p.pos).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.1) continue;
      if (!e.larg) { e.larg = e.e.offsetWidth; e.alt = e.e.offsetHeight; }
      const k = p.forcar ? limitar(3.4 / p.dist, 0.55, 1) : limitar(2.9 / p.dist, 0.42, 1.12), w = e.larg * k, h = e.alt * k;
      let x = (v.x * 0.5 + 0.5) * this.w - w / 2, y = (0.5 - v.y * 0.5) * this.h - h;
      x = limitar(x, 4, this.w - w - 4);
      for (let n = 0; n < 6; n++) { const b = postos.find((q) => x < q.x + q.w + 3 && x + w + 3 > q.x && y < q.y + q.h && y + h > q.y); if (!b) break; y = b.y - h - 1; }
      if (y < 58 && !p.forcar) continue;
      postos.push({ x, y, w, h });
      e.alvo = p.forcar ? 1 : p.dist < 1.2 ? 0 : limitar(1.25 - p.dist / 26, 0.22, 1); e.x = x; e.y = y; e.k = k;
    }
    for (const id in this.etiquetas) {
      const e = this.etiquetas[id]; e.op += (e.alvo - e.op) * Math.min(1, dt * 12); if (e.op < 0.02 && !e.alvo) { if (e.vis) { e.e.style.opacity = 0; e.vis = false; } continue; }
      e.vis = true; e.e.style.opacity = e.op.toFixed(2); e.e.style.transform = `translate(${e.x.toFixed(1)}px,${e.y.toFixed(1)}px) scale(${(e.k || 1).toFixed(3)})`;
    }
  }
  esconderNomes() { for (const id in this.etiquetas) { const e = this.etiquetas[id]; e.op = 0; e.alvo = 0; e.vis = false; e.e.style.opacity = 0; } }
}

/** Placa de resultado do próprio cenário: canvas 1120 x 496 no segundo canal de UV. */
export class PlacaResultado {
  constructor(malha) {
    this.canvas = document.createElement('canvas'); this.canvas.width = 1120; this.canvas.height = 496;
    this.t = new THREE.CanvasTexture(this.canvas); this.t.colorSpace = THREE.SRGBColorSpace; this.t.flipY = false; this.t.channel = 1; this.t.anisotropy = 4;
    malha.material = new THREE.MeshBasicMaterial({ map: this.t, toneMapped: false, fog: false }); this.escrever('GRANDE CORRIDA', 'DO SABONETE');
  }
  escrever(a, b) {
    const c = this.canvas.getContext('2d'), W = 1120, H = 496;
    c.fillStyle = '#17493a'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${i % 2 ? '10,30,24' : '60,110,90'},${Math.random() * 0.12})`; c.fillRect(Math.random() * W, Math.random() * H, 10 + Math.random() * 130, 2 + Math.random() * 7); }
    c.strokeStyle = '#ece8d2'; c.lineWidth = 9; c.strokeRect(26, 26, W - 52, H - 52);
    c.fillStyle = '#ece8d2'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const por = (txt, y, tam) => { c.font = `800 ${tam}px Placa, sans-serif`; const w = c.measureText(txt).width; if (w > W - 110) c.font = `800 ${Math.floor(tam * (W - 110) / w)}px Placa, sans-serif`; c.fillText(txt, W / 2, y); };
    por(a, 160, 186); por(b, 346, 186);
    c.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(23,73,58,${Math.random() * 0.5})`; c.fillRect(Math.random() * W, Math.random() * H, Math.random() * 5, Math.random() * 5); } c.globalCompositeOperation = 'source-over';
    this.t.needsUpdate = true;
  }
}

/** Título gigante da derrota: vira textura e entra na imagem atrás dos personagens. */
export class TituloGigante {
  constructor(texto) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = '800 400px Placa, sans-serif'; const m = g.measureText(texto), larg = m.width, alto = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    c.width = 2048; c.height = Math.ceil(2048 * (alto + 16) / (larg + 16)); const k = 2048 / (larg + 16); g.scale(k, k); g.font = '800 400px Placa, sans-serif'; g.fillStyle = '#fff'; g.fillText(texto, 8, 8 + m.actualBoundingBoxAscent);
    this.prop = c.height / c.width; this.t = new THREE.CanvasTexture(c); this.t.anisotropy = 4; this.caixa = new THREE.Vector4(); this.dx = 0; this.borra = 0;
  }
  /** t: tempo da cena. Entra com borrão horizontal em 0,4 s, quase saindo da tela. */
  animar(t, w, h) {
    this.frente = h > w ? 1 : 0;
    const emPe = h > w, larg = emPe ? 1.0 : 0.985, alto = Math.min(this.prop * larg * (w / h) * (emPe ? 2.3 : 1.06), 0.4), p = Math.min(1, t / 0.4), k = 1 - (1 - p) ** 3; this.caixa.set((1 - larg) / 2, 1 - (emPe ? 0.035 : 0.05) - alto, larg, alto); this.dx = -(1 - k) * 0.55; this.borra = (1 - k) * 0.35;
  }
}
export { MODOS };
