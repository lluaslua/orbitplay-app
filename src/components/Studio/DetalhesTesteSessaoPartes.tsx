import { useState } from 'react';
import { Ban, HelpCircle, Info, PartyPopper, RefreshCw, Search } from 'lucide-react';
import { BotoesExportar } from '@/components/Common/BotoesExportar';
import { Button, Input, SelectField, Table, TableFooter, TableHeader, TableRow, Tag } from '@/components/UI';
import { ModalConfirmacao } from '@/components/Studio/Acessos/ModalConfirmacao';
import { useAnularSessao, usePedirReteste, useSession } from '@/hooks/useReports';
import type { ApiError, ReportInsight, SessionDetail } from '@/types';
import { cn, formatNumber, matchesSearch } from '@/utils/helpers';

export function Classificacao({ classification }: { classification: SessionDetail['classification'] }) {
  return (
    <>
      <div className="flex flex-col">
        <span className="text-subtitle text-white">Classificação da IA</span>
        <span className="text-caption text-orbit-muted">Lorem ipsulum</span>
      </div>

      <div className="flex flex-wrap gap-6">
        <Campo rotulo="Arquétipo">
          <Tag tone={classification.archetypeTone}>{classification.archetype}</Tag>
        </Campo>
        <Campo rotulo="Tipo de jogador">
          <Tag tone="amber">{classification.playerType}</Tag>
        </Campo>
        <Campo rotulo="Nota da avaliação">
          <Numero valor={classification.score} />
        </Campo>
        <Campo rotulo="Fator diversão">
          <Numero valor={classification.funFactor} />
        </Campo>
        <Campo rotulo="Engajamento">
          <span className="text-[24px] font-bold text-white">
            {Math.round(classification.engagement * 100)}%
          </span>
        </Campo>
        <Campo rotulo="Insights do teste">
          <span className="text-[24px] font-bold text-white">{classification.insights}</span>
        </Campo>
      </div>
    </>
  );
}

export function Avaliacao({ evaluation }: { evaluation: SessionDetail['evaluation'] }) {
  return (
    <>
      <div className="flex items-center gap-6">
        <span className="flex items-center gap-2 text-subtitle text-white">
          <Info className="size-6" />
          Avaliação de teste
        </span>
        <span className="flex-1" />
        <BotoesExportar quantidade={1} />
      </div>

      <Campo rotulo="Nota da avaliação">
        <Numero valor={evaluation.score} />
      </Campo>

      <Table transparente>
        <TableHeader>
          <span className="flex-1">Critério</span>
          <span className="flex-1">Nota</span>
          <span className="flex-1">Observação</span>
        </TableHeader>

        {evaluation.criteria.map((criterio) => (
          <TableRow key={criterio.name}>
            <span className="flex-1 text-graphic text-white">{criterio.name}</span>
            <span className="flex-1 text-graphic text-white">
              {criterio.score.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}
            </span>
            <span className="flex-1 text-graphic text-white">{criterio.note}</span>
          </TableRow>
        ))}
      </Table>
    </>
  );
}

export function Telemetria({ telemetry }: { telemetry: SessionDetail['telemetry'] }) {
  return (
    <>
      <div className="flex items-center gap-6">
        <span className="flex items-center gap-2 text-subtitle text-white">
          <Info className="size-6" />
          Gatilhos e eventos de telemetria
        </span>

        <span className="flex-1" />

        <span className="flex items-center gap-1">
          <span className="relative">
            <img src="./icons/figma/plugin-mark.svg" alt="" className="size-9" />
            <img
              src="./icons/figma/plugin-sparkle.svg"
              alt=""
              className="absolute left-[21px] top-[3.4px] h-[16.8px] w-[18px]"
            />
          </span>
          <span className="text-[28.8px] text-white">
            <strong className="font-bold">Orbit</strong>Plug-in
          </span>
        </span>

        <BotoesExportar quantidade={1} />
      </div>

      <div className="flex w-[852px] max-w-full gap-6">
        <Campo rotulo="Gatilhos registrados">
          <span className="text-[24px] font-bold text-white">{telemetry.triggers}</span>
        </Campo>
        <Campo rotulo="Sugestões gerados">
          <span className="text-[24px] font-bold text-white">{telemetry.suggestions}</span>
        </Campo>
      </div>

      <Table transparente>
        <TableHeader>
          <span className="flex-1">Gatilho</span>
          <span className="flex-1">Momento</span>
          <span className="flex-1">Duração</span>
          <span className="flex-1">Reação</span>
          <span className="flex-1">Insight da IA</span>
        </TableHeader>

        {telemetry.events.map((evento) => (
          <TableRow key={evento.id} className="text-graphic text-white">
            <span className="flex-1">{evento.trigger}</span>
            <span className="flex-1">{evento.at}</span>
            <span className="flex-1">{evento.duration}</span>
            <span className="flex-1">{evento.reaction}</span>
            <span className="flex-1">{evento.insight}</span>
          </TableRow>
        ))}

        <TableFooter className="text-caption text-white">
          Mostrando 1-{telemetry.events.length} de {formatNumber(telemetry.total)} registros.
          Atualizado há 1 minuto
        </TableFooter>
      </Table>
    </>
  );
}

export function Insights({ insights }: { insights: ReportInsight[] }) {
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('');

  const categorias = [...new Set(insights.map((item) => item.category))];
  const filtrados = insights.filter(
    (item) =>
      (matchesSearch(item.title, busca) || matchesSearch(item.text, busca)) &&
      (categoria === '' || item.category === categoria),
  );

  return (
    <>
      <span className="flex items-center gap-2 text-subtitle text-white">
        <Info className="size-6" />
        Insights de IA
        <span className="text-caption text-orbit-muted">Análise automática do OrbitPlay</span>
      </span>

      <div className="flex items-end gap-6">
        <Input
          label="Buscar"
          className="w-[415px]"
          value={busca}
          onChange={(evento) => setBusca(evento.target.value)}
          placeholder="Digite..."
          iconRight={<Search />}
        />

        <span className="flex-1" />
        <BotoesExportar quantidade={3} />

        <SelectField
          label="Filtrar por categoria"
          className="w-[415px]"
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

      <div className="grid grid-cols-2 folgado:grid-cols-3 figma:grid-cols-4 gap-6">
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
    </>
  );
}

export function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
      <span className="text-body text-orbit-muted">{rotulo}</span>
      {children}
    </div>
  );
}

export function Numero({ valor }: { valor: number }) {
  return (
    <span className="text-[24px] font-bold text-white">
      {valor.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}
    </span>
  );
}


export function AcoesDaSessao({ sessionId }: { sessionId: string }) {
  const sessao = useSession(sessionId);
  const anular = useAnularSessao(sessionId);
  const retestar = usePedirReteste(sessionId);
  const [confirmar, setConfirmar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const jaAvaliada = !!sessao.data && sessao.data.rewardStatus !== 'PENDING';

  function recusar() {
    anular.mutate(undefined, {
      onSuccess: () => {
        setConfirmar(false);
        setAviso('Sessão recusada. A recompensa não entrou no saldo.');
      },
      onError: (erro) => {
        setConfirmar(false);
        setAviso((erro as ApiError).message);
      },
    });
  }

  function convidar() {
    setAviso(null);
    retestar.mutate(undefined, {
      onSuccess: (convite) => setAviso(convite.testTitle),
      onError: (erro) => setAviso((erro as ApiError).message),
    });
  }

  return (
    <>
      <div className="flex items-center justify-end gap-6">
        <Acao icone={<HelpCircle className="size-6" />}>Ajuda</Acao>
        {!jaAvaliada && (
          <Acao icone={<Ban className="size-6" />} destrutiva disabled={anular.isPending} onClick={() => setConfirmar(true)}>
            Pedir anulação do teste
          </Acao>
        )}
        <Acao icone={<RefreshCw className="size-6" />} disabled={retestar.isPending} onClick={convidar}>
          Solicitar novo teste
        </Acao>

        <Button variant="nightfall" title="Ainda não disponível">
          Agradeçer teste!
          <PartyPopper className="size-6" />
        </Button>
      </div>
      {aviso && <p className="text-right text-body text-white">{aviso}</p>}
      <ModalConfirmacao
        aberto={confirmar}
        onOpenChange={setConfirmar}
        selo="alerta"
        titulo="Pedir anulação"
        descricao="Recusar esta sessão? A recompensa não entra no saldo."
        acao="Recusar"
        carregando={anular.isPending}
        onConfirmar={recusar}
      />
    </>
  );
}

export function Acao({
  icone,
  children,
  destrutiva,
  onClick,
  disabled,
}: {
  icone: React.ReactNode;
  children: React.ReactNode;
  destrutiva?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={onClick ? undefined : 'Ainda não disponível'}
      className={cn(
        'flex items-center gap-1 text-button hover:underline disabled:opacity-60',
        destrutiva ? 'text-orbit-error-l' : 'text-orbit-blue',
      )}
    >
      {children}
      {icone}
    </button>
  );
}
