import { useParams } from 'react-router-dom';
import { Info, Sparkles } from 'lucide-react';
import { BotoesExportar } from '@/components/Common/BotoesExportar';
import { PageHeading } from '@/components/Common/PageHeading';
import { Card, ErrorState, SkeletonCard, Tag } from '@/components/UI';
import { useGame } from '@/hooks/useGames';
import { useSessionDetail } from '@/hooks/useReports';
import { ROUTES } from '@/utils/constants';
import { cn, formatCountdown } from '@/utils/helpers';
import { Classificacao, Avaliacao, Telemetria, Insights, AcoesDaSessao } from './DetalhesTesteSessaoPartes';

/**
 * TELA 12 — Detalhamento de uma sessão. Figma: frame `329:9178`.
 *
 * É o zoom numa linha da tabela do relatório: a gravação com a transcrição
 * anotada pela IA, a classificação do testador, as notas por critério, os
 * gatilhos de telemetria e os insights daquela sessão.
 */
export function DetalhesTesteSessao() {
  const { testId, sessionId } = useParams<{ testId: string; sessionId: string }>();
  const sessao = useSessionDetail(testId, sessionId);
  const jogo = useGame(sessao.data?.gameId);

  if (sessao.isError) {
    return <ErrorState description="Não conseguimos carregar a sessão." onRetry={() => sessao.refetch()} />;
  }

  if (sessao.isLoading || !sessao.data) return <SkeletonCard />;

  const dados = sessao.data;
  const disponivel = jogo.data?.status === 'ACTIVE';
  const prazo = jogo.data?.endsAt ? formatCountdown(jogo.data.endsAt) : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        trilha={[
          { label: 'Home', to: ROUTES.studio.home },
          { label: 'jogos', to: ROUTES.studio.games },
          { label: 'Configuração', to: ROUTES.studio.game(dados.gameId) },
          { label: 'Novo teste' },
        ]}
        titulo="Detalhes do Teste"
      />

      <Card className="gap-6 p-8">
        {/* Identificação */}
        <div className="flex gap-6">
          <img
            src={jogo.data?.bannerUrl ?? ''}
            alt=""
            className="h-[230px] w-[560px] max-w-[45%] shrink-0 rounded-xl object-cover"
          />

          <div className="flex min-w-0 flex-1 flex-col gap-6">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <h2 className="shrink-0 text-headline text-white">{jogo.data?.name ?? 'Jogo'}</h2>
              <Tag font="sans" size="sm" tone={disponivel ? 'emerald-soft' : 'ruby-soft'}>
                {disponivel ? 'Disponível' : 'Indisponível'}
              </Tag>
              <Tag font="sans" size="sm" tone="veil">
                <img src="./icons/figma/game-clock.svg" alt="" className="size-3" />
                {prazo ? `Termina em ${prazo}` : 'Terminado'}
              </Tag>
              <span className="flex-1" />
              <BotoesExportar quantidade={2} />
            </div>

            <div className="flex items-center gap-6">
              <span className="text-headline-mobile text-white">{dados.testName}</span>
              <Tag tone="topaz">{dados.testKind}</Tag>
            </div>
          </div>
        </div>

        <h3 className="flex items-baseline gap-2">
          <span className="text-headline text-white">Sua sessão</span>
          <span className="text-headline-mobile text-orbit-muted">#{dados.id}</span>
        </h3>

        {/* Gravação + transcrição anotada */}
        <div className="flex flex-col gap-6 folgado:flex-row">
          <div className="relative h-[397px] w-[706px] max-w-full shrink-0 overflow-hidden rounded-xl">
            <img src={jogo.data?.bannerUrl ?? ''} alt="" className="size-full object-cover" />
            <img
              src="./icons/figma/tutorial-play.svg"
              alt=""
              className="absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2"
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="flex items-center gap-2 text-subtitle text-white">
              <Info className="size-6" />
              Transcrição + Analise de IA
            </p>

            <ol className="flex max-h-[360px] flex-col gap-2 overflow-y-auto pr-2">
              {dados.transcript.map((fala) => (
                <li key={fala.at} className="flex flex-col gap-1">
                  <span className="flex gap-2 text-body text-white">
                    <span className="shrink-0 font-bold">{fala.at}</span>
                    <span>{fala.text}</span>
                  </span>
                  {fala.aiNote && (
                    <span
                      className={cn(
                        'flex items-center gap-2 pl-14 text-body',
                        // Positivo em verde, o resto em laranja — como no arquivo.
                        fala.aiNote.includes('positiva') ? 'text-orbit-g-emerald' : 'text-orbit-orange',
                      )}
                    >
                      <Sparkles className="size-4 shrink-0" />
                      {fala.aiNote}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>

        <hr className="border-orbit-border" />

        <Classificacao classification={dados.classification} />

        <hr className="border-orbit-border" />

        <Avaliacao evaluation={dados.evaluation} />

        <hr className="border-orbit-border" />

        <Telemetria telemetry={dados.telemetry} />

        <hr className="border-orbit-border" />

        <Insights insights={dados.insights} />

        <AcoesDaSessao sessionId={dados.id} />
      </Card>
    </div>
  );
}
