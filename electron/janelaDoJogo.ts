import { screen } from 'electron';
import { spawn } from 'node:child_process';
import path from 'node:path';

/**
 * Onde está a janela do jogo, para a sobreposição ficar em cima dela (Tela 17).
 *
 * Só no Windows. Um PowerShell fica de pé, sem janela, e a cada 250ms diz qual é a maior
 * janela visível dos processos da pasta do jogo (o executável da build e o que ele abrir),
 * se ela está minimizada e se é a janela da frente. O script lê o `ORBITPLAY_PASTA_DO_JOGO`
 * do ambiente (nunca é montado com o caminho dentro do texto) e sai sozinho se o app morrer.
 *
 * O retângulo vem em pixels físicos (o script se declara ciente de DPI) e aqui vira o
 * tamanho em DIP, que é o que o Electron usa para posicionar janelas.
 */
export interface EstadoDaJanelaDoJogo {
  /** Onde o jogo está, em DIP; `null` se ainda não há janela dele ou se ela está minimizada. */
  retangulo: Electron.Rectangle | null;
  minimizada: boolean;
  /** A janela da frente é do jogo. Se outro programa está na frente, a sobreposição não deve cobri-lo. */
  emFoco: boolean;
}

const INTERVALO_MS = 250;

const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class Sonda {
  delegate bool Enumerador(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(Enumerador cb, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int size);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint acesso, bool herda, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder nome, ref int tamanho);
  static Dictionary<uint, bool> doJogo = new Dictionary<uint, bool>();
  static string prefixo = "";
  public static void Iniciar(string pasta) { SetProcessDPIAware(); prefixo = pasta.TrimEnd('\\') + "\\"; }
  public static void EsquecerProcessos() { doJogo.Clear(); }
  // O executável do processo está na pasta do jogo? Perguntado uma vez por processo (um número de processo pode ser reaproveitado, por isso o cache é limpo de vez em quando).
  static bool DoJogo(uint pid) {
    bool sim;
    if (doJogo.TryGetValue(pid, out sim)) return sim;
    sim = false;
    IntPtr h = OpenProcess(0x1000, false, pid);
    if (h != IntPtr.Zero) {
      var nome = new StringBuilder(1024); int n = nome.Capacity;
      if (QueryFullProcessImageName(h, 0, nome, ref n)) sim = nome.ToString().StartsWith(prefixo, StringComparison.OrdinalIgnoreCase);
      CloseHandle(h);
    }
    doJogo[pid] = sim;
    return sim;
  }
  public static string Sondar() {
    uint pf; GetWindowThreadProcessId(GetForegroundWindow(), out pf);
    int emFoco = DoJogo(pf) ? 1 : 0;
    IntPtr melhor = IntPtr.Zero; long area = 0; bool minimizada = false; RECT rm = new RECT();
    EnumWindows(delegate (IntPtr h, IntPtr l) {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (!IsWindowVisible(h) || !DoJogo(pid)) return true;
      int oculta; DwmGetWindowAttribute(h, 14, out oculta, 4);
      if (oculta != 0) return true;
      if (IsIconic(h)) { minimizada = true; return true; }
      RECT r;
      if (DwmGetWindowAttribute(h, 9, out r, 16) != 0 && !GetWindowRect(h, out r)) return true;
      long a = (long)(r.R - r.L) * (r.B - r.T);
      if (a > area) { area = a; melhor = h; rm = r; }
      return true;
    }, IntPtr.Zero);
    if (melhor != IntPtr.Zero) return "ok " + rm.L + " " + rm.T + " " + (rm.R - rm.L) + " " + (rm.B - rm.T) + " " + emFoco;
    return minimizada ? "min 0 0 0 0 " + emFoco : "nenhuma 0 0 0 0 " + emFoco;
  }
}
'@
[Sonda]::Iniciar($env:ORBITPLAY_PASTA_DO_JOGO)
$pai = [int]$env:ORBITPLAY_PID_DO_APP
$i = 0
while ($true) {
  if ($i % 80 -eq 0) {
    [Sonda]::EsquecerProcessos()
    if (-not (Get-Process -Id $pai -ErrorAction SilentlyContinue)) { break }
  }
  [Console]::Out.WriteLine([Sonda]::Sondar())
  [Console]::Out.Flush()
  $i++
  Start-Sleep -Milliseconds ${INTERVALO_MS}
}
`;

/** Lê uma linha do script (`ok x y largura altura emFoco`, `min ...` ou `nenhuma ...`). Exportada para teste. */
export function lerLinha(linha: string): EstadoDaJanelaDoJogo | null {
  const [tipo, x, y, largura, altura, foco] = linha.trim().split(' ');
  const numeros = [x, y, largura, altura].map(Number);
  if ((tipo !== 'ok' && tipo !== 'min' && tipo !== 'nenhuma') || numeros.some((n) => !Number.isFinite(n))) return null;
  const emFoco = foco === '1';
  if (tipo !== 'ok') return { retangulo: null, minimizada: tipo === 'min', emFoco };
  const fisico = { x: numeros[0], y: numeros[1], width: numeros[2], height: numeros[3] };
  return { retangulo: screen.screenToDipRect(null, fisico), minimizada: false, emFoco };
}

/**
 * Começa a acompanhar a janela do jogo na `pasta`; `aoMudar` roda quando algo muda (não a cada 250ms).
 * Devolve a função que para. Fora do Windows não há o que acompanhar: nunca chama `aoMudar`.
 */
export function acompanharJanelaDoJogo(pasta: string, aoMudar: (estado: EstadoDaJanelaDoJogo) => void): () => void {
  if (process.platform !== 'win32') return () => undefined;

  const powershell = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const filho = spawn(
    powershell,
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')],
    {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
      // É o nosso script, não o jogo de terceiros: o ambiente inteiro (o `Add-Type` precisa do TEMP para compilar).
      env: { ...process.env, ORBITPLAY_PASTA_DO_JOGO: pasta, ORBITPLAY_PID_DO_APP: String(process.pid) },
    },
  );

  let pendente = '';
  let ultimo = '';
  filho.stdout.setEncoding('utf8');
  filho.stdout.on('data', (pedaco: string) => {
    pendente += pedaco;
    const linhas = pendente.split(/\r?\n/);
    pendente = linhas.pop() ?? '';
    for (const linha of linhas) {
      if (linha === ultimo) continue;
      ultimo = linha;
      const estado = lerLinha(linha);
      if (estado) aoMudar(estado);
    }
  });
  filho.on('error', () => undefined);

  return () => {
    filho.stdout.removeAllListeners('data');
    filho.kill();
  };
}
