import { Button, Card, Checkbox, Input, Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle, Tag } from '@/components/UI';
import type { FormQuestion, Game, PlayerSessionReview } from '@/types';
import { formatAmount, formatCountdown } from '@/utils/helpers';

/** Card do topo: identificação do teste e a sessão gravada. */
export function CardSessao({ sessao, jogo }: { sessao: PlayerSessionReview; jogo?: Game }) {
  const disponivel = jogo?.status === 'ACTIVE';
  const prazo = jogo?.endsAt ? formatCountdown(jogo.endsAt) : null;

  return (
    <Card className="gap-6 p-8">
      <div className="flex gap-6">
        <img
          src={jogo?.bannerUrl ?? ''}
          alt=""
          className="h-[230px] w-[560px] max-w-[45%] shrink-0 rounded-xl object-cover"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <h2 className="shrink-0 text-headline text-white">{jogo?.name ?? 'Jogo'}</h2>
            <Tag font="sans" size="sm" tone={disponivel ? 'emerald-soft' : 'ruby-soft'}>
              {disponivel ? 'Disponível' : 'Indisponível'}
            </Tag>
            <Tag font="sans" size="sm" tone="veil">
              <img src="./icons/figma/game-clock.svg" alt="" className="size-3" />
              {prazo ? `Termina em ${prazo}` : 'Terminado'}
            </Tag>
          </div>

          <div className="flex items-center gap-6">
            <span className="text-headline-mobile text-white">{sessao.testName}</span>
            <Tag tone="topaz">{sessao.testKind}</Tag>
          </div>

          <div className="flex items-center gap-6">
            <span className="flex flex-col items-center whitespace-nowrap text-white">
              <span className="font-label text-[24px] font-bold">
                <span className="text-[12px] font-normal">R$</span>
                {formatAmount(sessao.rewardCents)}
              </span>
              <span className="font-label text-[16px] font-light">Prêmio</span>
            </span>

            <span className="flex flex-col items-center whitespace-nowrap text-white">
              <span className="flex items-center gap-1 font-label text-[24px] font-bold">
                <img src="./icons/figma/players-lg.svg" alt="" className="size-6" />
                {sessao.testsDone}
              </span>
              <span className="font-label text-[16px] font-light">Testes realizados</span>
            </span>
          </div>
        </div>
      </div>

      <hr className="border-orbit-border" />

      <h3 className="flex items-baseline gap-2">
        <span className="text-headline text-white">Sua sessão</span>
        <span className="text-headline-mobile text-orbit-muted">#{sessao.id}</span>
      </h3>

      <div className="flex gap-6">
        {/* Gravação: sem player real no MVP, fica a capa com o botão de play */}
        <div className="relative h-[397px] w-[706px] shrink-0 overflow-hidden rounded-xl">
          <img src={jogo?.bannerUrl ?? ''} alt="" className="size-full object-cover" />
          <img
            src="./icons/figma/tutorial-play.svg"
            alt=""
            className="absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="flex items-center gap-2 text-subtitle text-white">
            <img src="./icons/figma/question-image.svg" alt="" className="size-6" />
            Transcrição
          </p>

          <ol className="flex max-h-[360px] flex-col gap-2 overflow-y-auto pr-2">
            {sessao.transcript.map((fala) => (
              <li key={fala.at} className="flex gap-2 text-body text-white">
                <span className="shrink-0 font-bold">{fala.at}</span>
                <span>{fala.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Card>
  );
}

/** As escalas que abrem o formulário no arquivo — o bloco de problemas vem logo depois delas. */
export const ESCALAS: FormQuestion['type'][] = ['LINEAR_SCALE', 'RATING'];
export const ESCRITAS: FormQuestion['type'][] = ['SHORT_TEXT', 'PARAGRAPH'];

/**
 * Divisória antes de uma resposta escrita que vem depois de outro tipo de
 * pergunta (ou do bloco de problemas), como entre "recomendaria" e "Qual foi o
 * momento mais divertido do teste?" no arquivo.
 */
export function abreGrupoEscrito(perguntas: FormQuestion[], indice: number, depoisDoBloco: boolean): boolean {
  if (!ESCRITAS.includes(perguntas[indice].type)) return false;
  if (indice === 0) return depoisDoBloco;
  return !ESCRITAS.includes(perguntas[indice - 1].type);
}

const PROBLEMAS = [
  'Travamentos',
  'Bug visual',
  'Som com falha',
  'Problema de performance',
  'Outro',
];

/** "Você encontrou algum problema?" — fixo do app: vira os bugs reportados. */
export function BlocoProblemas({
  problemas,
  aoMudarProblemas,
  explicacao,
  aoMudarExplicacao,
}: {
  problemas: string[];
  aoMudarProblemas: (atualizar: (atuais: string[]) => string[]) => void;
  explicacao: string;
  aoMudarExplicacao: (texto: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-body-bold text-white">Você encontrou algum problema?</span>
      <div className="flex items-center gap-6">
        {PROBLEMAS.map((problema) => (
          <label key={problema} className="flex cursor-pointer items-center gap-2">
            <Checkbox
              checked={problemas.includes(problema)}
              onCheckedChange={(marcado) =>
                aoMudarProblemas((atuais) =>
                  marcado === true ? [...atuais, problema] : atuais.filter((item) => item !== problema),
                )
              }
            />
            <span className="whitespace-nowrap text-body text-white">{problema}</span>
          </label>
        ))}

        <Input value={explicacao} onChange={(evento) => aoMudarExplicacao(evento.target.value)} placeholder="Explique..." />
      </div>
    </div>
  );
}

/** O teste não pode ser respondido ainda (jogo não aberto, fechado cedo): volta ao jogo ou desiste. */
export function CardBloqueio({
  aviso,
  erro,
  textoVoltar,
  voltando,
  semBuild,
  aoDesistir,
  aoVoltar,
}: {
  aviso: { titulo: string; texto: string };
  erro?: string;
  textoVoltar: string;
  voltando: boolean;
  semBuild: boolean;
  aoDesistir: () => void;
  aoVoltar: () => void;
}) {
  return (
    <Card className="gap-6 p-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-headline text-white">{aviso.titulo}</h2>
        <p className="text-body text-white">{aviso.texto}</p>
      </div>

      {erro && <p className="rounded-xl border border-orbit-error bg-orbit-error-bg p-3 text-graphic text-orbit-error">{erro}</p>}

      <div className="flex justify-end gap-6">
        <Button variant="tertiary" onClick={aoDesistir}>
          Desistir do teste
        </Button>
        <Button variant="nightfall" onClick={aoVoltar} loading={voltando} disabled={semBuild}>
          {textoVoltar}
        </Button>
      </div>
    </Card>
  );
}

/** Confirmação de "Desistir do teste". */
export function ModalDesistir({
  aberto,
  aoMudar,
  aoDesistir,
  desistindo,
}: {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  aoDesistir: () => void;
  desistindo: boolean;
}) {
  return (
    <Modal open={aberto} onOpenChange={aoMudar}>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>Desistir do teste?</ModalTitle>
          <ModalDescription>A vaga volta para outros testers e você não poderá fazer este teste de novo.</ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <Button variant="tertiary" onClick={() => aoMudar(false)}>
            Continuar no teste
          </Button>
          <Button variant="flame" onClick={aoDesistir} loading={desistindo}>
            Desistir
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
