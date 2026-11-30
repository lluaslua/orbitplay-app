import { app, BrowserWindow, shell, ipcMain, dialog, session, type IpcMainInvokeEvent } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { baixarBuild, type PedidoDeBuild } from './builds';
import { politicaDeProducao } from './csp';
import { abrirJogo, alternarRecurso, estadoDoJogo, finalizarJogo, type PedidoDeJogo } from './jogo';
import { registrarEsquemaDoApp, servirApp } from './protocolo';
import { ajustarSobreposicao, fecharSobreposicao } from './sobreposicao';
import { apiOrigin, ESQUEMA_DO_LINK, imagensOrigem, remetenteConfiavel, rotaDoLink, rotaDosArgumentos, URL_DO_APP, urlDoApp } from './seguranca';
import { apagarToken, carregarToken, salvarToken, tokenDaSessao } from './token';
import { getAvailableUpdate, runInstaller } from './updater';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// dist-electron/main.js  ->  raiz do projeto/app empacotado
process.env.APP_ROOT = path.join(__dirname, '..');

const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist');
const PUBLIC_DIR = VITE_DEV_SERVER_URL
  ? path.join(process.env.APP_ROOT, 'public')
  : RENDERER_DIST;

// O esquema `app://` (S-05) tem de ser registrado antes de o app ficar pronto.
registrarEsquemaDoApp();

let mainWindow: BrowserWindow | null = null;

/** Rota pedida por um link `orbitplay://` que chegou antes de a janela existir (app fechado quando o link foi aberto). */
let rotaPendente: string | null = rotaDosArgumentos(process.argv);

/** A base da interface: o dev server ou o `app://orbitplay` empacotado. */
const baseDoApp = () => VITE_DEV_SERVER_URL ?? URL_DO_APP;

/** Abre uma rota do app (ex.: `/reset-password?token=...`) na janela, ou guarda até ela existir. */
function abrirRota(rota: string) {
  if (!mainWindow) {
    rotaPendente = rota;
    return;
  }
  void mainWindow.loadURL(`${baseDoApp()}#${rota}`);
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/**
 * A janela tem duas formas, e é o Figma que manda nisso.
 *
 * No login (`181:8146`) o app é um cartão fixo de 926×619 com cantos de 24 e
 * **sem barra de título** — só minimizar e fechar, no canto do próprio cartão
 * (`1148:3357`); maximizar não faz sentido numa janela travada. Depois de entrar, os frames
 * passam a desenhar a barra `OrbitPlay v1.0.0.2 | View | Help` com minimizar,
 * maximizar e fechar, e a janela vira o app inteiro, redimensionável.
 *
 * Quem troca é o renderer, quando a sessão muda (`window:set-mode`).
 */
const LOGIN = { width: 926, height: 619 };
const APP = { width: 1440, height: 900, minWidth: 1180, minHeight: 720 };

/**
 * Posição e tamanho da janela antes de maximizar.
 *
 * O `unmaximize` do Electron costuma restaurar sozinho, mas aqui a janela também
 * é redimensionada por código (`aplicarModo`) e alterna `resizable` — e no
 * Windows isso pode zerar essa memória, fazendo o restaurar cair no tamanho
 * padrão em vez de voltar ao que o usuário tinha deixado. Então o valor é
 * guardado explicitamente na ida e reaplicado na volta.
 *
 * Guarda o retângulo inteiro, não só a largura e a altura: restaurar no tamanho
 * certo mas no canto errado seria igualmente irritante.
 */
let janelaAntesDeMaximizar: Electron.Rectangle | null = null;

function aplicarModo(modo: 'login' | 'app') {
  if (!mainWindow) return;

  // A janela vai ser remodelada por código: o tamanho anterior perde o sentido.
  janelaAntesDeMaximizar = null;

  // Redimensionar uma janela travada não faz nada no Windows: destrava primeiro.
  mainWindow.setResizable(true);
  if (mainWindow.isMaximized()) mainWindow.unmaximize();

  if (modo === 'login') {
    // O mínimo cai antes do tamanho, senão o Windows ignora o encolhimento.
    mainWindow.setMinimumSize(LOGIN.width, LOGIN.height);
    mainWindow.setSize(LOGIN.width, LOGIN.height);
    mainWindow.center();
    mainWindow.setResizable(false);
    mainWindow.setMaximizable(false);
    return;
  }

  mainWindow.setSize(APP.width, APP.height);
  mainWindow.setMinimumSize(APP.minWidth, APP.minHeight);
  mainWindow.center();
  mainWindow.setMaximizable(true);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    // Abre no formato do login; o renderer chama `window:set-mode` se já houver
    // sessão salva, e aí a janela cresce.
    width: LOGIN.width,
    height: LOGIN.height,
    resizable: false,
    maximizable: false,
    show: false,
    /**
     * Transparente por causa do canto arredondado do login.
     *
     * O Windows 10 (que é o alvo aqui) não arredonda janela sem moldura como o
     * 11 faz — o canto tem que vir do CSS, e para o canto do CSS aparecer a
     * janela precisa ser transparente por baixo. Por isso o fundo escuro é
     * pintado pelo `body`, não pelo `backgroundColor` da janela.
     */
    transparent: true,
    backgroundColor: '#00000000',
    title: 'OrbitPlay',
    icon: path.join(PUBLIC_DIR, 'icons/orbitplay-logo.png'),
    // A barra de título é desenhada pelo app (componente TitleBar, node 291:1260
    // no Figma), então a nativa sai. Os botões de janela vão pelo IPC do preload.
    frame: false,
    autoHideMenuBar: true,
    webPreferences: {
      // .cjs, não .mjs: ver o comentário em vite.config.ts sobre o preload.
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      // O preload só usa `contextBridge` e `ipcRenderer` (permitidos no sandbox): o renderer não toca em Node.
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());

  /*
   * A restauração é tratada no evento, não no handler do botão: assim vale
   * também quando quem restaura é o Windows (Win+Seta para baixo, duplo clique
   * na barra), que não passa pelo nosso IPC. O evento dispara depois de o
   * sistema ter terminado de restaurar, então `setBounds` aqui não corre contra
   * a animação.
   */
  mainWindow.on('unmaximize', () => {
    if (!janelaAntesDeMaximizar) return;
    mainWindow?.setBounds(janelaAntesDeMaximizar);
    janelaAntesDeMaximizar = null;
  });

  // Links externos abrem no browser do sistema, nunca dentro do app (só https; nada de file:, javascript: etc.).
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });

  // A janela nunca navega para fora do app (um link ou redirecionamento não troca a interface por outra página).
  mainWindow.webContents.on('will-navigate', (evento, url) => {
    if (!urlDoApp(url)) evento.preventDefault();
  });
  mainWindow.webContents.on('will-redirect', (evento, url) => {
    if (!urlDoApp(url)) evento.preventDefault();
  });
  mainWindow.webContents.on('will-attach-webview', (evento) => evento.preventDefault());

  if (VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(`${VITE_DEV_SERVER_URL}${rotaPendente ? `#${rotaPendente}` : ''}`);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    void mainWindow.loadURL(`${URL_DO_APP}${rotaPendente ? `#${rotaPendente}` : ''}`);
  }
  rotaPendente = null;

  mainWindow.on('closed', () => {
    mainWindow = null;
    // A sobreposição sozinha seguraria o app aberto (`window-all-closed` espera todas as janelas).
    fecharSobreposicao();
  });
}

// ---------------------------------------------------------------------------
// IPC (mockado no MVP - fica pronto para o backend/plugin real depois)
// ---------------------------------------------------------------------------
/**
 * Todo canal passa por aqui: só a nossa interface (o quadro principal, no
 * `index.html` empacotado) fala com o main. Um iframe ou outra página não.
 */
function handleSeguro<A extends unknown[], R>(canal: string, tratador: (evento: IpcMainInvokeEvent, ...args: A) => R) {
  ipcMain.handle(canal, (evento, ...args) => {
    if (!remetenteConfiavel(evento)) throw new Error('Origem não confiável.');
    return tratador(evento, ...(args as A));
  });
}

handleSeguro('app:get-version', () => app.getVersion());

handleSeguro('app:get-platform', () => process.platform);

const FILTROS_PADRAO: Electron.FileFilter[] = [{ name: 'Builds', extensions: ['zip', 'exe', 'apk', 'dmg'] }];
/** Filtros vindos do renderer só valem se forem nomes e extensões simples. */
function filtrosValidos(filtros: unknown): filtros is Electron.FileFilter[] {
  return (
    Array.isArray(filtros) &&
    filtros.every(
      (f) =>
        f && typeof f.name === 'string' && Array.isArray(f.extensions) && f.extensions.every((x: unknown) => typeof x === 'string' && /^[\w*]+$/.test(x)),
    )
  );
}

handleSeguro('dialog:select-file', async (_e, filters?: unknown) => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: filtrosValidos(filters) ? filters : FILTROS_PADRAO,
  });
  return result.canceled ? null : result.filePaths[0];
});

/**
 * Atualização: o main apenas responde "existe versão nova?" e "abra o instalador".
 * A decisão fica na interface — o main nunca dispara um .exe por conta própria.
 */
handleSeguro('update:check', () => getAvailableUpdate());
handleSeguro('update:install', (_e, file: string) => runInstaller(file));

/** O token de acesso vive no main (ver `token.ts`): o renderer só guarda, pergunta se há sessão e esquece. */
handleSeguro('token:salvar', (_e, token: unknown, lembrar: unknown) => salvarToken(token, lembrar));
handleSeguro('token:carregar', () => carregarToken());
handleSeguro('token:apagar', (_e, apiUrl?: unknown) => apagarToken(apiUrl));

/** Build do teste: baixa para `userData/builds` com progresso (ver `builds.ts`). */
handleSeguro('build:baixar', (e, pedido: PedidoDeBuild) => baixarBuild(pedido, e.sender));

/** O jogo do teste: abre a build baixada e acompanha até fechar (ver `jogo.ts`). */
handleSeguro('jogo:abrir', (e, pedido: PedidoDeJogo) => abrirJogo(pedido, e.sender));
handleSeguro('jogo:estado', (_e, testId: string) => estadoDoJogo(testId));
/** A sobreposição por cima do jogo: "Finalizar teste", microfone/webcam e o tamanho do que ela desenhou. */
handleSeguro('jogo:finalizar', () => finalizarJogo());
handleSeguro('jogo:alternar', (_e, recurso: unknown, ligado: unknown) => alternarRecurso(recurso, ligado));
handleSeguro('sobreposicao:ajustar', (_e, largura: unknown, altura: unknown) => ajustarSobreposicao(largura, altura));

handleSeguro('window:minimize', () => mainWindow?.minimize());
handleSeguro('window:toggle-maximize', () => {
  if (!mainWindow) return false;

  if (mainWindow.isMaximized()) {
    // Quem devolve o tamanho é o listener de `unmaximize`, logo acima.
    mainWindow.unmaximize();
    return false;
  }

  // Anota antes de maximizar: depois, `getBounds` já devolveria a tela inteira.
  janelaAntesDeMaximizar = mainWindow.getBounds();
  mainWindow.maximize();
  return true;
});
handleSeguro('window:close', () => mainWindow?.close());
handleSeguro('window:set-mode', (_e, modo: unknown) => (modo === 'login' || modo === 'app' ? aplicarModo(modo) : undefined));

// Duas instâncias disputariam `userData/builds` e o acompanhamento do jogo: a segunda só traz a primeira para a frente.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // O link do e-mail (`orbitplay://...`) chega à instância que já está aberta pelos argumentos da segunda.
  app.on('second-instance', (_evento, argumentos) => {
    const rota = rotaDosArgumentos(argumentos);
    if (rota) return abrirRota(rota);
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  // macOS entrega o link por este evento (não pelos argumentos).
  app.on('open-url', (evento, url) => {
    evento.preventDefault();
    const rota = rotaDoLink(url);
    if (rota) abrirRota(rota);
  });

  // Instalado, o app é quem abre `orbitplay://`; em desenvolvimento não se registra nada no sistema.
  if (app.isPackaged) app.setAsDefaultProtocolClient(ESQUEMA_DO_LINK);

  app.whenReady().then(() => {
    // Por padrão o Electron concede qualquer permissão (câmera, notificação, localização...).
    // Aqui só a nossa interface pode usar mídia, e o vídeo do tutorial pode ir para tela cheia.
    session.defaultSession.setPermissionRequestHandler((_wc, permissao, responder, detalhes) => {
      responder((permissao === 'media' && urlDoApp(detalhes.requestingUrl)) || permissao === 'fullscreen');
    });
    session.defaultSession.setPermissionCheckHandler((_wc, permissao, origem) =>
      (permissao === 'media' && urlDoApp(origem)) || permissao === 'fullscreen',
    );
    // O `Authorization` das requisições à API é do main (S-03): o renderer manda um marcador e o token de
    // verdade entra aqui. Só para a API configurada, e nunca no preflight do CORS (ele não leva credencial).
    session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${apiOrigin()}/*`] }, (detalhes, responder) => {
      const token = tokenDaSessao();
      const cabecalhos = { ...detalhes.requestHeaders };
      if (token && detalhes.method !== 'OPTIONS') cabecalhos.Authorization = `Bearer ${token}`;
      responder({ requestHeaders: cabecalhos });
    });
    // A interface empacotada sai de `app://orbitplay` (S-05), com a CSP também por cabeçalho (S-09) só nela:
    // o iframe do YouTube e as respostas da API não levam a nossa.
    if (!VITE_DEV_SERVER_URL) servirApp(RENDERER_DIST, politicaDeProducao(apiOrigin(), imagensOrigem()));
    createWindow();
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
