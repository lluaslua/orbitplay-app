import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, MoreVertical, Search } from 'lucide-react';
import { BotoesExportar } from '@/components/Common/BotoesExportar';
import { caixaCampo, Card, CardHeader, CardLink, CardTitle, IconButton, Input, SelectField, Table, TableFooter, TableHeader, TableRow, Tag } from '@/components/UI';
import { api } from '@/lib/api';
import type { ApiError, ReportInsight, ReportSessionRow } from '@/types';
import { ROUTES } from '@/utils/constants';
import { cn, formatDate, formatDuration, formatNumber, matchesSearch } from '@/utils/helpers';

/** Tabela de sessões do teste. */
export function TabelaSessoes({
  sessions,
  total,
  testId,
}: {
  sessions: ReportSessionRow[];
  total: number;
  testId?: string;
}) {
  return (
    <Table>
      <TableHeader>
        <span className="flex-1">Data</span>
        <span className="flex-1">Arquétipo</span>
        <span className="flex-1">Tipo de jogador</span>
        <span className="flex-1">Duração</span>
        <span className="flex-1">Qualidade do teste IA</span>
        <span className="flex-1">Orbit Plug-in</span>
        <span className="w-[265px] shrink-0">Ações</span>
      </TableHeader>

      {sessions.map((sessao) => (
        <TableRow key={sessao.id}>
          <span className="flex-1 text-graphic text-white">{formatDate(sessao.date)}</span>
          <span className="flex-1">
            <Tag tone={sessao.archetypeTone}>{sessao.archetype}</Tag>
          </span>
          <span className="flex-1">
            <Tag tone="amber">{sessao.playerType}</Tag>
          </span>
          <span className="flex-1 text-graphic font-bold text-white">
            {formatDuration(sessao.durationSeconds).replace(':', 'm ')}s
          </span>
          <span className="flex-1 text-graphic text-white">
            {sessao.aiScore.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}
          </span>
          <span className="flex-1">
            <Tag tone={sessao.plugin ? 'sapphire' : 'ruby'}>{sessao.plugin ? 'SIM' : 'NÃO'}</Tag>
          </span>

          <span className="flex h-9 w-[265px] shrink-0 items-center justify-end gap-2.5">
            <Link
              to={testId ? ROUTES.studio.session(testId, sessao.id) : ROUTES.studio.home}
              className="flex h-full flex-1 items-center justify-center rounded-lg bg-orbit-action-wide text-button text-white shadow-bevel"
            >
              Mostrar teste
            </Link>
            <IconButton aria-label="Mais ações" className="shrink-0">
              <MoreVertical className="size-5" />
            </IconButton>
          </span>
        </TableRow>
      ))}

      <TableFooter>
        <div className="flex flex-1 items-center gap-2 text-caption text-white">
          <span>Mostrar:</span>
          <span className={cn(caixaCampo(), 'w-[74px] text-body')}>
            {sessions.length}
          </span>
          <span>
            Mostrando 1-{sessions.length} de {formatNumber(total)} registros.
          </span>
          <span>Atualizado há 1 minuto</span>
        </div>

        <div className="flex flex-1 justify-end">
          <CardLink asChild>
            <Link to={ROUTES.studio.games}>Ir para Todos os testes</Link>
          </CardLink>
        </div>
      </TableFooter>
    </Table>
  );
}

export function nomeDoCsv(disposicao: unknown): string | null {
  const texto = typeof disposicao === 'string' ? disposicao : '';
  return /filename="([^"]+)"/.exec(texto)?.[1] ?? null;
}

/** Painel de insights com busca, filtro e exportação. */
export function CardInsights({ insights, testId }: { insights: ReportInsight[]; testId: string | undefined }) {
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('');
  const [baixando, setBaixando] = useState(false);
  const [erroCsv, setErroCsv] = useState<string | null>(null);

  const categorias = [...new Set(insights.map((item) => item.category))];

  const filtrados = insights.filter(
    (item) =>
      (matchesSearch(item.title, busca) || matchesSearch(item.text, busca)) &&
      (categoria === '' || item.category === categoria),
  );

  async function baixarCsv() {
    if (!testId || baixando) return;
    setBaixando(true);
    setErroCsv(null);
    try {
      const resposta = await api.get<Blob>(`/reports/${testId}/export`, {
        params: { format: 'csv' },
        responseType: 'blob',
      });
      const nome = nomeDoCsv(resposta.headers['content-disposition']) ?? 'relatorio.csv';
      const url = URL.createObjectURL(resposta.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = nome;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (erro) {
      setErroCsv((erro as ApiError).message);
    } finally {
      setBaixando(false);
    }
  }

  return (
    <Card className="items-end">
      <CardHeader
        action={<Info className="text-white" />}
      >
        <CardTitle>Insights de IA</CardTitle>
        <span className="text-caption text-orbit-muted">Análise automática do OrbitPlay</span>
      </CardHeader>

      <div className="flex w-full items-end gap-6">
        <Input
          label="Buscar"
          className="w-[320px]"
          value={busca}
          onChange={(evento) => setBusca(evento.target.value)}
          placeholder="Digite..."
          iconRight={<Search />}
        />

        <span className="flex-1" />

        <BotoesExportar variante="outline" rotulo="Exportar insights" aoBaixar={() => void baixarCsv()} baixando={baixando} />

        <SelectField
          label="Filtrar por categoria"
          className="w-[320px]"
          value={categoria}
          onChange={(evento) => setCategoria(evento.target.value)}
        >
          <option value="" className="bg-orbit-bg">
            Digite...
          </option>
          {categorias.map((item) => (
            <option key={item} value={item} className="bg-orbit-bg">
              {item}
            </option>
          ))}
        </SelectField>
      </div>
      {erroCsv && <p className="w-full text-right text-body text-orbit-error-l">{erroCsv}</p>}

      <div className="grid w-full grid-cols-2 folgado:grid-cols-3 figma:grid-cols-4 gap-6">
        {filtrados.map((insight) => (
          <div
            key={insight.id}
            className="flex flex-col gap-2 rounded-2xl border border-orbit-border p-4"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="text-body-bold text-white">{insight.title}</span>
              <Tag tone={insight.categoryTone}>{insight.category}</Tag>
            </span>
            <p className="text-caption text-white">{insight.text}</p>
          </div>
        ))}
      </div>

      <CardLink asChild>
        <Link to={ROUTES.studio.games}>Ir para Todos os insights de IA</Link>
      </CardLink>
    </Card>
  );
}
