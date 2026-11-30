import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ComunidadeJogo } from '@/components/Common/ComunidadeJogo';
import { PageHeading } from '@/components/Common/PageHeading';
import { ConquistasJogo } from '@/components/Player/ConquistasJogo';
import { ErrorState, SkeletonCard } from '@/components/UI';
import { useGame } from '@/hooks/useGames';
import { useGameHistory, usePlayerGameTests } from '@/hooks/usePlayer';
import { ROUTES } from '@/utils/constants';
import { cn } from '@/utils/helpers';
import { Capa, Identificacao, TabelaMeusTestes, TabelaTestes } from './DetalhesJogoPlayerPartes';

/**
 * TELA 15 — Detalhes do jogo (visão do jogador). Figma: frame `199:1291`.
 *
 * Mesma anatomia da configuração de testes do estúdio — capa, identificação,
 * abas e tabela —, mas a tabela lista o que o **jogador** pode fazer.
 *
 * Quatro das cinco abas têm frame próprio: `199:1291` (Testes disponíveis),
 * `224:5627` (Meus testes), `224:6222` (Conquistas) e `395:2656` (Comunidade).
 * "Especificações" é a única sem tela desenhada, e a única que fica inerte.
 */
const ABAS = ['Testes disponíveis', 'Meus testes', 'Conquistas', 'Comunidade', 'Especificações'];

/** A partir deste índice não há frame no arquivo. */
const SEM_TELA = 4;

export function DetalhesJogoPlayer() {
  const { gameId } = useParams<{ gameId: string }>();
  const game = useGame(gameId);
  const testes = usePlayerGameTests(gameId);
  const historico = useGameHistory(gameId);
  const [aba, setAba] = useState(0);

  if (game.isError) {
    return (
      <ErrorState description="Não conseguimos carregar o jogo." onRetry={() => game.refetch()} />
    );
  }

  if (game.isLoading || !game.data) return <SkeletonCard />;

  const jogo = game.data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        trilha={[
          { label: 'Home', to: ROUTES.player.home },
          { label: 'jogos', to: ROUTES.player.catalog },
          { label: 'Detalhes' },
        ]}
        titulo="Detalhes"
      />

      <Capa jogo={jogo} />

      <Identificacao jogo={jogo} />

      <div className="flex items-end">
        {ABAS.map((nome, indice) => {
          const ativa = indice === aba;
          const inerte = indice >= SEM_TELA;

          return (
            <button
              key={nome}
              type="button"
              onClick={inerte ? undefined : () => setAba(indice)}
              title={inerte ? 'Ainda não disponível' : undefined}
              className={cn('flex flex-col items-center pt-3', ativa ? 'gap-4' : 'gap-[17px]')}
            >
              <span
                className={cn(
                  'px-3 text-center text-body',
                  ativa ? 'font-bold text-orbit-blue' : 'text-white',
                  inerte && 'text-white/60',
                )}
              >
                {nome}
              </span>
              <span className={cn('w-full', ativa ? 'h-0.5 bg-orbit-blue' : 'h-px bg-white')} />
            </button>
          );
        })}
        <span className="h-px flex-1 bg-white" />
      </div>

      {aba === 3 ? (
        <ComunidadeJogo gameId={gameId} />
      ) : aba === 2 ? (
        <ConquistasJogo gameId={gameId} />
      ) : aba === 1 ? (
        <TabelaMeusTestes linhas={historico.data ?? []} />
      ) : testes.isError ? (
        <ErrorState
          description="Não conseguimos carregar os testes."
          onRetry={() => testes.refetch()}
        />
      ) : (
        <TabelaTestes testes={testes.data ?? []} />
      )}
    </div>
  );
}
