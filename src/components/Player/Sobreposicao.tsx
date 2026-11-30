import { useEffect, useRef, useState } from 'react';
import { avisoDeGravacao } from '@/utils/jogo';
import { cn, formatDuration } from '@/utils/helpers';

/**
 * Sobreposição do jogo (Tela 17). Figma: `224:7869`.
 *
 * É a janelinha que o main abre por cima do jogo (`electron/sobreposicao.ts`):
 * o aviso de gravação, "Finalizar teste", microfone, webcam e o tempo.
 *
 * Aviso, microfone e webcam só existem quando o teste usa aquilo — um teste sem
 * gravação mostra só o tempo e o botão. Fechar o jogo (pelo × ou Alt+F4) ou
 * clicar em "Finalizar teste" leva à avaliação; o main cuida dos dois.
 */

/** O que o main passa na URL: `#/sobreposicao?inicio=<ms>&tela=1&microfone=0&webcam=0`. */
function lerParametros() {
  const consulta = window.location.hash.split('?')[1] ?? '';
  const parametros = new URLSearchParams(consulta);
  const inicio = Number(parametros.get('inicio'));
  return {
    inicio: Number.isFinite(inicio) && inicio > 0 ? inicio : Date.now(),
    tela: parametros.get('tela') === '1',
    microfone: parametros.get('microfone') === '1',
    webcam: parametros.get('webcam') === '1',
  };
}

export function Sobreposicao() {
  const [dados] = useState(lerParametros);
  const [segundos, setSegundos] = useState(() => Math.max(0, Math.floor((Date.now() - dados.inicio) / 1000)));
  const [avisoAberto, setAvisoAberto] = useState(true);
  const [microfone, setMicrofone] = useState(true);
  const [webcam, setWebcam] = useState(true);
  const raiz = useRef<HTMLDivElement>(null);

  const aviso = avisoDeGravacao(dados);
  const gravando = dados.tela || dados.microfone || dados.webcam;

  useEffect(() => {
    const timer = window.setInterval(
      () => setSegundos(Math.max(0, Math.floor((Date.now() - dados.inicio) / 1000))),
      1000,
    );
    return () => {
      window.clearInterval(timer);
    };
  }, [dados.inicio]);

  // A janela tem o tamanho do conteúdo: o que sobrasse transparente engoliria cliques do jogo.
  useEffect(() => {
    const elemento = raiz.current;
    if (!elemento) return;
    const avisar = () => void window.orbit?.sobreposicao.ajustar(elemento.offsetWidth, elemento.offsetHeight);
    avisar();
    const observador = new ResizeObserver(avisar);
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  function alternarMicrofone() {
    void window.orbit?.jogo.alternar('microfone', !microfone);
    setMicrofone((v) => !v);
  }

  function alternarWebcam() {
    void window.orbit?.jogo.alternar('webcam', !webcam);
    setWebcam((v) => !v);
  }

  return (
    <div ref={raiz} className="flex w-max flex-col gap-1 whitespace-nowrap text-white">
      {aviso && avisoAberto && (
        <div className="flex w-[367px] flex-col gap-1 whitespace-normal rounded-br-3xl rounded-tr-3xl bg-orbit-bg/90 px-4 py-2">
          <div className="flex w-full items-start gap-2.5">
            <img src="./icons/figma/rec-logo.svg" alt="OrbitPlay" className="h-[27.318px] w-[120.39px]" />
            <span className="h-px flex-1" />
            <button
              type="button"
              onClick={() => setAvisoAberto(false)}
              aria-label="Fechar aviso de gravação"
              className="-mt-1 shrink-0"
            >
              <img src="./icons/figma/rec-close.svg" alt="" className="size-6" />
            </button>
          </div>

          <p className="flex items-center gap-1 text-headline-mobile">
            <img src="./icons/figma/rec-dot.svg" alt="" className="size-[14.832px]" />
            Gravação em andamento
          </p>

          <p className="w-[289px] text-subtitle">{aviso}</p>
        </div>
      )}

      <div className="flex w-fit items-center gap-2 rounded-br-[99px] rounded-tr-[99px] bg-orbit-bg/90 px-4 py-2">
        <button
          type="button"
          onClick={() => void window.orbit?.jogo.finalizar()}
          className="flex items-center gap-2 rounded-[99px] border border-white p-1 text-button"
        >
          Finalizar teste
          <img src="./icons/figma/rec-exit.svg" alt="" className="size-6" />
        </button>

        {dados.microfone && (
          <button
            type="button"
            onClick={alternarMicrofone}
            aria-pressed={microfone}
            aria-label={microfone ? 'Desligar microfone' : 'Ligar microfone'}
            className={cn('shrink-0', !microfone && 'opacity-40')}
          >
            <img src="./icons/figma/rec-mic.svg" alt="" className="size-6" />
          </button>
        )}

        {dados.webcam && (
          <button
            type="button"
            onClick={alternarWebcam}
            aria-pressed={webcam}
            aria-label={webcam ? 'Desligar webcam' : 'Ligar webcam'}
            className={cn('shrink-0', !webcam && 'opacity-40')}
          >
            <img src="./icons/figma/rec-webcam.svg" alt="" className="size-6" />
          </button>
        )}
      </div>

      <p className="flex w-fit items-center gap-1 rounded-br-[99px] rounded-tr-[99px] bg-orbit-bg/90 py-1 pl-4 pr-3 text-body">
        {gravando && <img src="./icons/figma/rec-dot.svg" alt="" className="size-[7.416px]" />}
        {gravando && 'Recording... '}
        {formatDuration(segundos)}
      </p>
    </div>
  );
}
