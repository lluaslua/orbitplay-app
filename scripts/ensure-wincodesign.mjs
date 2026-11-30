/**
 * Prepara o cache do `winCodeSign` antes do electron-builder rodar.
 *
 * O electron-builder baixa esse pacote para pegar o `rcedit` (que grava ícone e
 * metadados no .exe). O .7z contém symlinks de macOS, e o Windows só permite
 * criar symlink com Modo de Desenvolvedor ligado ou terminal como administrador.
 * Sem isso a extração falha, o electron-builder tenta 4 vezes e desiste — e o
 * build termina **sem instalador**, com `win-unpacked` ainda gerado, o que faz o
 * erro passar despercebido.
 *
 * A saída é extrair aqui, excluindo `darwin*`. A pasta só serve para assinar
 * builds de macOS; nada no pacote Windows depende dela.
 *
 * O caminho do cache é `<LOCALAPPDATA>/electron-builder/Cache/winCodeSign/2.6.0`.
 * O nome é só a versão, **sem** o prefixo `winCodeSign-` que aparece na URL de
 * download — pré-extrair com o nome da URL não funciona: o app-builder ignora e
 * baixa de novo.
 *
 * Roda sozinho no `build:win`. Em macOS e Linux não faz nada.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const VERSION = '2.6.0';
const URL = `https://github.com/electron-userland/electron-builder-binaries/releases/download/winCodeSign-${VERSION}/winCodeSign-${VERSION}.7z`;

if (process.platform !== 'win32') {
  process.exit(0);
}

const cacheRoot = path.join(
  process.env.LOCALAPPDATA ?? path.join(process.env.USERPROFILE ?? '', 'AppData', 'Local'),
  'electron-builder',
  'Cache',
  'winCodeSign',
);
const target = path.join(cacheRoot, VERSION);

// `rcedit` é o que o build realmente consome: se ele está lá, o cache serve.
if (existsSync(path.join(target, 'rcedit-x64.exe'))) {
  console.log(`winCodeSign ${VERSION}: cache ok`);
  process.exit(0);
}

const archive = path.join(cacheRoot, `winCodeSign-${VERSION}.7z`);
mkdirSync(cacheRoot, { recursive: true });

/**
 * SHA-256 do `winCodeSign-2.6.0.7z`, fixado aqui (auditoria S-11): o pacote traz o `rcedit`, que roda durante o
 * build, então uma release adulterada ou um cache envenenado injetaria binário no instalador. O GitHub não publica
 * hash para esse arquivo; este valor veio de dois downloads independentes que deram o mesmo resultado.
 * Ao subir `VERSION`, recalcule com `sha256sum` e troque aqui.
 */
const SHA256_ESPERADO = 'cdaec7154dda7cc31f88d886e2489379a0625a737d610b5ae7f62a12f16743a4';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

if (!existsSync(archive)) {
  console.log(`winCodeSign ${VERSION}: baixando...`);
  const response = await fetch(URL);
  if (!response.ok) {
    console.error(`Falha ao baixar winCodeSign: HTTP ${response.status}`);
    process.exit(1);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (sha256(bytes) !== SHA256_ESPERADO) {
    console.error('Checksum do winCodeSign não confere: o arquivo baixado não é o esperado. Nada foi gravado.');
    process.exit(1);
  }
  writeFileSync(archive, bytes);
}

// O arquivo em cache também é conferido: é ele que o 7z vai extrair e o build vai executar.
if (sha256(readFileSync(archive)) !== SHA256_ESPERADO) {
  console.error(`O ${archive} não confere com o checksum esperado (cache corrompido ou adulterado). Apague-o e rode de novo.`);
  process.exit(1);
}

// O extrator 7z vem de uma dependência transitiva que mudou de pacote entre versões do electron-builder:
// usa o primeiro que existir (`7zip-bin` ou o 7z que acompanha o `electron-winstaller`).
const arq = process.arch === 'arm64' ? 'arm64' : 'x64';
const candidatos = [
  path.join(process.cwd(), 'node_modules', '7zip-bin', 'win', arq, '7za.exe'),
  path.join(process.cwd(), 'node_modules', 'electron-winstaller', 'vendor', `7z-${arq}.exe`),
  path.join(process.cwd(), 'node_modules', 'electron-winstaller', 'vendor', '7z.exe'),
];
const sevenZip = candidatos.find((caminho) => existsSync(caminho));
if (!sevenZip) {
  console.error('Nenhum extrator 7z encontrado em node_modules (7zip-bin ou electron-winstaller).');
  process.exit(1);
}

console.log(`winCodeSign ${VERSION}: extraindo sem a pasta darwin...`);
execFileSync(sevenZip, ['x', archive, `-o${target}`, '-xr!darwin*', '-y'], { stdio: 'inherit' });

if (!existsSync(path.join(target, 'rcedit-x64.exe'))) {
  console.error('winCodeSign extraído, mas rcedit-x64.exe não apareceu — build vai falhar.');
  process.exit(1);
}

console.log(`winCodeSign ${VERSION}: pronto em ${target}`);
