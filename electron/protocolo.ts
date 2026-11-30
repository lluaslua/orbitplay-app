import { net, protocol } from 'electron';
import { pathToFileURL } from 'node:url';
import { arquivoDoApp, ESQUEMA_DO_APP, HOST_DO_APP } from './seguranca';

/**
 * Registra o esquema `app://`. Precisa rodar ANTES do `app.whenReady()`. `standard` e `secure` fazem a página se
 * comportar como https (URLs relativas, `crypto.randomUUID`, câmera e microfone só em contexto seguro).
 */
export function registrarEsquemaDoApp(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: ESQUEMA_DO_APP, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);
}

/**
 * Serve a interface empacotada (a pasta `dist`) em `app://orbitplay/...`. Só atende o host do app e só arquivos de
 * dentro de `raiz`; o `index.html` sai com a CSP de produção por cabeçalho (S-09), já que o `webRequest` não é
 * garantido para esquema próprio.
 */
export function servirApp(raiz: string, politica: string): void {
  protocol.handle(ESQUEMA_DO_APP, async (pedido) => {
    const url = new URL(pedido.url);
    if (url.host !== HOST_DO_APP) return new Response('Não encontrado', { status: 404 });
    const arquivo = arquivoDoApp(raiz, url.pathname);
    if (!arquivo) return new Response('Caminho inválido', { status: 403 });
    const resposta = await net.fetch(pathToFileURL(arquivo).toString());
    if (!arquivo.toLowerCase().endsWith('.html')) return resposta;
    const cabecalhos = new Headers(resposta.headers);
    cabecalhos.set('Content-Security-Policy', politica);
    return new Response(resposta.body, { status: resposta.status, statusText: resposta.statusText, headers: cabecalhos });
  });
}
