import type { PlayStatus } from './gameplay';

/**
 * API exposta pelo preload do Electron (`electron/preload.ts`).
 *
 * A forma e declarada aqui em vez de importada do preload para manter o
 * projeto do renderer independente do projeto TS do processo main.
 */
export interface OrbitApi {
  isElectron: true;
  getVersion: () => Promise<string>;
  getPlatform: () => Promise<string>;
  selectFile: (filters?: { name: string; extensions: string[] }[]) => Promise<string | null>;
  window: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    close: () => Promise<void>;
    /** `login` = cartão fixo de 926×619; `app` = janela cheia e redimensionável. */
    setMode: (mode: 'login' | 'app') => Promise<void>;
  };
  /** O token de acesso vive no processo main: o renderer guarda, pergunta se há sessão e esquece. */
  token: {
    salvar: (token: string, lembrar: boolean) => Promise<boolean>;
    /** Há uma sessão (lembrada ou ainda em memória no main)? O valor do token nunca volta. */
    carregar: () => Promise<boolean>;
    /** Com o endereço da API, o main revoga o token lá antes de esquecê-lo (logout). */
    apagar: (apiUrl?: string) => Promise<void>;
  };
  builds: {
    baixar: (pedido: { testId: string; apiUrl: string }) => Promise<string>;
    aoProgredir: (callback: (progresso: { testId: string; fracao: number }) => void) => () => void;
  };
  jogo: {
    abrir: (pedido: {
      testId: string;
      participationId: string;
      comControle: boolean;
      apiUrl: string;
      gravacao: { tela: boolean; microfone: boolean; webcam: boolean };
      segundosDecorridos: number;
    }) => Promise<void>;
    estado: (testId: string) => Promise<{ aberto: boolean }>;
    /** Encerra o jogo; o resto é o mesmo de quem o fechou (`aoFechar`, depois a avaliação). */
    finalizar: () => Promise<void>;
    /** Microfone ou webcam ligados/desligados na sobreposição. */
    alternar: (recurso: 'microfone' | 'webcam', ligado: boolean) => Promise<void>;
    aoAlternar: (
      callback: (aviso: { testId: string; recurso: 'microfone' | 'webcam'; ligado: boolean }) => void,
    ) => () => void;
    /** `status` é `null` quando a API não respondeu ao fechamento. */
    aoFechar: (callback: (aviso: { testId: string; status: PlayStatus | null }) => void) => () => void;
  };
  /** A janelinha por cima do jogo: diz ao main o tamanho do que desenhou. */
  sobreposicao: {
    ajustar: (largura: number, altura: number) => Promise<void>;
  };
  update: {
    check: () => Promise<{ version: string; file: string } | null>;
    install: (file: string) => Promise<string | null>;
  };
}

declare global {
  /**
   * Versão do `package.json`, injetada pelo Vite em tempo de build
   * (ver o `define` em `vite.config.ts`).
   *
   * Precisa ficar DENTRO de `declare global`: este arquivo tem `export {}` no
   * fim, o que o torna um módulo — no topo, a declaração teria escopo local e o
   * resto do projeto não a enxergaria.
   */
  const __VERSAO_DO_APP__: string;

  interface Window {
    /** `undefined` quando o app roda no browser. */
    orbit?: OrbitApi;
  }
}

export {};
