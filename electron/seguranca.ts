import type { IpcMainInvokeEvent } from 'electron';
import path from 'node:path';

/**
 * Origem da API, fixada em tempo de build (`VITE_API_URL`, ver vite.config.ts).
 * O processo principal NUNCA confia num endereço de API vindo do renderer:
 * um XSS na interface não pode mandar o app baixar de (ou enviar o token para)
 * um servidor qualquer, nem baixar um executável de lá.
 */
declare const __API_ORIGIN__: string;

export function apiOrigin(): string {
  return typeof __API_ORIGIN__ === 'string' && __API_ORIGIN__ ? __API_ORIGIN__ : 'http://localhost:3333';
}

/** Origem do bucket de imagens (`VITE_IMAGENS_ORIGEM`), fixada em tempo de build; vazia quando a API serve as imagens. */
declare const __IMAGENS_ORIGEM__: string;

export function imagensOrigem(): string {
  return typeof __IMAGENS_ORIGEM__ === 'string' ? __IMAGENS_ORIGEM__ : '';
}

/** A URL aponta para a API configurada (mesma origem e, em produção, https)? */
export function urlDaApi(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    const alvo = new URL(url);
    const origem = new URL(apiOrigin());
    const local = alvo.hostname === 'localhost' || alvo.hostname === '127.0.0.1';
    return alvo.origin === origem.origin && (alvo.protocol === 'https:' || local);
  } catch {
    return false;
  }
}

/**
 * O app empacotado roda no protocolo próprio `app://orbitplay` (auditoria S-05), não em `file://`: uma página
 * `.html` de uma build de estúdio extraída em `userData` nunca tem essa origem, e o CORS da API recebe
 * `app://orbitplay` em vez do `null` de `file://`.
 */
export const ESQUEMA_DO_APP = 'app';
export const HOST_DO_APP = 'orbitplay';
export const URL_DO_APP = `${ESQUEMA_DO_APP}://${HOST_DO_APP}/index.html`;

/**
 * Arquivo de `raiz` que o pedido `app://orbitplay/<caminho>` quer, ou `null` se o caminho sai da pasta
 * (`..`, caminho absoluto, `%2e%2e`, barra invertida). `/` vira o `index.html`.
 */
export function arquivoDoApp(raiz: string, caminho: string): string | null {
  let relativo: string;
  try {
    relativo = decodeURIComponent(caminho);
  } catch {
    return null;
  }
  if (relativo === '/' || relativo === '') relativo = '/index.html';
  if (relativo.includes('\0') || relativo.includes('\\')) return null;
  const base = path.resolve(raiz);
  const arquivo = path.resolve(base, '.' + relativo);
  return arquivo.startsWith(base + path.sep) ? arquivo : null;
}

/**
 * A URL é a nossa interface: o `index.html` empacotado, em `app://orbitplay` (só ele), ou, em
 * desenvolvimento, a origem EXATA do dev server (`startsWith` aceitaria `http://localhost:5173.evil.com`).
 * Query e hash (`#/rota` do HashRouter) não contam.
 */
export function urlDoApp(url: unknown): boolean {
  if (typeof url !== 'string' || !url) return false;
  try {
    const alvo = new URL(url);
    const dev = process.env.VITE_DEV_SERVER_URL;
    if (dev) return alvo.origin === new URL(dev).origin;
    return alvo.protocol === `${ESQUEMA_DO_APP}:` && alvo.host === HOST_DO_APP && alvo.pathname === '/index.html';
  } catch {
    return false;
  }
}

/** O pedido de IPC veio da nossa interface (e do quadro principal, não de um iframe), e não de outra página? */
export function remetenteConfiavel(evento: IpcMainInvokeEvent): boolean {
  const quadro = evento.senderFrame;
  return !!quadro && quadro === evento.sender.mainFrame && urlDoApp(quadro.url);
}
