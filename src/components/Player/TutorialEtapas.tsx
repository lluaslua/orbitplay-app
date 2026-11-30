import { TUTORIAL_OBSERVAR, TUTORIAL_DICAS } from '@/utils/constants';
import { cn } from '@/utils/helpers';

/** Vídeo do tutorial — o `v=` da URL que o YouTube usa como id do embed. */
export const VIDEO_TUTORIAL = '5E_m9mv83k0';

export function Bolinhas({ total, atual }: { total: number; atual: number }) {
  return (
    <span className="flex items-center gap-2" aria-label={`Etapa ${atual + 1} de ${total}`}>
      {Array.from({ length: total }).map((_, indice) => (
        <span
          key={indice}
          className={cn(
            'size-4 rounded-full',
            indice <= atual ? 'bg-orbit-blue-deep' : 'bg-orbit-faint',
          )}
        />
      ))}
    </span>
  );
}

/** Etapa 1 — o vídeo de como fazer um bom playtest. */
export function EtapaVideo({ comBuild }: { comBuild: boolean }) {
  return (
    <>
      <p className="w-full text-subtitle text-white">
        {comBuild ? 'Enquanto a build do jogo está baixando, você vai passar' : 'Você vai passar'} por um breve tutorial. Assim,
        aprende como testar da melhor forma e ganhar mais pontos de feedback!
      </p>

      {/*
        O arquivo desenha uma capa com o botão de play; aqui entra o vídeo de
        verdade, na mesma caixa de 610×350 e raio 20.

        `youtube-nocookie` em vez de `youtube.com`: é o domínio de embed que não
        grava cookie de rastreio antes de o usuário dar play. Ele precisa estar
        liberado no `frame-src` do CSP em `index.html` — sem isso o iframe é
        bloqueado em silêncio.
      */}
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${VIDEO_TUTORIAL}`}
        title="Saiba como fazer um bom playtest de um jogo!"
        className="h-[350px] w-[610px] rounded-[20px] border-0"
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        referrerPolicy="strict-origin-when-cross-origin"
      />

      <div className="flex w-[610px] flex-col gap-1 text-body text-white">
        <p className="font-bold">Saiba como fazer um bom playtest de um jogo!</p>
        <p>
          Neste video, Cláudio Gusmão da UX4INDIE mostra como dar um feedback eficaz após realizar
          o playtest de um game. Aprenda...
        </p>
      </div>
    </>
  );
}

/** Etapa 2 — quatro coisas para observar durante a sessão. */
export function EtapaObservar() {
  return (
    <>
      <p className="w-full text-subtitle text-white">O que observar?</p>

      <div className="flex w-full gap-6">
        {TUTORIAL_OBSERVAR.map((item, indice) => (
          <div key={item.titulo} className="flex min-w-0 flex-1 flex-col gap-2">
            <img
              src={`./images/tutorial/observar-${indice + 1}.webp`}
              alt=""
              className="h-[185px] w-full rounded-lg object-cover"
            />
            <p className="text-body-bold text-white">{item.titulo}</p>
            <p className="text-body text-white">{item.texto}</p>
            <p className="text-body-bold text-orbit-orange">{item.chamada}</p>
          </div>
        ))}
      </div>
    </>
  );
}

/** Etapa 3 — dicas de como escrever o feedback. */
export function EtapaDicas() {
  return (
    <>
      <p className="w-full text-subtitle text-white">Dicas para o formulário</p>

      <div className="grid w-full grid-cols-2 gap-x-10 gap-y-8">
        {TUTORIAL_DICAS.map((dica, indice) => (
          <div key={dica.titulo} className="flex flex-col gap-2">
            <img
              src={`./icons/figma/tutorial-dica-${indice + 1}.svg`}
              alt=""
              className="size-10"
            />
            <p className="text-body-bold text-white">{dica.titulo}</p>
            <p className="text-body text-white">{dica.texto}</p>
          </div>
        ))}
      </div>
    </>
  );
}

/** Etapa 4 — confirmação, com o botão liberado só quando a build termina. */
export function EtapaPronto() {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-orbit-nightfall">
        <svg viewBox="0 0 24 24" className="size-8 text-orbit-bg" fill="none" aria-hidden>
          <path
            d="m5 12.5 4.5 4.5L19 7.5"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>

      <h2 className="text-headline text-white">Tudo pronto!</h2>
      <p className="text-subtitle font-bold text-white">
        Assim que a build estiver pronta voce poderá começar o seu teste, divirta-se!
      </p>
      <p className="text-body text-orbit-muted">
        Lembrando que a recompensa só será enviada após o feedback, Se fechar sem enviar feedback,
        não conta.
      </p>
    </div>
  );
}
