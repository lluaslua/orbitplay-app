import { app, net, type WebContents } from 'electron';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';

/**
 * Download da build do teste pelo app do tester (Tela 16).
 *
 * O arquivo vai em partes direto para o disco (a build pode ter GB), em
 * `userData/builds/<teste>/`, com o progresso avisado ao renderer. No fim o
 * sha256 é o que a API publica — o main busca, não confia no renderer — e arquivo diferente é apagado.
 *
 * Quem abre o jogo é `jogo.ts`, e só com o clique do tester no "Iniciar Jogo!":
 * o app nunca executa sozinho uma build que veio de terceiros.
 */
export interface PedidoDeBuild {
  testId: string;
  /** A base da API (`VITE_API_URL`): só a origem é conferida; nome, hash e endereço do arquivo vêm da API. */
  apiUrl: string;
}

import { urlDaApi } from './seguranca';
import { tokenDaSessao } from './token';

export const pastaDasBuilds = () => path.join(app.getPath('userData'), 'builds');

/** O que a API publica sobre a build do teste. Quem pergunta é o main, com o token dele (S-02/S-03). */
export interface BuildPublicada {
  fileName: string;
  sha256: string;
  downloadPath: string;
}

export async function buscarBuildPublicada(apiUrl: string, testId: string): Promise<BuildPublicada> {
  if (!/^[\w-]+$/.test(testId)) throw new Error('Teste inválido.');
  // O token só vai para a API configurada, nunca para um endereço vindo do renderer.
  if (!urlDaApi(apiUrl)) throw new Error('Endereço da API inválido.');
  const token = tokenDaSessao();
  if (!token) throw new Error('Sessão expirada. Entre de novo.');
  const resposta = await net.fetch(`${apiUrl}/player/tests/${testId}/build`, { headers: { Authorization: `Bearer ${token}` } });
  const info = (await resposta.json().catch(() => null)) as { fileName?: unknown; sha256?: unknown; downloadPath?: unknown } | null;
  // Sem o hash da API não há como saber se o arquivo é o publicado: não baixa nem executa.
  if (!resposta.ok || typeof info?.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(info.sha256)) {
    throw new Error('Não foi possível confirmar a assinatura (SHA-256) da build; download recusado.');
  }
  if (typeof info.fileName !== 'string' || typeof info.downloadPath !== 'string') throw new Error('A API não informou o arquivo da build.');
  return { fileName: path.basename(info.fileName) || 'build', sha256: info.sha256.toLowerCase(), downloadPath: info.downloadPath };
}

export async function baixarBuild(pedido: PedidoDeBuild, janela: WebContents): Promise<string> {
  const publicada = await buscarBuildPublicada(pedido.apiUrl, pedido.testId);
  const url = `${pedido.apiUrl.replace(/\/+$/, '')}${publicada.downloadPath}`;
  if (!urlDaApi(url)) throw new Error('Endereço de download inválido.');

  const pasta = path.join(pastaDasBuilds(), pedido.testId);
  const destino = path.join(pasta, publicada.fileName);
  await mkdir(pasta, { recursive: true });

  const resposta = await net.fetch(url, { headers: { Authorization: `Bearer ${tokenDaSessao()}` } });
  if (!resposta.ok || !resposta.body) throw new Error(`O download falhou (${resposta.status}).`);

  const total = Number(resposta.headers.get('content-length')) || 0;
  const hash = createHash('sha256');
  const arquivo = createWriteStream(destino);
  let recebidos = 0;
  let ultimoAviso = 0;

  try {
    const leitor = resposta.body.getReader();
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      hash.update(value);
      recebidos += value.length;
      if (!arquivo.write(value)) await new Promise<void>((pronto) => arquivo.once('drain', () => pronto()));

      // Um aviso a cada ~250ms basta para a barra andar sem inundar o IPC.
      const agora = Date.now();
      if (total && agora - ultimoAviso > 250) {
        ultimoAviso = agora;
        janela.send('build:progresso', { testId: pedido.testId, fracao: recebidos / total });
      }
    }
    await new Promise<void>((pronto, falhou) => arquivo.end((erro?: Error | null) => (erro ? falhou(erro) : pronto())));
  } catch (erro) {
    arquivo.destroy();
    await rm(destino, { force: true });
    throw erro;
  }

  if (hash.digest('hex').toLowerCase() !== publicada.sha256) {
    await rm(destino, { force: true });
    throw new Error('O arquivo baixado não confere com a build do teste. Tente de novo.');
  }

  janela.send('build:progresso', { testId: pedido.testId, fracao: 1 });
  return destino;
}
