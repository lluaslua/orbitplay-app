/**
 * CSP do build de produção, num lugar só: o `vite build` a grava na `<meta>` do `index.html` e o processo
 * principal a manda também por cabeçalho nas páginas do app. A `<meta>` sozinha depende de um regex e não
 * cobre tudo; o cabeçalho é a segunda camada (auditoria S-09).
 *
 * Sem `unsafe-inline`/`unsafe-eval` em script, e `connect-src` só na API configurada.
 */
export function politicaDeProducao(apiOrigin: string, imagensOrigem = ''): string {
  const ws = apiOrigin.replace(/^http/, 'ws');
  // Com a API guardando arquivos num bucket (STORAGE_DRIVER=s3), capas e avatares vêm da origem do bucket.
  const imagens = imagensOrigem && imagensOrigem !== apiOrigin ? ` ${imagensOrigem}` : '';
  return [
    "default-src 'self'",
    `img-src 'self' data: blob: ${apiOrigin}${imagens}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "script-src 'self'",
    `connect-src 'self' ${apiOrigin} ${ws}`,
    'frame-src https://www.youtube-nocookie.com',
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}
