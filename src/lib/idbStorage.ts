/**
 * Armazenamento assíncrono em IndexedDB para o `persist` do Zustand.
 *
 * O rascunho do teste carrega imagens em data URL (A/B de imagens): no
 * `localStorage` elas estouram a cota de ~5 MB e cada leitura reparseia tudo.
 * O IndexedDB aguenta centenas de MB e não bloqueia a tela. Sem IndexedDB
 * (teste, navegação privada restrita), cai no `localStorage`.
 */
const BANCO = 'orbitplay';
const TABELA = 'kv';

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(TABELA);
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
  });
}

async function operar<T>(modo: IDBTransactionMode, fn: (tabela: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const banco = await abrir();
  return new Promise<T>((resolve, reject) => {
    const transacao = banco.transaction(TABELA, modo);
    const pedido = fn(transacao.objectStore(TABELA));
    transacao.oncomplete = () => {
      banco.close();
      resolve(pedido.result);
    };
    transacao.onerror = () => {
      banco.close();
      reject(transacao.error);
    };
  });
}

const temIdb = () => typeof indexedDB !== 'undefined';

export const idbStorage = {
  async getItem(nome: string): Promise<string | null> {
    if (!temIdb()) return localStorage.getItem(nome);
    try {
      const valor = await operar<unknown>('readonly', (t) => t.get(nome));
      if (typeof valor === 'string') return valor;
    } catch {
      /* cai no localStorage */
    }
    // Rascunho que uma versão anterior guardou no localStorage: lê e migra no próximo `setItem`.
    return localStorage.getItem(nome);
  },
  async setItem(nome: string, valor: string): Promise<void> {
    if (!temIdb()) {
      try {
        localStorage.setItem(nome, valor);
      } catch {
        /* cota cheia */
      }
      return;
    }
    try {
      await operar('readwrite', (t) => t.put(valor, nome));
      localStorage.removeItem(nome);
    } catch {
      /* sem espaço: o rascunho só não é salvo */
    }
  },
  async removeItem(nome: string): Promise<void> {
    localStorage.removeItem(nome);
    if (!temIdb()) return;
    try {
      await operar('readwrite', (t) => t.delete(nome));
    } catch {
      /* nada a apagar */
    }
  },
};
