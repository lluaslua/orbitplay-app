import { Link } from 'react-router-dom';
import { Info } from 'lucide-react';
import { Card, CardHeader, CardLink, CardTitle } from '@/components/UI';
import type { TestReport } from '@/types';
import { ROUTES } from '@/utils/constants';
import { formatDuration, formatNumber } from '@/utils/helpers';

/** Faixa de sete números do topo. */
export function CardGeral({ geral }: { geral: TestReport['geral'] }) {
  const campos: [string, string][] = [
    ['Total de testes', formatNumber(geral.totalTests)],
    ['Tempo médio da sessão', formatDuration(geral.avgSessionSeconds).replace(':', 'm ') + 's'],
    ['Nota média da IA', geral.aiScore.toLocaleString('pt-BR', { minimumFractionDigits: 1 })],
    ['Testadores envolvidos', formatNumber(geral.testers)],
    ['Fator diversão', geral.funFactor.toLocaleString('pt-BR', { minimumFractionDigits: 1 })],
    ['Bugs e Glitches', formatNumber(geral.bugs)],
    ['Retenção', `${Math.round(geral.retention * 100)}%`],
  ];

  return (
    <Card>
      <CardHeader action={<Info className="text-white" />}>
        <CardTitle>Geral</CardTitle>
      </CardHeader>

      <div className="flex w-full gap-6 whitespace-nowrap">
        {campos.map(([rotulo, valor]) => (
          <div key={rotulo} className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-body text-orbit-muted">{rotulo}</span>
            <span className="text-[24px] font-bold text-white">{valor}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Resumo das avaliações: três números e duas perguntas em destaque. */
export function CardAvaliacoes({ ratings }: { ratings: TestReport['ratings'] }) {
  const maior = Math.max(...ratings.scaled.distribution, 1);

  return (
    <Card className="h-[384px] items-end">
      <CardHeader action={<Info className="text-white" />}>
        <CardTitle>Avaliações</CardTitle>
      </CardHeader>

      <div className="flex w-full gap-6 whitespace-nowrap">
        <Campo rotulo="Total de perguntas" valor={String(ratings.totalQuestions)} />
        <Campo
          rotulo="Tempo médio da avaliação"
          valor={formatDuration(ratings.avgSeconds).replace(':', 'm ') + 's'}
        />
        <Campo rotulo="Taxa de desistencia" valor={`${Math.round(ratings.dropoutRate * 100)}%`} />
      </div>

      <div className="flex min-h-0 w-full flex-1 gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="flex items-center gap-2 text-body-bold text-white">
            <Info className="size-4 shrink-0" />
            {ratings.scaled.title}
          </p>

          {[...ratings.scaled.distribution].reverse().map((quantidade, indice) => {
            const nota = ratings.scaled.distribution.length - indice;

            return (
              <span key={nota} className="flex items-center gap-2">
                <span className="w-3 text-caption text-white">{nota}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/20">
                  <span
                    className="block h-full rounded-full bg-orbit-blue"
                    style={{ width: `${(quantidade / maior) * 100}%` }}
                  />
                </span>
              </span>
            );
          })}

          <p className="text-caption text-white">
            Média de {ratings.scaled.average.toLocaleString('pt-BR', { minimumFractionDigits: 1 })} ⭐
          </p>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="flex items-center gap-2 text-body-bold text-white">
            <Info className="size-4 shrink-0" />
            {ratings.open.title}
          </p>
          <p className="text-caption text-orbit-muted">{ratings.open.answers} Respostas</p>
          {ratings.open.quotes.map((frase) => (
            <p key={frase} className="text-caption text-white">
              {frase}
            </p>
          ))}
        </div>
      </div>

      <CardLink asChild>
        <Link to={ROUTES.studio.games}>Ir para Todas as avaliações</Link>
      </CardLink>
    </Card>
  );
}

/** Card laranja da telemetria, com as duas listas do plug-in. */
export function CardTelemetria({
  telemetry,
  testId,
}: {
  telemetry: TestReport['telemetry'];
  testId?: string;
}) {
  return (
    <div className="flex h-[384px] flex-col gap-4 rounded-3xl border border-orbit-orange p-6">
      <div className="flex items-center justify-between gap-6">
        <span className="text-subtitle text-white">Telemetria</span>
        <span className="flex items-center gap-1">
          <span className="relative">
            <img src="./icons/figma/plugin-mark.svg" alt="" className="size-6" />
            <img
              src="./icons/figma/plugin-sparkle.svg"
              alt=""
              className="absolute left-3.5 top-0.5 h-3 w-3.5"
            />
          </span>
          <span className="text-body text-white">
            <strong className="font-bold">Orbit</strong>Plug-in
          </span>
        </span>
      </div>

      <div className="flex gap-6 whitespace-nowrap">
        <Campo rotulo="Sessões analisadas" valor={formatNumber(telemetry.sessions)} />
        <Campo rotulo="gatilhos ativos" valor={String(telemetry.triggers)} />
        <Campo rotulo="Descobertas" valor={String(telemetry.findings)} />
        <Campo rotulo="Sugestões de IA" valor={String(telemetry.suggestions)} />
      </div>

      <div className="flex min-h-0 flex-1 gap-6">
        <ListaPlugin titulo="Principais descobertas" itens={telemetry.findingsList} />
        <ListaPlugin titulo="Sugestões de IA" itens={telemetry.suggestionsList} />
      </div>

      <div className="flex justify-end">
        <CardLink asChild>
          <Link to={testId ? ROUTES.studio.plugin(testId) : ROUTES.studio.home}>
            Ir para Orbit Plug-in
          </Link>
        </CardLink>
      </div>
    </div>
  );
}

export function ListaPlugin({ titulo, itens }: { titulo: string; itens: string[] }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <p className="flex items-center gap-1 text-body-bold text-orbit-orange">
        <img src="./icons/figma/model/telemetry-1.svg" alt="" className="size-4" />
        {titulo}
      </p>
      <ul className="flex flex-col gap-1">
        {itens.map((item) => (
          <li key={item} className="text-caption text-white">
            • {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Campo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-caption text-orbit-muted">{rotulo}</span>
      <span className="text-[20px] font-bold text-white">{valor}</span>
    </div>
  );
}

