import { useParams } from 'react-router-dom';
import { Info, Menu } from 'lucide-react';
import { PageHeading } from '@/components/Common/PageHeading';
import { GenreDonut, TestsPerWeekChart } from '@/components/Common/Charts';
import { Card, CardHeader, CardTitle, ErrorState, IconButton, SkeletonCard, Tag } from '@/components/UI';
import { CardAvaliacoes, CardGeral, CardTelemetria } from './RelatorioCards';
import { CardInsights, TabelaSessoes } from './RelatorioTabelas';
import { useReport } from '@/hooks/useReports';
import type { ReportStatus } from '@/types';
import { ROUTES } from '@/utils/constants';
import { cn } from '@/utils/helpers';

/**
 * TELA 11 — Relatório de um teste. Figma: frame `326:6452`.
 *
 * Sete blocos na ordem do arquivo: a faixa "Geral", evolução + avaliações,
 * telemetria + público, a tabela de sessões e o painel de insights de IA.
 *
 * Das cinco abas, só "Geral" tem conteúdo desenhado; as outras ficam inertes.
 */
const ABAS = ['Geral', 'Todos os testes', 'Todas as Avaliações', 'Insights de IA', 'Orbit Plug-in'];

const ESTADO_DO_RELATORIO: Record<ReportStatus, { rotulo: string; tone: 'amber' | 'topaz' | 'emerald' }> = {
  EMPTY: { rotulo: 'Sem sessões', tone: 'amber' },
  PROCESSING: { rotulo: 'Gerando relatório', tone: 'topaz' },
  READY: { rotulo: 'Pronto', tone: 'emerald' },
};

export function Relatorio() {
  const { testId } = useParams<{ testId: string }>();
  const relatorio = useReport(testId);

  if (relatorio.isError) {
    return (
      <ErrorState description="Não conseguimos carregar o relatório." onRetry={() => relatorio.refetch()} />
    );
  }

  if (relatorio.isLoading || !relatorio.data) return <SkeletonCard />;

  const dados = relatorio.data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        trilha={[
          { label: 'Home', to: ROUTES.studio.home },
          { label: 'jogos', to: ROUTES.studio.games },
          { label: 'Configuração', to: ROUTES.studio.game(dados.gameId) },
          { label: 'Meu teste' },
        ]}
        titulo="Meu teste"
      />

      {/* Identificação do teste */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-6">
          <h2 className="shrink-0 text-headline text-white">{dados.testTitle}</h2>
          <Tag tone="topaz">{dados.kind}</Tag>
          <Tag tone={ESTADO_DO_RELATORIO[dados.status].tone}>{ESTADO_DO_RELATORIO[dados.status].rotulo}</Tag>
          <span className="flex-1" />
          <IconButton aria-label="Mais ações" className="shrink-0">
            <Menu className="size-5" />
          </IconButton>
        </div>
        <p className="text-body text-white">{dados.description}</p>
      </div>

      <div className="flex items-end">
        {ABAS.map((aba, indice) => {
          const ativa = indice === 0;

          return (
            <span
              key={aba}
              className={cn('flex flex-col items-center pt-3', ativa ? 'gap-4' : 'gap-[17px]')}
              title={ativa ? undefined : 'Ainda não disponível'}
            >
              <span
                className={cn(
                  'px-3 text-center text-body',
                  ativa ? 'font-bold text-orbit-blue' : 'text-white',
                )}
              >
                {aba}
              </span>
              <span className={cn('w-full', ativa ? 'h-0.5 bg-orbit-blue' : 'h-px bg-white')} />
            </span>
          );
        })}
        <span className="h-px flex-1 bg-white" />
      </div>

      <CardGeral geral={dados.geral} />

      <div className="grid grid-cols-2 gap-6">
        <Card className="h-[384px]">
          <CardHeader action={<Info className="text-white" />}>
            <CardTitle>Evolução dos testes</CardTitle>
          </CardHeader>
          <div className="min-h-0 flex-1">
            <TestsPerWeekChart
              data={dados.evolution.map((ponto) => ({
                week: ponto.label,
                created: ponto.tests,
                finished: 0,
              }))}
              somenteCriados
            />
          </div>
        </Card>

        <CardAvaliacoes ratings={dados.ratings} />
      </div>

      <div className="grid grid-cols-2 gap-6">
        <CardTelemetria telemetry={dados.telemetry} testId={testId} />

        <Card className="h-[384px] items-end">
          <CardHeader action={<Info className="text-white" />}>
            <CardTitle>Testadores &amp; Arquétipos</CardTitle>
          </CardHeader>
          <div className="grid min-h-0 w-full flex-1 grid-cols-2">
            <GenreDonut data={dados.playerTypes} />
            <GenreDonut data={dados.archetypes} />
          </div>
        </Card>
      </div>

      <TabelaSessoes sessions={dados.sessions} total={dados.totalSessions} testId={testId} />

      <CardInsights insights={dados.insights} testId={testId} />
    </div>
  );
}


