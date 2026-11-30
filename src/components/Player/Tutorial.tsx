import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useDownloadDaBuild } from '@/hooks/useDownloadDaBuild';
import { useAbrirJogo, useBuildDoTeste, useConsentimento, useSessionReview } from '@/hooks/usePlayer';
import { useSessaoStore } from '@/stores/sessaoStore';
import { ROUTES } from '@/utils/constants';
import { cn } from '@/utils/helpers';
import { Button } from '@/components/UI';
import { BloquearRetorno } from '@/components/Common/BloquearRetorno';
import { Bolinhas, EtapaDicas, EtapaObservar, EtapaPronto, EtapaVideo } from './TutorialEtapas';

/**
 * TELA 16 — Tutorial. Figma: `224:7273`, `224:7334`, `224:7409`, `224:7481` e
 * `224:7540`.
 *
 * É um modal de 1140px sobre a tela, não uma página inteira. São quatro etapas;
 * as duas últimas telas do arquivo são a mesma etapa em dois momentos do
 * download — com a build ainda baixando o botão fica desabilitado, e ao chegar
 * a 100% a barra fica verde e aparece "Rever tutorial".
 *
 * Enquanto o tester assiste, a build do teste baixa de verdade: no app desktop
 * vai para a pasta do OrbitPlay; no navegador, para os downloads. "Iniciar
 * Jogo!" aceita o que o teste exige, começa a sessão e, no desktop, abre o jogo.
 */

export function Tutorial() {
  const { testId } = useParams<{ testId: string }>();
  const navigate = useNavigate();

  const [etapa, setEtapa] = useState(0);
  const sessao = useSessionReview(testId);
  const participacao = sessao.data;
  const emAndamento = participacao?.status === 'IN_PROGRESS';
  const build = useBuildDoTeste(emAndamento ? testId : undefined);
  // Participação em andamento sem build (o A/B de imagens) não tem o que baixar.
  const semBuild = emAndamento && build.isError;
  const download = useDownloadDaBuild(testId, build.data, semBuild);
  const consentir = useConsentimento();
  const abrirJogo = useAbrirJogo();
  const iniciarSessao = useSessaoStore((state) => state.iniciar);

  const { progresso } = download;
  const pronto = download.estado === 'pronto';
  const ultima = etapa === 3;

  // Teste sem build (o A/B de imagens): não há o que baixar nem jogo para rodar, vai direto às perguntas.
  if (testId && emAndamento && build.isLoading) return null;
  if (testId && semBuild) return <Navigate to={ROUTES.player.summary(testId)} replace />;

  // Desistiu do teste: não há o que retomar.
  if (participacao?.status === 'ABANDONED') return <Navigate to={ROUTES.player.game(participacao.gameId)} replace />;

  // Teste já enviado: o tutorial não tem mais o que fazer, o lugar é o resultado.
  if (participacao && !emAndamento && testId) {
    return <Navigate to={ROUTES.player.result(testId)} replace />;
  }

  function sair() {
    navigate(participacao ? ROUTES.player.game(participacao.gameId) : ROUTES.player.home, { replace: true });
  }

  async function avancar() {
    if (!ultima) return setEtapa((atual) => atual + 1);
    if (!pronto || !testId || !participacao) return;

    try {
      // Clicar em "Iniciar Jogo!" é aceitar o que o teste pede: gravação, microfone e webcam.
      await consentir.mutateAsync({
        participationId: participacao.id,
        consentimento: {
          recording: participacao.requiresRecording,
          microphone: participacao.requiresMicrophone,
          webcam: participacao.requiresWebcam,
        },
      });
    } catch {
      return;
    }
    iniciarSessao(testId, participacao.id);
    // Sem build não há jogo para rodar: vai direto às perguntas.
    if (semBuild) return navigate(ROUTES.player.summary(testId));
    // No desktop o jogo abre aqui e o app passa a acompanhar; no navegador a build ficou nos downloads.
    if (window.orbit && build.data) {
      try {
        await abrirJogo.mutateAsync({ participationId: participacao.id, build: build.data });
      } catch {
        return;
      }
    }
    navigate(ROUTES.player.gameplay(testId));
  }

  const aviso =
    (sessao.error as { message?: string } | null)?.message ??
    download.erro ??
    (consentir.error as { message?: string } | null)?.message ??
    (abrirJogo.error as { message?: string } | null)?.message ??
    null;

  return (
    <div className="flex min-h-full items-center justify-center p-8">
      <BloquearRetorno />
      <div className="flex w-[1140px] max-w-full flex-col gap-6 rounded-2xl border border-orbit-dim bg-orbit-bg px-6 pb-6 pt-4">
        {/* Cabeçalho: a última etapa esconde o título, como no arquivo */}
        <div className="flex items-center justify-end pl-6 pr-4">
          {!ultima && participacao?.testName && (
            <h1 className="flex-1 text-headline text-white">Tutorial: {participacao.testName}</h1>
          )}
          <button type="button" onClick={sair} aria-label="Fechar tutorial">
            <img src="./icons/figma/tutorial-close.svg" alt="" className="size-6" />
          </button>
        </div>

        {etapa === 0 && <EtapaVideo comBuild={!semBuild} />}
        {etapa === 1 && <EtapaObservar />}
        {etapa === 2 && <EtapaDicas />}
        {etapa === 3 && <EtapaPronto />}

        <hr className="border-orbit-blue-deep" />

        <div className="flex items-center justify-end gap-6">
          {etapa === 0 && (
            <button
              type="button"
              onClick={sair}
              className="flex h-12 items-center gap-2.5 rounded-lg px-8 text-button text-orbit-blue"
            >
              Pular tutorial
              <img src="./icons/figma/tutorial-skip.svg" alt="" className="size-6 -scale-x-100" />
            </button>
          )}

          {ultima && pronto && (
            <button
              type="button"
              onClick={() => setEtapa(0)}
              className="flex h-12 items-center gap-2.5 rounded-lg px-8 text-button text-orbit-blue"
            >
              Rever tutorial
              <img src="./icons/figma/tutorial-skip.svg" alt="" className="size-6" />
            </button>
          )}

          <span className="h-0.5 flex-1" />

          {!ultima && <Bolinhas total={4} atual={etapa} />}

          {/*
            Enquanto a build baixa o botão fica cinza `orbit-faint`, que é o
            desabilitado desenhado no arquivo — diferente do cinza claro padrão
            do design system, por isso vem por `className`.
          */}
          <Button
            variant="nightfall"
            onClick={avancar}
            disabled={ultima && !pronto}
            loading={consentir.isPending || abrirJogo.isPending}
            className={cn(ultima && !pronto && 'disabled:bg-orbit-faint disabled:text-white')}
          >
            {ultima ? 'Iniciar Jogo!' : 'Próximo'}
          </Button>
        </div>

        {aviso && (
          <p className="flex items-center justify-end gap-3 text-body text-orbit-error-l">
            {aviso}
            {download.estado === 'erro' && (
              <button type="button" onClick={download.tentarDeNovo} className="text-button text-orbit-blue hover:underline">
                Tentar de novo
              </button>
            )}
          </p>
        )}

        {/* Download da build — só existe quando o teste tem build (o A/B de imagens não tem) */}
        {!semBuild && (
        <div className="flex items-center gap-1">
          <span className="font-label text-[14px] font-normal leading-[1.1] text-white">
            Baixando a build
          </span>
          <span className="h-2 flex-1 overflow-hidden rounded-[99px] bg-white">
            <span
              className={cn(
                'block h-full rounded-[40px] transition-[width]',
                pronto ? 'bg-orbit-g-emerald' : 'bg-orbit-nightfall',
              )}
              style={{ width: `${progresso * 100}%` }}
            />
          </span>
        </div>
        )}
      </div>
    </div>
  );
}
