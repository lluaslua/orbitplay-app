import { useParams } from 'react-router-dom';
import { LockupPlugin } from '@/components/Common/LockupPlugin';
import { BotoesExportar } from '@/components/Common/BotoesExportar';
import { PageHeading } from '@/components/Common/PageHeading';
import { Card, ErrorState, SkeletonCard, Tag } from '@/components/UI';
import { useGame } from '@/hooks/useGames';
import { usePluginReport } from '@/hooks/useReports';
import { ROUTES } from '@/utils/constants';
import { formatCountdown } from '@/utils/helpers';
import { BlocoGatilhos, BlocoHeatmap, BlocoInsights, Campo } from './RelatorioPluginPartes';

/**
 * TELA 13 — Relatório do plug-in de telemetria. Figma: frame `427:3376`.
 *
 * Três blocos sob o cabeçalho do jogo: o heatmap de um mapa gravado, o
 * detalhamento de um gatilho e a grade de insights de IA. Os dois primeiros têm
 * a mesma anatomia — dois números, um seletor e duas colunas de cards roláveis.
 */
export function RelatorioPlugin() {
  const { testId } = useParams<{ testId: string }>();
  const relatorio = usePluginReport(testId);
  const jogo = useGame(relatorio.data?.gameId);

  if (relatorio.isError) {
    return (
      <ErrorState
        description="Não conseguimos carregar a telemetria."
        onRetry={() => relatorio.refetch()}
      />
    );
  }

  if (relatorio.isLoading || !relatorio.data) return <SkeletonCard />;

  const dados = relatorio.data;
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
        titulo="Telemetria"
      />

      <Card className="gap-6 p-8">
        <LockupPlugin />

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

        <hr className="border-orbit-border" />

        <div className="flex gap-6">
          <Campo rotulo="Sessões analisadas" valor={dados.geral.sessions} />
          <Campo rotulo="Heatmaps" valor={dados.geral.heatmaps} />
          <Campo rotulo="gatilhos ativos" valor={dados.geral.activeTriggers} />
          <Campo rotulo="Descobertas" valor={dados.geral.findings} />
          <Campo rotulo="Sugestões de IA" valor={dados.geral.suggestions} />
        </div>

        <hr className="border-orbit-border" />

        <BlocoHeatmap heatmap={dados.heatmap} />

        <hr className="border-orbit-border" />

        <BlocoGatilhos triggers={dados.triggers} />

        <hr className="border-orbit-border" />

        <BlocoInsights insights={dados.insights} />
      </Card>
    </div>
  );
}
