import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/UI';
import { BloquearRetorno } from '@/components/Common/BloquearRetorno';
import {
  useAbrirJogo,
  useAoFecharJogo,
  useBuildDoTeste,
  useEventosDaSessao,
  useSessionReview,
} from '@/hooks/usePlayer';
import { useSessaoStore } from '@/stores/sessaoStore';
import type { ApiError, PlayStatus, SessionEventType } from '@/types';
import { ROUTES } from '@/utils/constants';

/**
 * TELA 17 — Gameplay. Figma: `224:7594` (build ainda carregando) e `224:7869`.
 *
 * A tela é o jogo rodando, e o jogo é outro processo, com a janela dele. O que
 * o Figma desenha por cima dele — aviso de gravação, "Finalizar teste", microfone,
 * webcam e o tempo — é a sobreposição (`Sobreposicao.tsx`), uma janelinha que o
 * main abre sempre por cima do jogo. Esta tela, no fundo, só diz em que pé está
 * e usa o layout `bare`, sem navegação.
 *
 * O cronômetro é o da sessão começada no "Iniciar Jogo!" do tutorial: recarregar
 * não zera. Ligar ou desligar microfone e webcam na sobreposição vira evento da
 * sessão, com o segundo em que aconteceu.
 *
 * No app desktop o jogo é aberto e acompanhado pelo main: fechar o jogo (pelo ×
 * ou com Alt+F4) ou clicar em "Finalizar teste" traz o app para a frente e leva à
 * avaliação, que diz se o tempo jogado basta. Com o jogo fechado, a tela oferece
 * abri-lo de novo.
 */
export function Gameplay() {
  const { testId } = useParams<{ testId: string }>();
  const navigate = useNavigate();

  const sessao = useSessaoStore();
  const build = useBuildDoTeste(testId);
  const eventos = useEventosDaSessao();
  const review = useSessionReview(testId);
  const abrirJogo = useAbrirJogo();
  const aoFecharJogo = useAoFecharJogo();
  const jogo = useJogoAberto(testId, (status) => {
    if (!testId) return;
    aoFecharJogo(testId, status);
    navigate(ROUTES.player.summary(testId));
  });
  const registrarEvento = useRef<(type: SessionEventType, label: string) => void>(() => {});

  /** Registra na sessão o que o jogador ligou ou desligou, no segundo em que fez. */
  useEffect(() => {
    registrarEvento.current = (type, label) => {
      if (!sessao.participationId || sessao.testId !== testId) return;
      eventos.mutate({
        participationId: sessao.participationId,
        events: [{ atSecond: sessao.segundos(), type, label }],
      });
    };
  });

  // Microfone e webcam são ligados e desligados na sobreposição; aqui só se registra no relatório.
  useEffect(() => {
    return window.orbit?.jogo.aoAlternar((aviso) => {
      if (aviso.testId !== testId) return;
      if (aviso.recurso === 'microfone') {
        registrarEvento.current(aviso.ligado ? 'MIC_ON' : 'MIC_OFF', aviso.ligado ? 'Microfone ligado' : 'Microfone desligado');
      } else {
        registrarEvento.current(aviso.ligado ? 'CAM_ON' : 'CAM_OFF', aviso.ligado ? 'Webcam ligada' : 'Webcam desligada');
      }
    });
  }, [testId]);

  // Teste sem build não tem tela de jogo: vai direto às perguntas.
  if (build.isError && testId) return <Navigate to={ROUTES.player.summary(testId)} replace />;
  if (build.isLoading) return null;

  function abrir() {
    if (!build.data || !review.data) return;
    abrirJogo.mutate({ participationId: review.data.id, build: build.data }, { onSuccess: jogo.marcarAberto });
  }

  function finalizar() {
    if (!testId) return;
    // Com o jogo aberto o main o encerra e é o aviso de fechamento que leva à avaliação.
    if (jogo.aberto) return void window.orbit?.jogo.finalizar();
    sessao.encerrar();
    navigate(ROUTES.player.summary(testId));
  }

  /*
   * `fixed` abaixo da barra de título (40px): aqui a tela é a janela do jogo,
   * e `h-full` não resolveria — o `main` é filho flex e a altura percentual
   * colapsa para zero.
   */
  return (
    <div className="fixed inset-0 top-10 overflow-hidden bg-orbit-bg">
      <BloquearRetorno />
      <div className="absolute inset-0 grid place-items-center">
        {!window.orbit ? (
          <p className="text-subtitle text-orbit-faint">Abra o teste pelo app OrbitPlay para jogar.</p>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <p className="text-subtitle text-orbit-faint">
              {jogo.aberto === false
                ? 'O jogo está fechado.'
                : 'O jogo está aberto em outra janela. Feche-o ou finalize o teste para ir à avaliação.'}
            </p>
            {jogo.aberto === false && (
              <Button variant="nightfall" onClick={abrir} loading={abrirJogo.isPending} disabled={!review.data}>
                Abrir o jogo
              </Button>
            )}
            <button type="button" onClick={finalizar} className="text-button text-white underline">
              Finalizar teste
            </button>
            {abrirJogo.error && (
              <p className="text-body text-orbit-error-l">{(abrirJogo.error as ApiError).message}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Se o jogo do teste está aberto no app desktop (`null` enquanto o main não
 * responde, e no navegador) e o aviso de quando ele fecha, com o que a API somou.
 */
function useJogoAberto(testId: string | undefined, aoFechar: (status: PlayStatus | null) => void) {
  const [aberto, setAberto] = useState<boolean | null>(null);
  const aoFecharAtual = useRef(aoFechar);
  // Atualiza a ref depois do render, não durante (escrever em ref no render não é seguro no modo concorrente).
  useEffect(() => {
    aoFecharAtual.current = aoFechar;
  });

  useEffect(() => {
    const orbit = window.orbit;
    if (!orbit || !testId) return;
    let ativo = true;
    void orbit.jogo.estado(testId).then((estado) => ativo && setAberto(estado.aberto));
    const parar = orbit.jogo.aoFechar((aviso) => {
      if (aviso.testId !== testId) return;
      setAberto(false);
      aoFecharAtual.current(aviso.status);
    });
    return () => {
      ativo = false;
      parar();
    };
  }, [testId]);

  return { aberto, marcarAberto: () => setAberto(true) };
}
