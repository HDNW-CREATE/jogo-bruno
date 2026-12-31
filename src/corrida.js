// A corrida inteira, sem desenho: relógio, jogador, sabonete, rivais, Bruno e a
// olhada para trás. Roda igual no navegador e no teste automático (Node).
import { CORRIDA as C, SABONETE as S, OLHADA as O, BRUNO as B, QUEDA, CORREDORES } from './config.js';
import { criarSorteio, criarRuido, limitar, aproximar } from './util.js';
import { SaboneteNaMao } from './sabonete.js';
import { Rivais } from './rivais.js';

export class Corrida {
  /** mapa: { vagas, colisoes, pocas, chegada } */
  constructor(mapa, modo, semente) {
    this.mapa = mapa; this.modo = modo;
    const s = this.sorteio = criarSorteio(semente);
    const vaga = mapa.vagas[CORREDORES.find((c) => c.eu).vaga];
    this.chegada = mapa.chegada; this.colisoes = mapa.colisoes; this.pocas = mapa.pocas;
    this.portas = mapa.colisoes.filter((c) => c.nome === 'col_porta_aberta'); this.armarios = mapa.colisoes.filter((c) => c.nome.startsWith('col_armario'));
    this.tempo = 0; this.eventos = []; this.fim = null; this.ritmo = 1;
    this.eu = { x: vaga.x, z: vaga.z, vx: 0, vz: 0, aLat: 0, estavel: 0, esbarrao: 0, volta: 0, passada: 0, r: C.raio, poca: null, raspando: false, zInicio: vaga.z };
    this.sabao = new SaboneteNaMao(s, criarRuido(s));
    this.bruno = { dist: B.distInicial };
    this.olhada = { fase: null, t: 0, recarga: 0, total: 0 };
    this.salvar = null; this.chances = modo.chances;
    this.rivais = new Rivais(CORREDORES, mapa.vagas, s, mapa.pocas);
    this.batidas = {}; this.total = CORREDORES.length;
    this.posicao = this.calcularPosicao();
  }

  /** comando: { lateral: -1..1 (+1 = +X do mundo), olhar: bool, toque: bool } */
  passo(dt, comando) {
    if (this.fim) return;
    const ritmo = this.verOlhada(dt, comando.olhar);
    this.ritmo = ritmo;
    if (this.salvar) return this.verSalvar(dt, comando);
    if (ritmo > 0) this.mundo(dt * ritmo, comando);
  }

  // ------------------------------------------------------------- olhar para trás
  verOlhada(dt, quer) {
    const o = this.olhada;
    if (!o.fase) {
      o.recarga = Math.max(0, o.recarga - dt);
      if (quer && !o.recarga && this.tempo > 0.4 && !this.salvar) { o.fase = 'ida'; o.t = 0; this.eventos.push({ tipo: 'olhar' }); }
      else return 1;
    }
    o.t += dt;
    if (o.fase === 'ida' && o.t >= O.girar) { o.fase = 'olhando'; o.t = 0; this.eventos.push({ tipo: 'encarar' }); }
    else if (o.fase === 'olhando' && (o.t >= O.maximo || (o.t >= O.minimo && !quer))) {
      o.fase = 'volta'; o.t = 0; o.total++;
      this.bruno.dist = Math.min(B.distMax, this.bruno.dist + B.recua);
      this.eventos.push({ tipo: 'virar' });
    } else if (o.fase === 'volta' && o.t >= O.girar) {
      o.fase = null; o.t = 0; o.recarga = O.recarga;
      this.eu.volta = O.recupera; this.eu.vz *= O.velVolta;
      this.sabao.empurrar(S.empurrao.olhada * this.sorteio.sinal());
      this.eventos.push({ tipo: 'voltou' }); return 1;
    }
    return o.fase === 'olhando' ? 0 : O.ritmoGiro;
  }

  // -------------------------------------------------------------- segunda chance
  verSalvar(dt, comando) {
    const s = this.salvar; s.t += dt;
    const [a, b] = QUEDA.janela;
    if (comando.toque && s.t > 0.12) {
      if (s.t >= a && s.t <= b) {
        this.salvar = null; const sb = this.sabao; sb.x = 0; sb.vx = 0; sb.z = 0; sb.vz = 0; sb.caiu = 0; sb.molhado = 0;
        this.eventos.push({ tipo: 'salvou' });
      } else s.t = QUEDA.camLenta;
    }
    if (this.salvar && s.t >= QUEDA.camLenta) { this.salvar = null; this.terminar('queda'); }
  }

  // -------------------------------------------------------------------- mundo
  mundo(dt, comando) {
    this.tempo += dt;
    this.andar(dt, comando.lateral);
    this.rivais.passo(dt, this);
    this.encontroes();
    this.equilibrar(dt);
    // o Bruno só chega perto quando ninguém olha para ele
    if (!this.olhada.fase) this.bruno.dist -= (B.chega + B.chegaExtra * this.tempo / B.chegaTempo) * (this.modo.bruno || 1) * dt;
    this.verPosicao();
    if (this.eu.z >= this.chegada) return this.terminar('chegou');
    if (this.bruno.dist < B.captura) this.terminar('captura');
  }

  velocidadeAlvo(dt) {
    const e = this.eu, risco = this.sabao.risco;
    e.estavel = risco < C.meioDaMao ? e.estavel + dt : 0;
    let v = risco > S.aviso ? C.velPerigo : e.estavel > C.tempoEstavel ? C.velEstavel : C.velNormal;
    v *= limitar(this.tempo / C.largadaSuave, 0.15, 1);
    if (e.esbarrao > 0) v *= C.esbarraoVel;
    if (e.volta > 0) v *= 1 - (1 - O.velVolta) * (e.volta / O.recupera);
    return v;
  }

  andar(dt, lateral) {
    const e = this.eu, antes = e.vx, vzAntes = e.vz;
    const v = this.velocidadeAlvo(dt);
    e.vz = aproximar(e.vz, v, (e.vz < v ? 5.2 : 6) * dt);
    e.vx = aproximar(e.vx, limitar(lateral, -1, 1) * C.latMax, C.latAcel * dt);
    e.aLat = (e.vx - antes) / dt; e.aFrente = (e.vz - vzAntes) / dt;
    e.x += e.vx * dt; e.z += e.vz * dt;
    e.esbarrao = Math.max(0, e.esbarrao - dt); e.volta = Math.max(0, e.volta - dt);
    e.passada += (e.vz / 1.555) * dt * Math.PI * 2; // um ciclo do clipe (2 passos) a cada 1,555 m
    if (e.x < C.xMin || e.x > C.xMax) this.raspar();
    else if (e.x > C.xMin + 0.04 && e.x < C.xMax - 0.04) e.raspando = false;
  }

  /** O corpo para de repente na parede: o sabonete segue viagem. */
  raspar() {
    const e = this.eu, lado = e.x < 0 ? -1 : 1;
    e.x = limitar(e.x, C.xMin, C.xMax);
    if (!e.raspando && Math.abs(e.vx) > 0.35) {
      this.sabao.empurrar(lado * S.empurrao.parede * Math.min(1, Math.abs(e.vx) / 1.4));
      this.eventos.push({ tipo: 'raspou', lado, forca: Math.abs(e.vx) });
    }
    e.raspando = true; e.vx = 0; e.aLat = 0;
  }

  encontroes() {
    const e = this.eu;
    for (const r of this.rivais.lista) {
      if (r.fora || r.sumido) continue;
      const dx = r.x - e.x, dz = r.z - e.z, s = r.r + e.r, d2 = dx * dx + dz * dz;
      if (d2 >= s * s) continue;
      const d = Math.sqrt(d2) || 0.001, falta = s - d, nx = dx / d, nz = dz / d, meu = r.massa / (1 + r.massa);
      e.x -= nx * falta * meu; e.z -= nz * falta * meu; r.x += nx * falta * (1 - meu); r.z += nz * falta * (1 - meu);
      e.x = limitar(e.x, C.xMin, C.xMax); r.x = limitar(r.x, -2.1, 2.1);
      if (nz > 0.6) e.vz = Math.min(e.vz, Math.max(r.vz, 0.6) + 0.1);           // bati nas costas dele
      if (nz < -0.6) r.vz = Math.min(r.vz, e.vz);
      if ((this.batidas[r.id] || -9) > this.tempo - 1.1) continue;
      this.batidas[r.id] = this.tempo; this.esbarrar(r, dx, nx);
    }
    // o empurrão pode ter encostado alguém em outro: confere de novo sem gerar nova batida
    this.rivais.separar(this);
  }

  esbarrar(r, dx, nx) {
    const e = this.eu, s = this.sorteio, lado = Math.abs(dx) < 0.03 ? s.sinal() : Math.sign(dx), p = S.empurrao;
    const forte = r.cfg.jeito.empurra ? 1.15 : 1;
    this.sabao.empurrar(lado * s.entre(p.corredorMin, p.corredorMax) * forte * (0.35 + 0.65 * Math.abs(nx)), s.entre(0.02, 0.07));
    e.esbarrao = C.esbarraoTempo; e.vx -= lado * 0.35;
    if (r.estado === 'correr') r.gesto = { nome: 'empurrao_leve', t: 0.666 };
    this.eventos.push({ tipo: 'esbarrao', id: r.id, lado, x: (e.x + r.x) / 2, z: (e.z + r.z) / 2 });
  }

  equilibrar(dt) {
    const e = this.eu, sb = this.sabao;
    const p = this.pocas.find((q) => e.z > q.z0 && e.z < q.z1 && e.x > q.x0 && e.x < q.x1) || null;
    if (p) {
      sb.molhado = S.tempoMolhado;
      if (p !== e.poca) { sb.empurrar(S.empurrao.poca * this.sorteio.sinal()); this.eventos.push({ tipo: 'poca', x: e.x, z: e.z }); }
    }
    e.poca = p;
    const lado = sb.passo(dt, this.tempo, e.aLat, e.aFrente || 0, Math.cos(e.passada * 2) * (e.vz / C.velNormal) ** 2);
    if (!lado) return;
    if (this.chances > 0) { this.chances--; this.salvar = { t: 0 }; this.eventos.push({ tipo: 'quase' }); return; }
    this.terminar('queda');
  }

  terminar(como) { this.fim = como; this.eventos.push({ tipo: 'fim', como, lado: this.sabao.caiu }); }

  calcularPosicao() { return 1 + this.rivais.lista.reduce((n, r) => n + (!r.fora && r.z > this.eu.z ? 1 : 0), 0); }
  verPosicao() {
    const p = this.calcularPosicao();
    if (p !== this.posicao) { this.eventos.push({ tipo: 'posicao', antes: this.posicao, agora: p }); this.posicao = p; }
  }
  get distancia() { return Math.max(0, this.eu.z - this.eu.zInicio); }
}
