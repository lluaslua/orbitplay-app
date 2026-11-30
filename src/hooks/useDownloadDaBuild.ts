import { useEffect, useState } from 'react';
import { baixarArquivo, urlDaApi } from '@/lib/api';
import type { BuildDownloadInfo } from '@/types';

/**
 * Download da build do teste. No Electron o main grava em partes no disco e
 * avisa o progresso; no navegador o arquivo vem inteiro e é salvo nos downloads.
 * Sair do tutorial cancela (no navegador) ou para de acompanhar (no desktop).
 */
const baixandoNoDesktop = new Map<string, Promise<string>>();

export function useDownloadDaBuild(testId: string | undefined, info: BuildDownloadInfo | undefined, semBuild: boolean) {
  const [progresso, setProgresso] = useState(0);
  const [estado, setEstado] = useState<'baixando' | 'pronto' | 'erro'>('baixando');
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (semBuild) {
      setProgresso(1);
      setEstado('pronto');
      return;
    }
    if (!testId || !info) return;

    let ativo = true;
    const falhou = (motivo: unknown) => {
      if (!ativo) return;
      setErro((motivo as { message?: string })?.message ?? 'Não foi possível baixar a build.');
      setEstado('erro');
    };
    setEstado('baixando');
    setErro(null);
    setProgresso(0);

    const orbit = window.orbit;
    if (orbit) {
      const parar = orbit.builds.aoProgredir((aviso) => {
        if (ativo && aviso.testId === testId) setProgresso(aviso.fracao);
      });
      // Um download por teste: remontar a tela (ou o StrictMode) não abre um segundo no mesmo arquivo.
      let baixando = baixandoNoDesktop.get(testId);
      if (!baixando) {
        // O main pergunta à API o nome, o endereço e o hash da build, com o token dele: o renderer só diz qual teste.
        baixando = orbit.builds
          .baixar({ testId, apiUrl: urlDaApi('') })
          .finally(() => baixandoNoDesktop.delete(testId));
        baixandoNoDesktop.set(testId, baixando);
      }
      baixando.then(() => {
        if (!ativo) return;
        setProgresso(1);
        setEstado('pronto');
      }, falhou);

      return () => {
        ativo = false;
        parar();
      };
    }

    const controle = new AbortController();
    baixarArquivo(info.downloadPath, {
      onProgresso: (fracao) => ativo && setProgresso(fracao),
      totalEsperado: info.sizeMb * 1024 * 1024,
      signal: controle.signal,
    }).then((arquivo) => {
      if (!ativo) return;
      const url = URL.createObjectURL(arquivo);
      const link = document.createElement('a');
      link.href = url;
      link.download = info.fileName;
      link.click();
      // Revogar na hora pode cancelar o download em alguns navegadores: ele começa de forma assíncrona.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setProgresso(1);
      setEstado('pronto');
    }, (motivo) => !controle.signal.aborted && falhou(motivo));

    return () => {
      ativo = false;
      controle.abort();
    };
  }, [testId, info, semBuild, tentativa]);

  return { progresso, estado, erro, tentarDeNovo: () => setTentativa((atual) => atual + 1) };
}
