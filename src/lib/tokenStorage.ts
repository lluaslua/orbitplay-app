/**
 * Onde o token de acesso fica.
 *
 * - **App desktop (Electron):** no processo main, em memória e, com "Lembrar login", cifrado pelo sistema
 *   (`window.orbit.token`). O renderer NÃO tem o valor: guarda só um marcador (`SESSAO_NO_MAIN`) para saber
 *   que há sessão, e o main troca o marcador pelo token de verdade no `Authorization` das requisições à API.
 *   Um XSS na interface não consegue levar o token embora (auditoria S-03).
 * - **Navegador:** `localStorage` com "Lembrar login", `sessionStorage` sem ele (some ao fechar a janela).
 *   Aqui o token é legível por JavaScript, então a defesa é não ter XSS (CSP, React sem HTML cru) e o token
 *   ter validade curta e ser revogável (logout).
 *
 * O token NUNCA é guardado em outro lugar (o store do Zustand não o persiste).
 */
import { STORAGE_KEYS } from '@/utils/constants';

/**
 * No desktop o renderer só sabe que existe sessão. O valor vai no `Authorization` só para o interceptor do
 * axios e os guardas de "tem token?" continuarem funcionando; o main o troca pelo token real antes de enviar.
 */
export const SESSAO_NO_MAIN = 'sessao-no-main';

let sessaoNoMain = false;

function seguro<T>(fn: () => T, padrao: T): T {
  try {
    return fn();
  } catch {
    return padrao;
  }
}

/**
 * Pergunta ao main se há sessão antes de o app montar. Um token que uma versão anterior deixou no
 * `localStorage` é entregue ao main (que o guarda cifrado) e some do navegador.
 */
export async function restaurarToken(): Promise<void> {
  if (!window.orbit?.token) return;
  const antigo = seguro(() => localStorage.getItem(STORAGE_KEYS.token), null);
  if (antigo) {
    seguro(() => localStorage.removeItem(STORAGE_KEYS.token), undefined);
    sessaoNoMain = await window.orbit.token.salvar(antigo, true).catch(() => false);
    return;
  }
  sessaoNoMain = await window.orbit.token.carregar().catch(() => false);
}

export function getToken(): string | null {
  if (window.orbit?.token) return sessaoNoMain ? SESSAO_NO_MAIN : null;
  return seguro(() => sessionStorage.getItem(STORAGE_KEYS.token) ?? localStorage.getItem(STORAGE_KEYS.token), null);
}

/**
 * Guarda o token. No desktop a promessa só resolve quando o main já o tem: a próxima requisição (o `/auth/me`
 * logo depois do login) depende disso.
 */
export async function setToken(token: string, remember: boolean): Promise<void> {
  // Só o armazenamento do navegador: no desktop o `salvar` do main já troca o token (um `apagar` antes correria com ele).
  limparNavegador();
  if (window.orbit?.token) {
    sessaoNoMain = await window.orbit.token.salvar(token, remember).catch(() => false);
    return;
  }
  seguro(() => {
    (remember ? localStorage : sessionStorage).setItem(STORAGE_KEYS.token, token);
  }, undefined);
}

/**
 * Esquece a sessão. Com `apiUrl` (logout de verdade), o main revoga o token na API antes de apagá-lo: sessão
 * vencida não precisa disso, só logout.
 */
export function clearToken(apiUrl?: string): void {
  const haviaSessao = sessaoNoMain;
  sessaoNoMain = false;
  if (haviaSessao || apiUrl) void window.orbit?.token?.apagar(apiUrl).catch(() => undefined);
  limparNavegador();
}

function limparNavegador(): void {
  seguro(() => {
    sessionStorage.removeItem(STORAGE_KEYS.token);
    localStorage.removeItem(STORAGE_KEYS.token);
  }, undefined);
}
