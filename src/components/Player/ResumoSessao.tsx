import { Fragment, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { PageHeading } from '@/components/Common/PageHeading';
import { BloquearRetorno } from '@/components/Common/BloquearRetorno';
import { CampoPergunta } from '@/components/Player/CampoPergunta';
import { Button, Card, ErrorState, SkeletonCard } from '@/components/UI';
import { useGame } from '@/hooks/useGames';
import { useAbrirJogo, useBuildDoTeste, useDesistirDoTeste, useEventosDaSessao, useSessionReview, useSubmitSession } from '@/hooks/usePlayer';
import { useSessaoStore } from '@/stores/sessaoStore';
import type { ApiError, FormQuestion } from '@/types';
import { eventosDosProblemas, montarEnvio, validarRespostas, type Resposta, type Respostas } from '@/utils/avaliacao';
import { ROUTES } from '@/utils/constants';
import { avaliacaoBloqueada, avisoDoJogo } from '@/utils/jogo';
import { abreGrupoEscrito, BlocoProblemas, CardBloqueio, CardSessao, ESCALAS, ModalDesistir } from './ResumoSessaoPartes';

/**
 * TELA 18 — Avaliação do jogo. Figma: frame `235:7874`.
 *
 * Dois cards: a sessão gravada (vídeo + transcrição com marcação de tempo) e o
 * formulário de avaliação.
 *
 * O formulário é o que o estúdio montou na etapa 2 do Novo teste
 * (`review.questions`), no visual do arquivo (`CampoPergunta`). O bloco "Você
 * encontrou algum problema?" é fixo do app: ele vira os bugs reportados e os
 * eventos BUG da sessão. "Enviar" manda tudo para a API, que calcula XP,
 * recompensa e conquistas, e leva ao resultado.
 *
 * Com build, o formulário só abre depois de jogar (`review.play`, Tela 17): quem
 * não abriu o jogo ou fechou logo volta ao jogo ou desiste do teste. Jogo que
 * travou ou que não chegou ao tempo do teste abre o formulário com um aviso.
 */
export function ResumoSessao() {
  const { testId } = useParams<{ testId: string }>();
  const navigate = useNavigate();
  const sessao = useSessionReview(testId);
  const jogo = useGame(sessao.data?.gameId);
  // Sem build (o A/B de imagens) não houve jogo rodando: só as perguntas.
  const build = useBuildDoTeste(testId);
  const enviarSessao = useSubmitSession();
  const eventos = useEventosDaSessao();
  const sessaoDeJogo = useSessaoStore();
  const abrirJogo = useAbrirJogo();
  const desistir = useDesistirDoTeste();
  const [confirmarDesistencia, setConfirmarDesistencia] = useState(false);

  const [respostas, setRespostas] = useState<Respostas>({});
  const [problemas, setProblemas] = useState<string[]>([]);
  const [explicacao, setExplicacao] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  // "Tempo médio da avaliação" do relatório: do formulário aberto ao envio.
  const abertoEm = useRef(Date.now());

  if (sessao.isError) {
    return <ErrorState description="Não conseguimos carregar a sessão." onRetry={() => sessao.refetch()} />;
  }

  if (sessao.isLoading || !sessao.data) return <SkeletonCard />;

  const review = sessao.data;
  // Desistiu do teste: não há avaliação, volta ao jogo no catálogo.
  if (review.status === 'ABANDONED' && !desistir.isPending) {
    return <Navigate to={ROUTES.player.game(review.gameId)} replace />;
  }
  // Já enviada: a avaliação não abre de novo, o lugar é o resultado.
  if (review.status !== 'IN_PROGRESS' && testId && !enviarSessao.isPending && !enviarSessao.isSuccess) {
    return <Navigate to={ROUTES.player.result(testId)} replace />;
  }

  const partida = review.play ?? null;
  const bloqueada = avaliacaoBloqueada(partida);
  const aviso = avisoDoJogo(partida);

  async function voltarAoJogo() {
    if (!testId || !build.data) return;
    try {
      await abrirJogo.mutateAsync({ participationId: review.id, build: build.data });
    } catch {
      return;
    }
    navigate(ROUTES.player.gameplay(testId));
  }

  async function desistirDoTeste() {
    if (!testId) return;
    try {
      await desistir.mutateAsync(testId);
    } catch {
      return;
    }
    if (sessaoDeJogo.testId === testId) sessaoDeJogo.limpar();
    navigate(ROUTES.player.game(review.gameId));
  }

  function responder(perguntaId: string, valor: Resposta) {
    setRespostas((atual) => ({ ...atual, [perguntaId]: valor }));
    setErros((atuais) => {
      const restantes = { ...atuais };
      delete restantes[perguntaId];
      return restantes;
    });
  }

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    if (!testId) return;

    const pendentes = validarRespostas(review.questions, respostas);
    setErros(pendentes);
    if (Object.keys(pendentes).length) return;

    const mesmaSessao = sessaoDeJogo.testId === testId;
    const duracao = mesmaSessao ? sessaoDeJogo.segundos() : 0;

    try {
      if (problemas.length) {
        await eventos.mutateAsync({
          participationId: review.id,
          events: eventosDosProblemas(problemas, explicacao, duracao),
        });
      }
      await enviarSessao.mutateAsync({
        testId,
        submission: {
          participationId: review.id,
          answers: montarEnvio(review.questions, respostas),
          bugsReported: problemas.length,
          durationSeconds: duracao,
          formSeconds: Math.round((Date.now() - abertoEm.current) / 1000),
        },
      });
    } catch (motivo) {
      // Obrigatória que só a API pegou: o erro vem por `answers.<id>`.
      const campos = (motivo as ApiError).fields ?? {};
      setErros(
        Object.fromEntries(
          Object.entries(campos)
            .filter(([campo]) => campo.startsWith('answers.'))
            .map(([campo, mensagem]) => [campo.slice('answers.'.length), mensagem]),
        ),
      );
      return;
    }

    if (mesmaSessao) sessaoDeJogo.limpar();
    navigate(ROUTES.player.result(testId));
  }

  const falha = (enviarSessao.error ?? eventos.error) as ApiError | null;

  const inicioSemEscala = review.questions.findIndex((pergunta) => !ESCALAS.includes(pergunta.type));
  const corte = inicioSemEscala === -1 ? review.questions.length : inicioSemEscala;
  const perguntasAntes = review.questions.slice(0, corte);
  const perguntasDepois = review.questions.slice(corte);

  const campo = (pergunta: FormQuestion) => (
    <CampoPergunta
      key={pergunta.id}
      pergunta={pergunta}
      valor={respostas[pergunta.id]}
      erro={erros[pergunta.id]}
      onChange={(valor) => responder(pergunta.id, valor)}
    />
  );

  // "Você encontrou algum problema?" — fixo do app: vira os bugs reportados. Sem build não há jogo onde achar bug.
  const blocoProblemas = !build.isSuccess ? null : (
    <BlocoProblemas
      problemas={problemas}
      aoMudarProblemas={setProblemas}
      explicacao={explicacao}
      aoMudarExplicacao={setExplicacao}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <BloquearRetorno />
      <PageHeading
        trilha={[
          { label: 'Home', to: ROUTES.player.home },
          { label: 'jogos', to: ROUTES.player.catalog },
          { label: 'Detalhes', to: ROUTES.player.game(review.gameId) },
          { label: 'Avaliação do jogo' },
        ]}
        titulo="Avaliação do jogo"
      />

      {build.isSuccess && <CardSessao sessao={review} jogo={jogo.data} />}

      {bloqueada && aviso ? (
        <CardBloqueio
          aviso={aviso}
          erro={((abrirJogo.error ?? desistir.error) as ApiError | null)?.message}
          textoVoltar={partida?.outcome === 'NOT_OPENED' ? 'Abrir o jogo' : 'Voltar ao jogo'}
          voltando={abrirJogo.isPending}
          semBuild={!build.data}
          aoDesistir={() => setConfirmarDesistencia(true)}
          aoVoltar={voltarAoJogo}
        />
      ) : (
      <Card className="gap-6 p-8">
        <div className="flex flex-col gap-1">
          <h2 className="text-headline text-white">Sua avaliação</h2>
          <p className="text-body text-white">
            Respostas claras, detalhadas e bem contextualizadas são avaliadas pela IA e recebem
            maior pontuação de qualidade, gerando insights mais relevantes e melhores recompensas.
          </p>
        </div>

        {aviso && (
          <div className="flex flex-col gap-1 rounded-xl border border-orbit-border p-3">
            <span className="text-body-bold text-white">{aviso.titulo}</span>
            <span className="text-body text-white">{aviso.texto}</span>
          </div>
        )}

        <hr className="border-orbit-border" />

        <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
          {/*
            A ordem do arquivo: as escalas do começo, a divisória, o bloco fixo
            de problemas e as perguntas do estúdio que vêm depois, com uma
            divisória antes de cada grupo de respostas escritas. Formulário que
            não começa por escala recebe o bloco no fim.
          */}
          {perguntasAntes.map(campo)}

          {perguntasAntes.length > 0 && blocoProblemas && <hr className="border-orbit-dim" />}
          {perguntasAntes.length > 0 && blocoProblemas}

          {perguntasDepois.map((pergunta, indice) => (
            <Fragment key={pergunta.id}>
              {abreGrupoEscrito(perguntasDepois, indice, perguntasAntes.length > 0) && (
                <hr className="border-orbit-dim" />
              )}
              {campo(pergunta)}
            </Fragment>
          ))}

          {perguntasAntes.length === 0 && blocoProblemas && <hr className="border-orbit-dim" />}
          {perguntasAntes.length === 0 && blocoProblemas}

          {(falha || Object.keys(erros).length > 0) && (
            <p className="rounded-xl border border-orbit-error bg-orbit-error-bg p-3 text-graphic text-orbit-error">
              {Object.keys(erros).length ? 'Responda as perguntas obrigatórias.' : falha?.message}
            </p>
          )}

          <div className="flex justify-end">
            <Button variant="nightfall" type="submit" loading={enviarSessao.isPending || eventos.isPending}>
              Enviar
            </Button>
          </div>
        </form>
      </Card>
      )}

      <ModalDesistir
        aberto={confirmarDesistencia}
        aoMudar={setConfirmarDesistencia}
        aoDesistir={desistirDoTeste}
        desistindo={desistir.isPending}
      />
    </div>
  );
}
