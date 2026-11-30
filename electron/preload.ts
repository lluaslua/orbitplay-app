import { contextBridge, ipcRenderer } from 'electron';

/**
 * Ponte segura entre o renderer (React) e o processo main.
 * Nada de `require`/Node dentro do renderer: so o que estiver exposto aqui.
 */
const orbitApi = {
  isElectron: true as const,
  getVersion: (): Promise<string> => ipcRenderer.invoke('app:get-version'),
  getPlatform: (): Promise<NodeJS.Platform> => ipcRenderer.invoke('app:get-platform'),
  selectFile: (filters?: Electron.FileFilter[]): Promise<string | null> =>
    ipcRenderer.invoke('dialog:select-file', filters),
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: (): Promise<boolean> => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    /** `login` = cartão fixo de 926×619; `app` = janela cheia e redimensionável. */
    setMode: (mode: 'login' | 'app') => ipcRenderer.invoke('window:set-mode', mode),
  },
  /**
   * O token de acesso vive no processo main (cifrado em disco com "Lembrar login"). O renderer guarda uma vez,
   * pergunta se há sessão e esquece: o valor nunca volta para ele.
   */
  token: {
    salvar: (token: string, lembrar: boolean): Promise<boolean> => ipcRenderer.invoke('token:salvar', token, lembrar),
    /** Há uma sessão lembrada? O token fica no main. */
    carregar: (): Promise<boolean> => ipcRenderer.invoke('token:carregar'),
    /** Com o endereço da API, o main revoga o token lá antes de esquecê-lo (logout). */
    apagar: (apiUrl?: string): Promise<void> => ipcRenderer.invoke('token:apagar', apiUrl),
  },
  builds: {
    /** Baixa a build do teste para o disco e devolve o caminho do arquivo. */
    baixar: (pedido: { testId: string; apiUrl: string }): Promise<string> => ipcRenderer.invoke('build:baixar', pedido),
    /** Progresso do download, de 0 a 1. Devolve a função que para de escutar. */
    aoProgredir: (callback: (progresso: { testId: string; fracao: number }) => void) => {
      const ouvinte = (_e: Electron.IpcRendererEvent, progresso: { testId: string; fracao: number }) =>
        callback(progresso);
      ipcRenderer.on('build:progresso', ouvinte);
      return () => {
        ipcRenderer.removeListener('build:progresso', ouvinte);
      };
    },
  },
  /** O jogo do teste: abre a build baixada e avisa quando ela fecha (Tela 17). */
  jogo: {
    abrir: (pedido: {
      testId: string;
      participationId: string;
      comControle: boolean;
      apiUrl: string;
      gravacao: { tela: boolean; microfone: boolean; webcam: boolean };
      segundosDecorridos: number;
    }): Promise<void> => ipcRenderer.invoke('jogo:abrir', pedido),
    estado: (testId: string): Promise<{ aberto: boolean }> => ipcRenderer.invoke('jogo:estado', testId),
    /** "Finalizar teste": encerra o jogo; o resto é o mesmo de quem o fechou (`aoFechar`, depois a avaliação). */
    finalizar: (): Promise<void> => ipcRenderer.invoke('jogo:finalizar'),
    /** Microfone ou webcam ligados/desligados na sobreposição. */
    alternar: (recurso: 'microfone' | 'webcam', ligado: boolean): Promise<void> =>
      ipcRenderer.invoke('jogo:alternar', recurso, ligado),
    aoAlternar: (callback: (aviso: { testId: string; recurso: 'microfone' | 'webcam'; ligado: boolean }) => void) => {
      const ouvinte = (
        _e: Electron.IpcRendererEvent,
        aviso: { testId: string; recurso: 'microfone' | 'webcam'; ligado: boolean },
      ) => callback(aviso);
      ipcRenderer.on('jogo:recurso', ouvinte);
      return () => {
        ipcRenderer.removeListener('jogo:recurso', ouvinte);
      };
    },
    /** `status` é o `PlayStatus` que a API devolveu ao fechar, ou `null` se ela não respondeu. */
    aoFechar: (callback: (aviso: { testId: string; status: unknown }) => void) => {
      const ouvinte = (_e: Electron.IpcRendererEvent, aviso: { testId: string; status: unknown }) => callback(aviso);
      ipcRenderer.on('jogo:fechou', ouvinte);
      return () => {
        ipcRenderer.removeListener('jogo:fechou', ouvinte);
      };
    },
  },
  /** A janelinha por cima do jogo: diz ao main o tamanho do que desenhou, para a janela ter o tamanho exato. */
  sobreposicao: {
    ajustar: (largura: number, altura: number): Promise<void> => ipcRenderer.invoke('sobreposicao:ajustar', largura, altura),
  },
  update: {
    /** `null` quando não há feed ou a versão instalada já é a mais recente. */
    check: (): Promise<{ version: string; file: string } | null> =>
      ipcRenderer.invoke('update:check'),
    /** Abre o instalador e encerra o app. Devolve a mensagem de erro, ou `null`. */
    install: (file: string): Promise<string | null> =>
      ipcRenderer.invoke('update:install', file),
  },
};

contextBridge.exposeInMainWorld('orbit', orbitApi);

export type OrbitApi = typeof orbitApi;
