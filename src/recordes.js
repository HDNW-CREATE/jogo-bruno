// Modo escolhido, melhor tempo e lista de tempos por modo, no navegador da pessoa.
const CHAVE = 'corrida-da-toalha-v1';
const vazio = () => ({ modo: 0, mudo: false, qualidade: null, tempos: {} });
export class Recordes {
  constructor() { this.d = vazio(); try { const t = JSON.parse(localStorage.getItem(CHAVE)); if (t && typeof t === 'object') this.d = { ...vazio(), ...t }; } catch { /* sem armazenamento: vale só nesta visita */ } }
  gravar() { try { localStorage.setItem(CHAVE, JSON.stringify(this.d)); } catch { /* cheio ou bloqueado */ } }
  lista(modo) { return this.d.tempos[modo] || []; }
  melhor(modo) { const l = this.lista(modo); return l.length ? l[0] : 0; }
  /** Guarda um tempo e devolve a posição dele entre todos os salvos. */
  guardar(modo, tempo) {
    const l = [...this.lista(modo), tempo].sort((a, b) => a - b), pos = l.indexOf(tempo) + 1, recorde = pos === 1 && l.length > 1, total = l.length;
    this.d.tempos[modo] = l.slice(0, 500); this.gravar(); return { pos, total, recorde: recorde || total === 1 };
  }
}
