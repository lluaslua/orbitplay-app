import { app, net, safeStorage } from 'electron';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { urlDaApi } from './seguranca';

/**
 * O token de acesso mora AQUI, no processo main (auditoria S-03): o renderer nunca o recebe de volta.
 *
 * - Em memória, enquanto o app está aberto: é o que o main injeta no `Authorization` das requisições à
 *   API (ver `main.ts`) e usa nos downloads e no acompanhamento do jogo.
 * - Com "Lembrar login", também cifrado pelo sistema (DPAPI no Windows, Keychain no macOS): o arquivo
 *   em disco não vale nada fora desta conta do sistema, ao contrário do `localStorage`.
 *
 * O renderer só diz "guarde este token" (uma vez, no login) e "esqueça". Um XSS na interface até pode
 * pedir requisições à API enquanto o app está aberto, mas não leva o token embora.
 */
let tokenEmMemoria: string | null = null;

function arquivo(): string {
  return path.join(app.getPath('userData'), 'sessao.bin');
}

/** O token da sessão para uso do próprio main (downloads, jogo). `null` sem login. */
export function tokenDaSessao(): string | null {
  return tokenEmMemoria;
}

/** Guarda o token na sessão do main e, com "Lembrar login", cifrado em disco. */
export async function salvarToken(token: unknown, lembrar: unknown): Promise<boolean> {
  if (typeof token !== 'string' || !token || token.length > 4096) return false;
  tokenEmMemoria = token;
  if (lembrar === true && safeStorage.isEncryptionAvailable()) {
    await mkdir(path.dirname(arquivo()), { recursive: true });
    await writeFile(arquivo(), safeStorage.encryptString(token), { mode: 0o600 });
  } else {
    await rm(arquivo(), { force: true });
  }
  return true;
}

/** No boot: carrega o token lembrado para a memória. Devolve só se há sessão, nunca o valor. */
export async function carregarToken(): Promise<boolean> {
  if (tokenEmMemoria) return true;
  if (!safeStorage.isEncryptionAvailable()) return false;
  try {
    tokenEmMemoria = safeStorage.decryptString(await readFile(arquivo()));
    return true;
  } catch {
    return false;
  }
}

/**
 * Esquece o token. Se o renderer passa o endereço da API (logout de verdade, não sessão vencida), o main
 * revoga o token lá antes de apagar: o renderer não tem o valor para fazer isso, e fazer no main evita
 * a corrida entre "apagar" e "mandar o logout".
 */
export async function apagarToken(apiUrl?: unknown): Promise<void> {
  const token = tokenEmMemoria;
  if (token && urlDaApi(apiUrl)) {
    await net
      .fetch(`${apiUrl}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
      .catch(() => undefined);
  }
  tokenEmMemoria = null;
  await rm(arquivo(), { force: true });
}
