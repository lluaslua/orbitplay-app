import { BrowserWindow, screen } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { acompanharJanelaDoJogo, type EstadoDaJanelaDoJogo } from './janelaDoJogo';
import { URL_DO_APP, urlDoApp } from './seguranca';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * A sobreposição do jogo (Tela 17): uma janelinha própria, sempre por cima, com o
 * tempo de jogo e o "Finalizar teste".
 *
 * O jogo é outro processo, com a janela dele — o painel dentro da janela do
 * OrbitPlay ficava escondido atrás dele. Esta janela é transparente, não pega o
 * foco (o teclado continua no jogo) e tem o tamanho exato do conteúdo: o que
 * sobrasse de área transparente engoliria os cliques que são do jogo.
 *
 * Ela fica dentro da janela do jogo, no canto inferior esquerdo, e acompanha a janela
 * quando o jogador a move ou redimensiona (`janelaDoJogo.ts`). Some quando o jogo é
 * minimizado ou quando outro programa está na frente — não cobre o que o jogador
 * está usando. Se a janela do jogo não é encontrada, vai para o canto do monitor.
 *
 * Mostra por cima de jogo em janela ou em tela cheia sem borda; tela cheia
 * exclusiva (a que troca a resolução do monitor) o Windows não deixa cobrir.
 */
export interface DadosDaSobreposicao {
  /** Quando o cronômetro da sessão começou (`Date.now()`), para o relógio da janela. */
  inicioMs: number;
  tela: boolean;
  microfone: boolean;
  webcam: boolean;
  /** Onde estão os executáveis do jogo: é por aí que se acha a janela dele. */
  pasta: string;
}

/** Distância da borda inferior da janela do jogo. */
const MARGEM = 24;
const LARGURA_INICIAL = 367;
const ALTURA_INICIAL = 90;
const MIN = 24;
const MAX_LARGURA = 600;
const MAX_ALTURA = 400;
/** Sem achar a janela do jogo por todo esse tempo, a sobreposição vai para o canto do monitor em vez de sumir. */
const SEM_JANELA_MS = 6_000;

let janela: BrowserWindow | null = null;
let pararAcompanhamento: (() => void) | null = null;

/** O que se sabe agora: o tamanho do conteúdo, onde está o jogo e se a janela já pode aparecer. */
const estado = {
  largura: LARGURA_INICIAL,
  altura: ALTURA_INICIAL,
  jogo: null as EstadoDaJanelaDoJogo | null,
  /** Desde quando não há janela do jogo (para o plano B do canto do monitor). */
  semJanelaDesde: Date.now(),
  pronta: false,
};

/** A URL da interface na rota da sobreposição; `urlDoApp` ignora o hash, então ela continua sendo "a nossa". */
function urlDaSobreposicao(dados: DadosDaSobreposicao): string {
  const base = process.env.VITE_DEV_SERVER_URL ?? URL_DO_APP;
  const consulta = new URLSearchParams({
    inicio: String(Math.round(dados.inicioMs)),
    tela: dados.tela ? '1' : '0',
    microfone: dados.microfone ? '1' : '0',
    webcam: dados.webcam ? '1' : '0',
  });
  return `${base}#/sobreposicao?${consulta}`;
}

/** Canto inferior esquerdo de `area`, para uma janela do tamanho do conteúdo. */
function noCanto(area: Electron.Rectangle): Electron.Rectangle {
  return { x: area.x, y: area.y + area.height - estado.altura - MARGEM, width: estado.largura, height: estado.altura };
}

/**
 * Onde a janela deve ficar agora, ou `null` se deve ficar escondida: em cima da janela do jogo quando ela é a da frente;
 * no canto do monitor se não há janela do jogo há tempo demais (ou fora do Windows, onde não se acompanha).
 */
function destino(): Electron.Rectangle | null {
  const jogo = estado.jogo;
  if (process.platform !== 'win32') return noCanto(screen.getPrimaryDisplay().workArea);
  if (!jogo) return null;
  if (jogo.retangulo) return jogo.emFoco ? noCanto(jogo.retangulo) : null;
  // Minimizada: de propósito, nada. Sem janela nenhuma: depois de um tempo, o canto do monitor.
  if (jogo.minimizada) return null;
  return Date.now() - estado.semJanelaDesde >= SEM_JANELA_MS ? noCanto(screen.getPrimaryDisplay().workArea) : null;
}

function atualizar(): void {
  if (!janela || janela.isDestroyed() || !estado.pronta) return;
  const alvo = destino();
  if (!alvo) {
    if (janela.isVisible()) janela.hide();
    return;
  }
  const atual = janela.getBounds();
  if (atual.x !== alvo.x || atual.y !== alvo.y || atual.width !== alvo.width || atual.height !== alvo.height) {
    janela.setBounds(alvo);
  }
  if (!janela.isVisible()) {
    janela.showInactive();
    // Reafirma o topo: depois de esconder e mostrar, o Windows pode ter recolocado a janela abaixo do jogo.
    janela.setAlwaysOnTop(true, 'screen-saver');
  }
}

export function abrirSobreposicao(dados: DadosDaSobreposicao): void {
  fecharSobreposicao();
  estado.largura = LARGURA_INICIAL;
  estado.altura = ALTURA_INICIAL;
  estado.jogo = null;
  estado.semJanelaDesde = Date.now();
  estado.pronta = false;

  const nova = new BrowserWindow({
    ...noCanto(screen.getPrimaryDisplay().workArea),
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    // Sem foco: clicar no botão não tira o teclado do jogo.
    focusable: false,
    show: false,
    title: 'OrbitPlay',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  janela = nova;

  // Acima de jogo em tela cheia sem borda.
  nova.setAlwaysOnTop(true, 'screen-saver');
  nova.once('ready-to-show', () => {
    estado.pronta = true;
    atualizar();
  });
  nova.on('closed', () => {
    if (janela === nova) janela = null;
  });

  // Como a janela principal: nunca navega para fora do app nem abre outra janela.
  nova.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  nova.webContents.on('will-navigate', (evento, url) => {
    if (!urlDoApp(url)) evento.preventDefault();
  });
  nova.webContents.on('will-redirect', (evento, url) => {
    if (!urlDoApp(url)) evento.preventDefault();
  });
  nova.webContents.on('will-attach-webview', (evento) => evento.preventDefault());

  pararAcompanhamento = acompanharJanelaDoJogo(dados.pasta, (jogo) => {
    // Perdeu a janela agora: o relógio do plano B recomeça daqui.
    if (!jogo.retangulo && !jogo.minimizada && estado.jogo?.retangulo) estado.semJanelaDesde = Date.now();
    estado.jogo = jogo;
    atualizar();
  });
  // O plano B do canto do monitor depende do tempo passar, não só de a janela mudar.
  const relogio = setInterval(atualizar, 1_000);
  nova.once('closed', () => clearInterval(relogio));

  void nova.loadURL(urlDaSobreposicao(dados));
}

/** A interface diz o tamanho do que desenhou (o aviso some ao fechar); a janela acompanha, ancorada embaixo à esquerda. */
export function ajustarSobreposicao(largura: unknown, altura: unknown): void {
  if (typeof largura !== 'number' || typeof altura !== 'number' || !Number.isFinite(largura) || !Number.isFinite(altura)) return;
  estado.largura = Math.min(Math.max(Math.ceil(largura), MIN), MAX_LARGURA);
  estado.altura = Math.min(Math.max(Math.ceil(altura), MIN), MAX_ALTURA);
  atualizar();
}

export function fecharSobreposicao(): void {
  pararAcompanhamento?.();
  pararAcompanhamento = null;
  if (janela && !janela.isDestroyed()) janela.destroy();
  janela = null;
}
