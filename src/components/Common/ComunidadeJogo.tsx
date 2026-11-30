import { useVirtualizer } from '@tanstack/react-virtual';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Card, ErrorState, SkeletonCard } from '@/components/UI';
import {
  communityAccessError,
  isPendingMessage,
  useChannelMessages,
  useGameCommunity,
  useHistoricoDoCanal,
  useSendMessage,
  useToggleReaction,
} from '@/hooks/useCommunity';
import type { ChatAuthor, CommunityChannel } from '@/types';
import { cn } from '@/utils/helpers';
import { Mensagem, BarraDeEnvio, SemAcesso } from './ComunidadeJogoPartes';


/** Degradê do cabeçalho e do canal ativo (175,05° no arquivo). */
const DEGRADE_CANAL =
  'linear-gradient(175.05deg, rgb(36, 143, 247) 18.801%, rgb(135, 90, 242) 81.199%)';

export function ComunidadeJogo({ gameId }: { gameId: string | undefined }) {
  const comunidade = useGameCommunity(gameId);
  const [canalEscolhido, setCanalEscolhido] = useState<string | null>(null);

  if (comunidade.isError) {
    const motivo = communityAccessError(comunidade.error);
    if (motivo) return <SemAcesso motivo={motivo} />;

    return (
      <ErrorState
        description="Não conseguimos carregar a comunidade."
        onRetry={() => comunidade.refetch()}
      />
    );
  }

  if (!gameId || !comunidade.data) return <SkeletonCard />;

  const { channels, me } = comunidade.data;
  const canal = channels.find((item) => item.id === canalEscolhido) ?? channels[0];

  return (
    <div className="flex items-start">
      {/* Canais */}
      <Card className="w-[431px] shrink-0 gap-4 self-stretch rounded-r-none p-6">
        <span className="text-body-bold leading-5 text-white">Canais</span>

        {channels.map((item) => {
          const ativo = item.id === canal?.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setCanalEscolhido(item.id)}
              aria-current={ativo ? 'true' : undefined}
              className={cn(
                'w-full text-left text-body leading-5',
                ativo ? 'bg-clip-text font-bold text-transparent' : 'font-normal text-white',
              )}
              style={ativo ? { backgroundImage: DEGRADE_CANAL } : undefined}
            >
              {item.name}
            </button>
          );
        })}
      </Card>

      {/* Remonta ao trocar de canal: cada canal abre no fim da própria conversa. */}
      {canal && <Conversa key={canal.id} gameId={gameId} canal={canal} me={me} />}
    </div>
  );
}

/** Altura de uma mensagem antes de medida; o virtualizador mede cada uma e corrige. */
const ALTURA_ESTIMADA = 92;
/** Espaço entre as mensagens (o `gap-4` da lista de antes). */
const ESPACO_ENTRE_MENSAGENS = 16;

/**
 * O card da conversa de um canal.
 *
 * As mensagens se acumulam de baixo para cima, como no arquivo, e a lista rola
 * quando passa da altura do card. Ela só desce sozinha se quem está vendo já
 * estava no fim: quem subiu para ler o histórico não é puxado de volta.
 *
 * Só as mensagens à vista (mais uma margem) existem no DOM, e o histórico vem
 * por cursor, uma página por vez (P-05).
 */
function Conversa({
  gameId,
  canal,
  me,
}: {
  gameId: string;
  canal: CommunityChannel;
  me: ChatAuthor;
}) {
  const mensagens = useChannelMessages(gameId, canal.id);
  const enviar = useSendMessage(gameId);
  const reagir = useToggleReaction(gameId);
  const recentes = useMemo(() => mensagens.data ?? [], [mensagens.data]);
  const historico = useHistoricoDoCanal(gameId, canal.id, recentes);
  const lista = historico.todas;

  const listaRef = useRef<HTMLDivElement>(null);
  const noFim = useRef(true);
  /** Mensagem que o leitor via no topo quando pediu o histórico: volta para ela depois que a página chega. */
  const ancora = useRef<string | null>(null);

  const virtualizador = useVirtualizer({
    count: lista.length,
    getScrollElement: () => listaRef.current,
    estimateSize: () => ALTURA_ESTIMADA,
    gap: ESPACO_ENTRE_MENSAGENS,
    overscan: 8,
    getItemKey: (indice) => lista[indice]?.id ?? indice,
  });

  const ultima = lista[lista.length - 1]?.id;
  useLayoutEffect(() => {
    if (noFim.current && lista.length) virtualizador.scrollToIndex(lista.length - 1, { align: 'end' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando chega mensagem nova no fim
  }, [ultima]);

  // Depois de a página anterior entrar, a leitura continua onde estava, em vez de saltar para o topo.
  const total = lista.length;
  useLayoutEffect(() => {
    if (!ancora.current) return;
    const indice = lista.findIndex((m) => m.id === ancora.current);
    ancora.current = null;
    if (indice > 0) virtualizador.scrollToIndex(indice, { align: 'start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando o tamanho da lista muda
  }, [total]);

  async function verAnteriores() {
    const primeiraVisivel = virtualizador.getVirtualItems()[0];
    ancora.current = primeiraVisivel ? (lista[primeiraVisivel.index]?.id ?? null) : null;
    noFim.current = false;
    await historico.carregarAnteriores();
  }

  function aoRolar() {
    const el = listaRef.current;
    if (el) noFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  }

  function aoEnviar(texto: string) {
    // Quem acabou de escrever quer ver a própria mensagem.
    noFim.current = true;
    return enviar.mutateAsync({ channelId: canal.id, text: texto, me });
  }

  return (
    <Card className="relative -ml-px h-[727px] min-w-0 flex-1 gap-4 overflow-hidden rounded-l-none p-0">
      {/*
        Os 27px do arquivo menos as bordas do card, que lá não ocupam espaço:
        com a conversa desenhada, a primeira mensagem começa meio coberta pelo
        degradê do cabeçalho e a lista ainda não rola.
      */}
      <div
        ref={listaRef}
        onScroll={aoRolar}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-[25px]"
      >
        {mensagens.isError ? (
          <div className="m-auto px-6">
            <ErrorState
              description="Não conseguimos carregar as mensagens."
              onRetry={() => mensagens.refetch()}
            />
          </div>
        ) : (
          <div className="mt-auto flex flex-col gap-4">
            {historico.temMais && (
              <button
                type="button"
                onClick={() => void verAnteriores()}
                disabled={historico.carregando}
                className="self-center text-caption text-orbit-muted underline disabled:opacity-60"
              >
                {historico.carregando ? 'Carregando...' : historico.falhou ? 'Não deu certo. Tentar de novo' : 'Ver mensagens anteriores'}
              </button>
            )}
            <div className="relative w-full" style={{ height: virtualizador.getTotalSize() }}>
              {virtualizador.getVirtualItems().map((item) => {
                const mensagem = lista[item.index];
                return (
                  <div
                    key={item.key}
                    data-index={item.index}
                    ref={virtualizador.measureElement}
                    className="absolute left-0 top-0 w-full"
                    style={{ transform: `translateY(${item.start}px)` }}
                  >
                    <Mensagem
                      mensagem={mensagem}
                      pendente={isPendingMessage(mensagem)}
                      onReagir={() => reagir.mutate({ channelId: canal.id, messageId: mensagem.id })}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <BarraDeEnvio onEnviar={aoEnviar} />

      {/*
        O nome do canal fica por cima das mensagens, não acima delas: o degradê
        nasce opaco no topo e some antes do fim, deixando a conversa aparecer.
        Ele não captura o mouse, para a roda continuar rolando a lista.
      */}
      <span
        className="pointer-events-none absolute inset-x-0 top-0 flex items-center px-6 py-4"
        style={{
          backgroundImage:
            'linear-gradient(175.06deg, rgba(36, 143, 247, 0.75) 18.801%, rgba(135, 90, 242, 0) 81.199%)',
        }}
      >
        <span
          className="text-headline leading-[39px] text-white"
          style={{ textShadow: '0px 0px 14px black' }}
        >
          {canal.name}
        </span>
      </span>
    </Card>
  );
}
