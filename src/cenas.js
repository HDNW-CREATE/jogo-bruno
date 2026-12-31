// O maestro: cada cena do jogo é um estado com o próprio relógio.
//   inicio -> contagem -> corrida -> (queda -> derrota) ou (portal -> vitoria) -> contagem ...
import * as THREE from 'three';
import { CENAS as K, CORRIDA, CORREDORES, LUZ, FORCAS, EFEITOS, SABONETE, QUEDA, OLHADA, MODOS, QUALIDADE, BRUNO, NOME_PERSEGUIDOR } from './config.js';
import { Corrida } from './corrida.js';
import { SaboneteSolto } from './sabonete.js';
import { CameraJogo } from './camera.js';
import { Piloto } from './piloto.js';
import { mostrarTrechos, animarPista, assustar, arrumarPista, naPoca } from './pista.js';
import { criarSorteio, limitar, misturar, suave, amaciar, entraSai, formatarTempo, RAD } from './util.js';

const V = () => new THREE.Vector3();
const PASSO = CORRIDA.passo;

export class Jogo {
  /** p: tudo o que o main.js montou (cena, camera, pista, luzes, ambientes, imagem, reflexo, ar, particulas, elenco, bruno, maos, cela, sombras, hud, som, controles, recordes) */
  constructor(p) {
    Object.assign(this, p);
    this.cam = new CameraJogo(this.camera); this.estado = 'carregando'; this.t = 0; this.relogio = 0; this.pausado = false; this.q = QUALIDADE[2]; this.onde = 'pista';
    this.modo = MODOS[this.recordes.d.modo] || MODOS[0]; this.piloto = null; this.sorteio = criarSorteio();
    this.solto = new SaboneteSolto(); this.malhaSolta = this.elenco.moldes.sabonete.clone(); this.malhaSolta.visible = false; this.cena.add(this.malhaSolta);
    this.gente = Array.from({ length: 13 }, () => new THREE.Vector3(0, 0, -999)); this.nomes = CORREDORES.map((c) => ({ id: c.id, pos: V(), dist: 0, forcar: false })); this.listaNomes = [];
    this.euVisto = {}; this.sobra = 0; this.ritmo = 1; this.virada = 0; this.somEst = { cam: this.camera.position, frente: V() }; this.olhar = { rel: 0, pitch: 0, roll: 0 };
    this.pingos = this.pista.pingos.map((g) => ({ ...g, t: Math.random() * g.intervalo, cai: 0 })); this.sustos = []; this.agenda = [];
    this.criarPortal(); this.criarVoo(); this.hud.mostrarModo(this.modo, { melhor: this.recordes.melhor(this.modo.id) });
  }

  /** Brilho do portal: um plano claro que some quando chego perto. */
  criarPortal() {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe6f2ea).multiplyScalar(1.55), fog: false, transparent: true, depthWrite: false });
    this.portal = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.9), m); this.portal.rotation.y = Math.PI; this.portal.position.set(0, 1.45, 130.3); this.portal.renderOrder = 1; this.cena.add(this.portal);
  }
  criarVoo() {
    const v = this.pista.vagas[CORREDORES.find((c) => c.eu).vaga], c = K.contagem.cam; this.vaga = v;
    this.voo = new THREE.CatmullRomCurve3([new THREE.Vector3(...c), new THREE.Vector3(0.15, 2.5, (c[2] + v.z) / 2), new THREE.Vector3(v.x - 0.45, 2.28, v.z + 0.15), new THREE.Vector3(v.x - 0.18, 1.86, v.z - 0.55), new THREE.Vector3(v.x, 1.62, v.z)], false, 'centripetal');
  }

  // ================================================================== trocas
  ir(estado) { this.estado = estado; this.t = 0; this.cam.zerar(); this.imagem.primeiro = true; this.imagem.desfoqueLados = 0; this.imagem.vinhetaExtra = 0; this.imagem.perigo = 0; this.imagem.branco = 0; this.imagem.texto = null; this.hud.contagem.textContent = ''; }

  /** Volta tudo ao lugar, sem recarregar nada. */
  arrumarCenario(onde) {
    this.onde = onde; this.pista.raiz.visible = onde === 'pista'; this.portal.visible = onde === 'pista'; this.cela.grupo.visible = onde === 'cela';
    this.luzes.extra = onde === 'cela' ? this.cela.lampadas : null; this.luzes.ambar = null; this.luzes.mult = this.luzes.multAlvo = 1; this.luzes.falhaAtras = 0; this.luzes.multBanheiro = LUZ.banheiro; this.luzes.modo(!!this.modo.escuro);
    this.luzes.maos.intensity = 0; this.ar.halo.visible = false; this.ar.uAgua.uForcaG.value = 0.7; this.ar.uAgua.uCorpo.value.w = 0; this.particulas.limpar(); this.malhaSolta.visible = false; this.solto.ativo = false;
    this.bruno.esconder(); this.maos.alturaAlvo = this.maos.altura = 0; this.maos.arrumar(); this.maos.grupo.visible = false; this.sustos.length = 0; this.gente.forEach((g) => g.set(0, 0, -999)); this.virada = 0; this.ritmo = 1; this.hud.esconderNomes(); this.hud.limparAvisos(); this.salvando = false;
    arrumarPista(this.pista);
  }

  irInicio() {
    this.arrumarCenario('pista'); this.elenco.arrumar(); this.elenco.esconderTodos(); this.ir('inicio'); this.hud.correndo(false); this.hud.mostrar('inicio');
    this.hud.mostrarModo(this.modo, { melhor: this.recordes.melhor(this.modo.id) });
    this.bruno.p.grupo.visible = true; this.bruno.p.posicionar(0.35, 0, 58, Math.PI); this.bruno.p.tocar('parado_no_escuro', { mistura: 0 });
  }

  irContagem(segundos) {
    this.som.ligar(); this.arrumarCenario('pista'); this.elenco.formar(this.pista.vagas); this.ir('contagem'); this.imagem.preto = 1; this.contaDe = segundos; this.numero = 0;
    this.corrida = new Corrida(this.pista, this.modo, this.semente ?? (Math.random() * 2 ** 31) | 0); this.sobra = 0; this.piloto = this.usarPiloto ? new Piloto(this.opPiloto) : null;
    const s = this.sorteio; this.agenda = [24, 58, 92].map((z) => z + s.entre(-10, 12)); if (s() < 0.4) this.agenda.pop();
    this.hud.mostrar(null); this.hud.correndo(false); this.hud.zerarCorrida(); this.controles.consumir(); this.controles.estacionarMouse(); this.fimVoo = false;
    if (!this.jaEnsinou) this.hud.dizer('Corra para o lado em que o sabonete escorrega');
  }

  irCorrida() {
    this.ir('corrida'); this.hud.correndo(true); this.hud.dizer(null); this.jaEnsinou = true; this.elenco.teco.grupo.visible = false; this.maos.alturaAlvo = 1; this.controles.consumir();
    this.bruno.arrumar(this.corrida.eu.x, this.corrida.eu.z - this.corrida.bruno.dist); this.bruno.p.grupo.visible = false; this.passada = 0;
  }

  irQueda(como, lado) {
    const c = this.corrida, e = c.eu; this.cam.fov = this.camera.fov; const fov = this.camera.fov; this.ir('queda'); this.cam.fov = fov; this.imagem.primeiro = false;
    this.como = como; this.t = como === 'captura' ? QUEDA.tVirar - 0.12 : 0; this.velEu = e.vz; this.ladoQueda = lado || 1; this.camX = e.x; this.camZ = e.z; this.olhar.rel = 0; this.olhar.pitch = -2 * RAD; this.olhar.roll = 0; this.passoBruno = 0;
    if (!this.salvando) this.soltarSabonete(lado || c.sorteio.sinal());
    this.salvando = false; this.maos.tocarGesto('quase_cair', 0.9, false); this.hud.correndo(false); this.hud.salvar.classList.add('oculto'); this.hud.dizer(null);
  }
  soltarSabonete(lado, lento) {
    const p = this.maos.posicaoSabao(this._p ??= V()), e = this.corrida.eu;
    this.solto.soltar({ x: p.x, y: p.y, z: p.z }, { x: lado * 0.75 + e.vx * 0.4, y: lento ? 1.5 : 1.1, z: e.vz + 0.55 }, this.corrida.sorteio);
    this.maos.mostrarSabao(false); this.malhaSolta.visible = true; this.som.ploc(); this.particulas.espuma(p.x, p.y, p.z, 8, 0.5);
  }

  irDerrota() {
    const c = this.corrida, d = K.derrota, E = this.elenco; this.arrumarCenario('cela'); E.arrumar(); E.esconderTodos(); this.ir('derrota'); this.imagem.preto = 1;
    const teco = E.teco; teco.grupo.visible = true; teco.usarLod(0); teco.posicionar(...d.teco.pos, d.teco.giro * RAD); teco.tocar('derrota', { mistura: 0, forcar: true }); E.ensaboar(teco);
    const b = this.bruno.p; b.grupo.visible = true; b.usarLod(0); b.posicionar(...d.bruno.pos, d.bruno.giro * RAD); b.tocar('vitoria', { mistura: 0, forcar: true });
    this.hud.perdeu(c.distancia, c.tempo); this.hud.mostrar('derrota'); this.som.derrota(); this.imagem.texto = this.titulo; this.titulo.animar(0, innerWidth, innerHeight);
  }

  irVitoria() {
    const c = this.corrida, d = K.vitoria, E = this.elenco; this.arrumarCenario('pista'); E.arrumar(); E.esconderTodos(); this.ir('vitoria'); this.imagem.preto = 1;
    const teco = E.teco; teco.grupo.visible = true; teco.usarLod(0); teco.posicionar(...d.teco.pos, d.teco.giro * RAD); teco.sorrir(1); teco.tocar('comemorar_no_chuveiro', { mistura: 0, forcar: true });
    this.luzes.multBanheiro = LUZ.vitoria; this.ar.uAgua.uForcaG.value = 1.25; this.ar.uAgua.uCorpo.value.set(d.teco.pos[0], 1.78 * teco.escala, d.teco.pos[2], 1);
    this.resultado = this.recordes.guardar(this.modo.id, Math.round(c.tempo * 100) / 100);
    this.placaTela.escrever(`CHEGADA ${formatarTempo(c.tempo)}`, `${c.posicao}º DE ${c.total}`); this.pista.placa.mola.zerar(); this.pista.placa.mola.x = 4.5 * RAD; this.pista.placa.mola.v = -0.35;
    this.hud.limparRanking(); this.hud.mostrar('vitoria'); this.som.lata(); this.mostrouRanking = false;
  }

  // ================================================================ comandos
  jogar() { this.som.ligar(); this.som.clique(); this.irContagem(K.contagem.primeira); }
  denovo() { this.som.clique(); this.pausar(false); this.irContagem(K.contagem.seguintes); }
  recomecar() { if (this.estado === 'carregando' || this.pausado && false) return; if (this.estado === 'inicio') this.jogar(); else if (this.estado !== 'contagem' || this.t > 0.5) this.denovo(); }
  sair() { this.pausar(false); this.irInicio(); }
  pausar(v = !this.pausado) {
    if (v && !['contagem', 'corrida', 'queda'].includes(this.estado)) return;
    if (v === this.pausado) return; this.pausado = v; this.hud.mostrarPausa(v); this.som.pausar(v); this.controles.soltarTudo(); this.controles.consumir();
  }
  trocarModo() {
    const i = (MODOS.indexOf(this.modo) + 1) % MODOS.length; this.modo = MODOS[i]; this.recordes.d.modo = i; this.recordes.gravar(); this.som.ligar(); this.som.clique();
    this.hud.mostrarModo(this.modo, { melhor: this.recordes.melhor(this.modo.id) }); if (this.onde === 'pista') this.luzes.modo(!!this.modo.escuro);
  }
  calar() { this.recordes.d.mudo = !this.recordes.d.mudo; this.recordes.gravar(); this.som.ligar(); this.som.calar(this.recordes.d.mudo); this.hud.mostrarMudo(this.recordes.d.mudo); }

  // =================================================================== quadro
  avancar(dt) {
    if (this.pausado || this.estado === 'carregando') return;
    this.t += dt; this.relogio += dt; this.dtMundo = dt; this.zLuz = this.camera.position.z; this.zMeu = this.camera.position.z; this.listaNomes.length = 0;
    this.imagem.borrao = 0; this.imagem.giroForca = 0; this.desliza = 0;
    this['em_' + this.estado](dt);
    this.camera.updateMatrixWorld();
    this.ambiente(dt); this.sonorizar(dt);
    this.hud.atualizarNomes(this.listaNomes, this.camera, dt);
  }

  /** O que vive em qualquer cena: lâmpadas, pingos, poeira, sombras, trechos à vista. */
  ambiente(dt) {
    const dm = this.dtMundo, z = this.camera.position.z, L = this.luzes;
    L.atualizar(dm || dt * 0.0001, this.zLuz, this.zMeu);
    if (this.onde === 'pista') {
      this.camera.getWorldDirection(this.somEst.frente); mostrarTrechos(this.pista, z, this.somEst.frente.z < 0.15); if (this.estado === 'contagem') for (const t of this.pista.trechos) t.grupo.visible = t.z0 < 40;
      if (dm) { animarPista(this.pista, dm); this.pingar(dm); this.verSustos(dm); for (const b of this.pista.bolhas) b.o.position.y = b.y + Math.sin(this.relogio * 0.7 + b.fase) * 0.04; }
      this.ambientes.porPosicao(z); this.ambientes.apagar(misturar(0.03, 1, L.mult));
      const d = 130.3 - z; this.portal.material.opacity = suave(10, 30, d); this.portal.visible = d > 9.5; this.portal.material.color.setRGB(0.90, 0.98, 0.94).multiplyScalar(1.55 * misturar(0.0, 1, L.mult));
    } else { this.ambientes.usar('cela'); this.ambientes.apagar(1); this.cela.animar(this.relogio); }
    this.particulas.passo(dm);
    this.ar.atualizar(dm, { luzes: L, q: this.q, zCam: z, onde: this.onde, densidade: L.neblina.density }); if (dm === 0) this.ar.u.uT.value += 0;
    this.sombras.atualizar(this.visiveis(), z);
    for (const ev of L.eventos) if (Math.abs(ev.pos.z - z) < 16) this.som.estalo(ev.pos); L.eventos.length = 0;
  }
  visiveis() { const l = this._vis ??= []; l.length = 0; for (const p of this.elenco.lista) if (p.grupo.visible) l.push(p); if (this.bruno.p.grupo.visible) l.push(this.bruno.p); return l; }

  pingar(dt) {
    const z = this.camera.position.z;
    for (const p of this.pingos) {
      if (Math.abs(p.pos.z - z) > 24) continue;
      if (p.cai > 0) { p.cai -= dt; if (p.cai <= 0) { this.reflexo.anel(p.pos.x, p.pos.z, 0.8); this.som.pingo(p.pos); this.particulas.respingo(p.pos.x, p.pos.z, 0.35); } continue; }
      p.t -= dt; if (p.t > 0) continue;
      p.t = p.intervalo * (0.8 + Math.random() * 0.4); p.cai = Math.sqrt(2 * p.pos.y / 9.8); this.particulas.soltar('gota', p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, 0.02, p.cai + 0.05);
    }
  }

  /** Porta que bate ou grade que corre, duas ou três vezes por corrida. */
  verSustos(dt) {
    if (this.estado === 'corrida' && this.agenda.length && this.corrida.eu.z > this.agenda[0]) {
      const s = assustar(this.pista, this.corrida.sorteio, this.corrida.eu.z);
      if (s) { this.agenda.shift(); this.som[s.tipo]({ x: s.x, y: 1.2, z: s.z }); this.ar.acenderFresta(s.x, s.z); this.sustos.push({ ...s, t: 1.5 }); } else if (this.corrida.eu.z > this.agenda[0] + 14) this.agenda.shift();
    }
    for (let i = this.sustos.length - 1; i >= 0; i--) { const s = this.sustos[i]; if ((s.t -= dt) > 0) continue; if (s.tipo === 'porta') s.alvo.alvo = 0; this.sustos.splice(i, 1); }
  }

  sonorizar(dt) {
    const e = this.somEst, c = this.corrida, corr = this.estado === 'corrida'; this.camera.getWorldDirection(e.frente);
    e.cena = this.estado === 'vitoria' ? 'vitoria' : this.onde === 'cela' ? 'cela' : 'pista'; e.z = this.camera.position.z; e.correndo = corr; e.dist = corr ? c.bruno.dist : 12; e.risco = corr ? c.sabao.risco : 0; e.olhando = corr && c.olhada.fase === 'olhando';
    e.bruno = corr || this.estado === 'queda' && this.t > 1 ? this.bruno.pos : null; if (this.estado === 'queda') e.dist = this.distBruno ?? 9; e.desliza = this.desliza; e.lampada = this.luzes.mult;
    e.respira = { corrida: 'correndo', queda: this.t > 1 ? 'susto' : null, derrota: 'calmo', contagem: this.t > this.contaDe - 1 ? 'calmo' : null }[this.estado] || null; if (e.olhando) e.respira = 'susto';
    e.abafar = this.estado === 'queda' ? suave(0.1, 0.5, this.t) * (1 - 0.6 * suave(1.1, 1.6, this.t)) : corr && c.salvar ? 0.75 : 0; e.silencio = this.estado === 'queda' && this.t >= QUEDA.tCorte; e.grave = this.estado === 'queda' && this.t > 1 ? 0.24 * suave(1, 2.6, this.t) : undefined;
    this.som.quadro(dt, e);
  }

  // =================================================================== cenas
  em_inicio(dt) {
    const volta = 34, t = this.t % volta, z = 26 + t * 0.62, b = this.bruno.p; b.atualizar(dt); this.bruno.cabeca = 9 * RAD * Math.sin(this.relogio * 0.35) ** 2; this.bruno.inclinarCabeca();
    this.imagem.preto = Math.max(1 - suave(0, 1.4, t), suave(volta - 1, volta, t)); const emPe = this.cam.emPe;
    this.cam.parada([Math.sin(t * 0.11) * 0.5 - 0.25, 1.5, z], [emPe ? 0.2 : -0.55, 1.45, z + 9], emPe ? 66 : 56, 0.03, this.relogio); this.zLuz = z + 5; this.bolhasSoltas(dt, z + 5, 1.2);
  }

  em_contagem(dt) {
    const C = K.contagem, n = this.contaDe, falta = Math.max(1, n - Math.floor(this.t)), tv = this.t - (n - 1), E = this.elenco; this.imagem.preto = 1 - limitar(this.t / 0.3, 0, 1);
    if (falta !== this.numero && this.t < n) { this.numero = falta; this.hud.contar(falta); this.som.contagem(falta === 1); }
    for (const p of E.lista) p.atualizar(dt);
    if (tv < 0) { const emPe = this.cam.emPe, d = Math.min(1, this.t / n); this.cam.parada([C.cam[0] - d * 0.08, C.cam[1], C.cam[2] - d * 0.25], C.alvo, emPe ? 78 : C.fov, 0.012, this.relogio); }
    else this.voar(limitar(tv / C.voo, 0, 1), dt);
    this.nomesNaLargada(1 - suave(0, 0.25, tv)); this.zLuz = misturar(1, 4, suave(0, 0.8, tv)); this.zMeu = -8;
    this.elenco.lista.forEach((p, i) => { if (i < 13) this.gente[i].copy(p.grupo.position); }); this.bolhasSoltas(dt, -2, 1.5);
    if (this.t >= n) { this.hud.contar(0); this.irCorrida(); this.som.contagem(true); }
  }
  /** Por cima do ombro até os olhos do Teco, virando para a frente. */
  voar(p, dt) {
    const k = entraSai(p), c = this.camera, v = this.voo.getPoint(k, this._pv ??= V()); c.position.copy(v);
    const giro = suave(0.12, 0.92, k); c.rotation.set(misturar(-3.2, -2, k) * RAD - Math.sin(k * Math.PI) * 16 * RAD, giro * Math.PI, Math.sin(giro * Math.PI) * -9 * RAD); this.cam.abrir(dt, this.cam.fovBase); if (p >= 1) this.cam.usarFov(this.cam.fovBase); this.cam.fov = c.fov;
    this.elenco.teco.grupo.visible = c.position.distanceTo(this._olho ??= new THREE.Vector3(this.vaga.x, 1.6, this.vaga.z)) > 0.62;
    this.maos.alturaAlvo = p > 0.62 ? 1 : 0; this.moverMaos(dt, 0); this.luzes.maos.intensity = LUZ.maos.forca * p; this.imagem.borrao = 0.45; this.imagem.giroForca = 0.7;
  }
  nomesNaLargada(op) {
    if (op < 0.5) return;
    for (const n of this.nomes) { const p = this.elenco.gente[n.id]; this.elenco.topo(p, n.pos); n.dist = n.pos.distanceTo(this.camera.position); n.forcar = true; this.listaNomes.push(n); }
  }

  em_corrida(dt) {
    const c = this.corrida; this.sobra += Math.min(dt, 0.12); const cmd = this.controles.comando();
    while (this.sobra >= PASSO && !c.fim) { this.sobra -= PASSO; c.passo(PASSO, this.piloto ? this.comPiloto(cmd) : cmd); cmd.toque = false; this.controles.consumir(); }
    this.ouvirEventos(); if (this.estado !== 'corrida') return;
    this.ritmo = c.salvar ? QUEDA.camLentaRitmo : c.ritmo; const dm = this.dtMundo = dt * this.ritmo, sobra = c.salvar ? 0 : this.sobra * c.ritmo;
    const e = Object.assign(this.euVisto, c.eu); e.x += e.vx * sobra; e.z += e.vz * sobra; this.virada = CameraJogo.virada(c.olhada);
    this.cam.primeiraPessoa(dt, e, c.olhada, this.relogio); this.luzes.maos.intensity = LUZ.maos.forca;
    this.zMeu = e.z; this.zLuz = e.z - 11 * this.virada; this.luzes.falhaAtras = c.olhada.fase ? 0.35 : suave(BRUNO.perto, 2.5, c.bruno.dist);
    this.verRivais(dm, sobra, e); if (this.bruno.correndo(dt, c, this.virada)) this.som.bota({ x: this.bruno.pos.x, y: 0.1, z: this.bruno.pos.z }, misturar(1.25, 0.7, c.bruno.dist / 12));
    if (c.olhada.fase === 'olhando' && Math.random() < dt * 0.9) this.som.rangido({ x: this.bruno.pos.x, y: 1, z: this.bruno.pos.z });
    this.minhasPisadas(e); this.maos.alturaAlvo = c.olhada.fase === 'ida' || c.olhada.fase === 'olhando' ? 0.8 : 1; this.moverMaos(dm, this.ritmo, dt); this.moverSolto(dt * 0.34); this.pintarPerigo(dt, c); this.hud.atualizarCorrida(c, c.eu.zInicio, c.chegada); this.nomesNaCorrida(e);
    const anda = e.vz / CORRIDA.velNormal, g = limitar(this.cam.velGiro / 4, 0, 1); this.imagem.borrao = misturar(FORCAS.desfoque * anda * this.ritmo, FORCAS.desfoqueGiro, g); this.imagem.giroForca = Math.max(g, 0.25); this.bolhasSoltas(dm, e.z + 7, 1);
  }

  comPiloto(cmd) { const p = this.piloto.pilotar(this.corrida, PASSO); p.olhar ||= cmd.olhar; return p; }

  verRivais(dm, sobra, e) {
    let i = 1, sons = 0; this.gente[0].set(e.x, 0, e.z);
    for (const r of this.corrida.rivais.lista) {
      const pisou = this.elenco.correr(r, dm, sobra, e.z), g = this.gente[i++]; r.sumido ? g.set(0, 0, -999) : g.set(r.x, 0, r.z);
      if (!pisou || Math.abs(r.z - e.z) > 11) continue;
      const p = this.corrida.pocas.length && naPoca(this.corrida.pocas, r.x, r.z); if (p) { this.particulas.respingo(r.x, r.z, 0.7); this.reflexo.anel(r.x, r.z, 0.7); }
      if (sons++ < 3) this.som.pe({ x: r.x, y: 0.05, z: r.z }, 0.55, !!p);
    }
  }
  minhasPisadas(e) {
    const n = Math.floor(e.passada / Math.PI); if (n === this.passada) return; this.passada = n; const x = e.x + (n % 2 ? 0.1 : -0.1), z = e.z + 0.35;
    this.som.pe(null, 0.5, !!e.poca); if (e.poca) { this.particulas.respingo(x, z, 1.4); this.reflexo.anel(x, z, 1); } else if (Math.random() < 0.5) this.particulas.respingo(x, z, 0.3);
  }
  moverMaos(dt, ritmo, dtReal = dt) {
    const c = this.corrida, s = c.sabao, m = (this._m ??= {}); m.x = s.x; m.z = s.z; m.giro = s.giro; m.passada = ritmo ? c.eu.passada : 0; m.ax = ritmo ? c.eu.aLat : 0; this.maos.atualizar(dt, m, dtReal);
  }
  moverSolto(dt) {
    if (!this.solto.ativo) return; const s = this.solto, m = this.malhaSolta;
    s.passo(dt, (n, v) => { const p = { x: s.p.x, y: 0.02, z: s.p.z }; this.som.quique(p, n); this.particulas.espuma(s.p.x, 0.03, s.p.z, n < 3 ? 10 : 5, 0.55); this.reflexo.anel(s.p.x, s.p.z, 0.9); });
    m.position.set(s.p.x, s.p.y, s.p.z); m.rotation.set(s.r.x, s.r.y, s.r.z); this.desliza = s.quiques >= 3 ? Math.hypot(s.v.x, s.v.z) / 4 : 0;
  }
  pintarPerigo(dt, c) {
    const I = this.imagem, risco = c.salvar ? 1 : c.sabao.risco; I.perigo = amaciar(I.perigo, suave(SABONETE.aviso - 0.06, 1, risco), 12, dt); I.perigoLado = c.sabao.x;
    if (risco > SABONETE.aviso && !c.olhada.fase) { this.vibra = (this.vibra || 0) - dt; if (this.vibra <= 0) { this.vibra = 0.22; navigator.vibrate?.(18); } }
    const perto = c.olhada.fase ? 0 : suave(BRUNO.pertinho, 1.4, c.bruno.dist); I.vinhetaExtra = amaciar(I.vinhetaExtra, perto * (0.55 + 0.25 * Math.sin(this.relogio * 9)) + this.virada * 0.35, 8, dt);
    I.preto = Math.max(0, I.preto - dt * 5);
  }
  nomesNaCorrida(e) {
    if (this.virada > 0.08 || this.corrida.salvar) return;
    for (const n of this.nomes) {
      const r = this.corrida.rivais.lista.find((x) => x.id === n.id); if (!r || r.fora || r.sumido) continue; const d = r.z - e.z; if (d < 0.2 || d > 24) continue;
      this.elenco.topo(this.elenco.gente[n.id], n.pos); n.dist = d; n.forcar = false; this.listaNomes.push(n);
    }
  }

  ouvirEventos() {
    const c = this.corrida, H = this.hud, S = this.som;
    for (const ev of c.eventos) switch (ev.tipo) {
      case 'esbarrao': S.esbarrao({ x: ev.x, y: 1.1, z: ev.z }); this.cam.esbarrar(-ev.lado); this.particulas.espuma(ev.x, 1.15, ev.z, 5, 0.6); navigator.vibrate?.(35); break;
      case 'raspou': S.parede(); this.cam.esbarrar(-ev.lado, 0.7); break;
      case 'poca': S.poca(); this.particulas.respingo(ev.x, ev.z + 0.4, 2); break;
      case 'tombo': S.tombo({ x: ev.x, y: 0.2, z: ev.z }); H.avisar(`${CORREDORES.find((k) => k.id === ev.id).nome} deixou cair o sabonete`); break;
      case 'banho': S.apito({ x: this.bruno.pos.x, y: 1.7, z: this.bruno.pos.z }); H.avisar(`${ev.nome} foi pro banho`); break;
      case 'posicao': S.posicao(ev.agora < ev.antes); break;
      case 'olhar': S.sopro({ dur: 0.4, f: 500, f2: 1400, vol: 0.18, ataque: 0.15 }); break;
      case 'quase': this.salvando = true; this.soltarSabonete(c.sabao.caiu || 1, true); this.maos.tocarGesto('quase_cair', 5, false); break;
      case 'salvou': this.salvando = false; this.malhaSolta.visible = false; this.solto.ativo = false; this.maos.gesto = null; this.maos.mostrarSabao(true); this.maos.tocarGesto('agarrar', 0.6, true); S.agarrou(); H.avisar('Salvou!'); break;
      case 'fim': this.acabou(ev); break;
    }
    c.eventos.length = 0;
  }
  acabou(ev) {
    if (ev.como === 'chegou') { this.ir('portal'); this.som.vapor(); this.hud.correndo(false); this.hud.esconderNomes(); } else this.irQueda(ev.como, ev.lado);
  }

  em_queda(dt) {
    const c = this.corrida, t = this.t, O = this.olhar, I = this.imagem; I.preto = 0;
    if (t >= QUEDA.tCorte) { I.preto = 1; if (t >= QUEDA.tCorte + 0.36) this.irDerrota(); return; }
    this.velEu = Math.max(0, this.velEu - dt * 5.4); this.camZ += this.velEu * dt; const x = this.camX, z = this.camZ;
    if (t < QUEDA.tVirado) c.rivais.passo(dt, c); c.eventos.length = 0; this.verRivais(dt, 0, { x, z }); for (const p of this.elenco.lista) if (t > 1.05 && p.grupo.position.z < z + 0.3) p.grupo.visible = false;
    this.moverSolto(dt); this.moverMaos(dt, 0); if (t > 0.95) this.maos.alturaAlvo = 0;
    // olhos no sabonete, depois 180 graus para trás
    const s = this.solto.p, dx = s.x - x, dz = Math.max(0.35, s.z - z), virar = entraSai(limitar((t - QUEDA.tVirar) / (QUEDA.tVirado - QUEDA.tVirar), 0, 1));
    if (t < QUEDA.tVirar) { O.rel = amaciar(O.rel, Math.atan2(dx, dz), 9, dt); O.pitch = amaciar(O.pitch, -Math.atan2(1.6 - s.y, Math.hypot(dx, dz)) + 0.12, 9, dt); O.rel0 = O.rel; O.pitch0 = O.pitch; } else { O.rel0 ??= 0; O.pitch0 ??= O.pitch; O.rel = misturar(O.rel0, Math.PI, virar); O.pitch = misturar(O.pitch0, 2 * RAD, virar); }
    O.roll = Math.sin(virar * Math.PI) * 13 * RAD; const treme = suave(1.6, 2.8, t) * 0.022;
    this.camera.position.set(x + (Math.random() - 0.5) * treme, 1.62 - 0.10 * suave(0, 0.8, t) + (Math.random() - 0.5) * treme, z); this.camera.rotation.set(O.pitch, Math.PI + O.rel, O.roll); this.cam.abrir(dt, this.cam.fovBase); I.borrao = t > 1 && t < 1.55 ? 1 : 0.4; I.giroForca = 1;
    this.apagarTudo(dt, t, x, z);
  }
  /** Corredor apagado, uma luz âmbar no fundo e a silhueta crescendo. */
  apagarTudo(dt, t, x, z) {
    const L = this.luzes, vel = this.como === 'captura' ? 2.7 : 4.3, d = this.distBruno = 0.5 + vel * (QUEDA.tCorte - t); this.zMeu = z; this.zLuz = z; if (t < 0.8) return;
    L.multAlvo = 0; L.falhaAtras = 0; L.maos.intensity = LUZ.maos.forca * (1 - suave(0.8, 1.2, t)); const f = suave(0.9, 1.3, t), pos = this._amb ??= V(); pos.set(-0.25, 2.15, z - 11.5); L.ambar = this._ambar ??= { pos, forca: 0 }; L.ambar.forca = 34 * f;
    this.ar.halo.visible = true; this.ar.halo.position.copy(pos); this.ar.halo.scale.set(3.4, 3.4, 1); this.ar.uHalo.uForcaH.value = 1.15 * f;
    this.bruno.avancar(dt, misturar(x * 0.6, x, suave(6, 1, d)), z - d, vel); this.passoBruno -= dt; if (this.passoBruno <= 0 && t > 1) { this.passoBruno = vel > 3 ? 0.27 : 0.34; this.som.bota({ x: this.bruno.pos.x, y: 0.1, z: z - d }, 0.8 + 1.4 * suave(6, 1, d)); this.cam.tremer(0.1); }
  }

  em_derrota(dt) {
    const d = K.derrota, emPe = this.cam.emPe; this.imagem.preto = 1 - limitar(this.t / 0.1, 0, 1); this.imagem.desfoqueLados = 0.035 * (1 - suave(0, 0.4, this.t));
    this.elenco.teco.atualizar(dt); this.bruno.p.atualizar(dt); this.cam.parada(d.cam, emPe ? d.alvoEmPe : d.alvo, emPe ? d.fovEmPe : d.fovDeitado, 0.008, this.relogio);
    this.titulo.animar(this.t, innerWidth, innerHeight); this.zLuz = 1; if (Math.random() < dt * 5) this.particulas.bolhas(-0.5 + (Math.random() - 0.5) * 1.6, 0.3 + Math.random() * 0.8, 1.5 + Math.random() * 1.3, 1, 0.3, 0.8); this.gente[0].set(-0.5, 0, 1.75); this.gente[1].set(0.12, 0, 2.75);
  }

  em_portal(dt) {
    const e = this.corrida.eu, t = this.t; this.camera.position.z += e.vz * dt * (1 - t); this.moverMaos(dt, 0); this.verRivais(dt, 0, e); this.zLuz = this.zMeu = this.camera.position.z;
    this.imagem.branco = suave(0, 0.26, t) * 0.85; this.imagem.preto = suave(0.2, 0.5, t); if (Math.random() < dt * 30) this.particulas.bolhas(e.x, 1.4, this.camera.position.z + 1, 1, 1.4); if (t >= 0.5) this.irVitoria();
  }

  em_vitoria(dt) {
    const v = K.vitoria, emPe = this.cam.emPe, p = this.elenco.teco; this.imagem.preto = 1 - limitar(this.t / 0.2, 0, 1); p.atualizar(dt);
    this.cam.parada(v.cam, emPe ? v.alvoEmPe : v.alvo, emPe ? 68 : v.fov, 0.007, this.relogio); this.zLuz = 135; this.gente[0].set(v.teco.pos[0], 0, v.teco.pos[2]);
    const o = p.ossos.cabeca, c = this._cab ??= V(); c.setFromMatrixPosition(o.matrixWorld); const r = Math.random, P = this.particulas;
    this.contaAgua = (this.contaAgua || 0) + dt * 46; while (this.contaAgua > 1) { this.contaAgua--; const a = r() * 6.283, ombro = r() < 0.5; const x = c.x + Math.cos(a) * (ombro ? 0.2 : 0.09), z = c.z + Math.sin(a) * (ombro ? 0.13 : 0.1); P.soltar('gota', x, c.y + (ombro ? -0.2 : 0.17), z, Math.cos(a) * (0.4 + r() * 0.7), 0.5 + r() * 0.9, Math.sin(a) * (0.4 + r() * 0.7), 0.008 + r() * 0.011, 0.4 + r() * 0.3); }
    if (r() < dt * 14) P.soltar('espuma', c.x + (r() - 0.5) * 0.4, c.y - 0.15 - r() * 0.3, c.z - 0.12, (r() - 0.5) * 0.4, 0.2, -0.2 - r() * 0.3, 0.025 + r() * 0.035, 1); if (r() < dt * 5) P.bolhas(c.x + (r() - 0.5) * 1.4, 0.7 + r() * 1.1, c.z - 0.2, 1, 0.3); if (r() < dt * 9) this.reflexo.anel(v.teco.pos[0] + (r() - 0.5) * 0.7, v.teco.pos[2] + (r() - 0.5) * 0.7, 0.8);
    if (!this.mostrouRanking && this.t > 0.7) { this.mostrouRanking = true; this.hud.ranking(this.resultado.pos, this.resultado.total, this.resultado.recorde); this.som.posicao(true); }
  }
  bolhasSoltas(dt, z, k) { if (dt && Math.random() < dt * 1.5 * k) this.particulas.bolhas((Math.random() - 0.5) * 3.2, 0.5 + Math.random() * 1.3, z + (Math.random() - 0.5) * 8, 1, 0.4); }

  // =================================================================== imagem
  desenhar(dt) {
    const L = this.luzes, cela = this.onde === 'cela'; this.reflexo.desenhar(this.camera, this.dtMundo || 0, this.q.reflexo && !cela);
    this.imagem.desenhar(dt, { luzes: L.pontos, gente: this.gente, neblinaForca: cela ? 0 : misturar(0.25, 1, L.mult), densidade: L.neblina.density });
  }

  usarQualidade(n) {
    this.nQ = n; const q = this.q = QUALIDADE[n]; this.luzes.qualidade(q); this.imagem.qualidade(q); this.particulas.ativas = Math.min(this.particulas.n, q.particulas); this.particulas.prox = 0; this.redimensionar?.();
    this.hud.mostrarQualidade(n, this.recordes.d.qualidade === null);
  }
}
export { NOME_PERSEGUIDOR, OLHADA, EFEITOS };
