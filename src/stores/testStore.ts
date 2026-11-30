import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  FormQuestion,
  PlaytestAudience,
  PlaytestBudget,
  QuestionType,
  TestDraft,
  TestModel,
} from '@/types';
import { idbStorage } from '@/lib/idbStorage';
import { STORAGE_KEYS } from '@/utils/constants';
import { uid } from '@/utils/helpers';

/** Estado inicial da etapa 4 — os mesmos valores que o Figma mostra pré-selecionados. */
const emptyAudience: PlaytestAudience = {
  locations: ['BRASIL'],
  playerType: 'CASUAL',
  archetype: 'ALL',
  minAge: 20,
  maxAge: 78,
};

const emptyBudget: PlaytestBudget = {
  slots: 750,
  untilDisabled: false,
  basePriceCents: 0,
  audienceCents: 0,
  boostCents: 0,
  pricePerTestCents: 0,
  totalCents: 0,
  rewardPerSessionCents: 250,
  durationDays: 14,
};

const emptyDraft: TestDraft = {
  gameId: null,
  model: null,
  title: '',
  instructions: '',
  questions: [],
  requiresRecording: true,
  requiresMicrophone: false,
  requiresWebcam: false,
  // O desenho abre o "Jogável com controle*" ligado.
  requiresController: true,
  buildId: null,
  buildFileName: null,
  buildSizeMb: null,
  buildVersion: '',
  audience: emptyAudience,
  budget: emptyBudget,
};

/** Tipos que não existem sem opções: a API recusa com menos de duas. */
const TIPOS_COM_OPCOES: QuestionType[] = ['MULTIPLE_CHOICE', 'CHECKBOXES', 'DROPDOWN'];
/** Grades: linhas em `options`, colunas em `columns`. */
const TIPOS_GRADE: QuestionType[] = ['MULTIPLE_CHOICE_GRID', 'CHECKBOX_GRID'];

const preenchidas = (lista: string[] | undefined) => (lista ?? []).filter((item) => item.trim()).length;

/** A pergunta está pronta para publicar: rótulo, opções e, nas grades, linhas e colunas. */
export function perguntaValida(pergunta: FormQuestion): boolean {
  if (pergunta.label.trim().length < 5) return false;
  if (TIPOS_COM_OPCOES.includes(pergunta.type)) return preenchidas(pergunta.options) >= 2;
  if (TIPOS_GRADE.includes(pergunta.type)) {
    return preenchidas(pergunta.options) >= 1 && preenchidas(pergunta.columns) >= 2;
  }
  return true;
}

/** Chave do rascunho para o `Idempotency-Key`: criar e pagar o mesmo teste não duplica. */
const novaChave = () => `rascunho-${crypto.randomUUID()}`;

/**
 * Fecha a conta da compra: `(base + perfil + impulso) × quantidade`.
 *
 * É a fórmula do "Resumo da compra" — 0,69 + 0,10 + 0,15 = 0,94 por teste, que
 * em 750 testes dá os R$ 705,00 que o Figma mostra.
 */
export function calculateBudget(budget: PlaytestBudget): PlaytestBudget {
  const pricePerTestCents = budget.basePriceCents + budget.audienceCents + budget.boostCents;

  return {
    ...budget,
    pricePerTestCents,
    totalCents: budget.untilDisabled ? 0 : pricePerTestCents * budget.slots,
  };
}

/** A etapa de envio da build — o A/B de imagens pula. */
export const ETAPA_BUILD = 3;

interface TestState {
  draft: TestDraft;
  currentStep: number;
  /** Etapas ja visitadas - o stepper so deixa voltar para o que existe. */
  maxStepReached: number;
  uploadProgress: number;
  uploadState: 'idle' | 'uploading' | 'validating' | 'done' | 'error';
  /** A build enviada está VALID e combina com o modelo (plug-in) — decidido na etapa 3. */
  buildValida: boolean;
  /** O teste já criado na API: tentar pagar de novo não cria outro. */
  testIdCriado: string | null;
  chave: string;

  setStep: (step: number) => void;
  nextStep: () => void;
  previousStep: () => void;

  setGame: (gameId: string) => void;
  setModel: (model: TestModel) => void;
  setDetails: (patch: Partial<Pick<TestDraft, 'title' | 'instructions'>>) => void;
  setRecordingOptions: (
    patch: Partial<
      Pick<TestDraft, 'requiresRecording' | 'requiresMicrophone' | 'requiresWebcam' | 'requiresController'>
    >,
  ) => void;

  addQuestion: (question?: Partial<FormQuestion>) => void;
  updateQuestion: (id: string, patch: Partial<FormQuestion>) => void;
  removeQuestion: (id: string) => void;
  moveQuestion: (id: string, direction: -1 | 1) => void;

  setBuild: (file: { id: string; name: string; sizeMb: number; version?: string } | null) => void;
  setUploadProgress: (progress: number) => void;
  setUploadState: (state: TestState['uploadState']) => void;
  setBuildValida: (valida: boolean) => void;
  setTestIdCriado: (testId: string | null) => void;

  setAudience: (patch: Partial<PlaytestAudience>) => void;
  setBudget: (patch: Partial<PlaytestBudget>) => void;

  isStepValid: (step: number) => boolean;
  reset: () => void;
}

export const useTestStore = create<TestState>()(
  persist(
    (set, get) => ({
      draft: emptyDraft,
      currentStep: 1,
      maxStepReached: 1,
      uploadProgress: 0,
      uploadState: 'idle',
      buildValida: false,
      testIdCriado: null,
      chave: novaChave(),

      setStep: (step) =>
        set((state) => ({
          currentStep: Math.min(Math.max(step, 1), 5),
          maxStepReached: Math.max(state.maxStepReached, Math.min(step, 5)),
        })),

      // O A/B de imagens não tem build: a etapa 3 não existe para ele.
      nextStep: () =>
        set((state) => {
          let next = Math.min(state.currentStep + 1, 5);
          if (next === ETAPA_BUILD && state.draft.model === 'AB_IMAGES') next += 1;
          return { currentStep: next, maxStepReached: Math.max(state.maxStepReached, next) };
        }),

      previousStep: () =>
        set((state) => {
          let anterior = Math.max(state.currentStep - 1, 1);
          if (anterior === ETAPA_BUILD && state.draft.model === 'AB_IMAGES') anterior -= 1;
          return { currentStep: anterior };
        }),

      /*
       * A build e o teste criado pertencem ao jogo: trocar de jogo começa um
       * rascunho novo. Só preencher o jogo do rascunho vazio não apaga nada.
       */
      setGame: (gameId) =>
        set((state) => {
          if (!state.draft.gameId || state.draft.gameId === gameId) {
            return { draft: { ...state.draft, gameId } };
          }
          return {
            draft: { ...emptyDraft, budget: calculateBudget(emptyBudget), gameId },
            currentStep: 1,
            maxStepReached: 1,
            uploadProgress: 0,
            uploadState: 'idle',
            buildValida: false,
            testIdCriado: null,
            chave: novaChave(),
          };
        }),

      // O plug-in que a build precisa depende do modelo: trocar obriga a conferir a etapa 3 de novo.
      setModel: (model) =>
        set((state) => ({
          draft: { ...state.draft, model },
          buildValida: state.draft.model === model ? state.buildValida : false,
          testIdCriado: null,
        })),

      setDetails: (patch) => set((state) => ({ draft: { ...state.draft, ...patch } })),

      setRecordingOptions: (patch) => set((state) => ({ draft: { ...state.draft, ...patch } })),

      addQuestion: (question) =>
        set((state) => ({
          draft: {
            ...state.draft,
            questions: [
              ...state.draft.questions,
              {
                id: uid('q'),
                // Padrão do seletor no Figma: a pergunta nova nasce como "Resposta curta".
                type: 'SHORT_TEXT',
                label: '',
                required: true,
                scaleMin: 1,
                scaleMax: 5,
                options: [],
                ...question,
              } satisfies FormQuestion,
            ],
          },
        })),

      updateQuestion: (id, patch) =>
        set((state) => ({
          draft: {
            ...state.draft,
            questions: state.draft.questions.map((question) =>
              question.id === id ? { ...question, ...patch } : question,
            ),
          },
        })),

      removeQuestion: (id) =>
        set((state) => ({
          draft: {
            ...state.draft,
            questions: state.draft.questions.filter((question) => question.id !== id),
          },
        })),

      moveQuestion: (id, direction) =>
        set((state) => {
          const questions = [...state.draft.questions];
          const index = questions.findIndex((question) => question.id === id);
          const target = index + direction;
          if (index === -1 || target < 0 || target >= questions.length) return state;
          [questions[index], questions[target]] = [questions[target], questions[index]];
          return { draft: { ...state.draft, questions } };
        }),

      setBuild: (file) =>
        set((state) => ({
          draft: {
            ...state.draft,
            buildId: file?.id ?? null,
            buildFileName: file?.name ?? null,
            buildSizeMb: file?.sizeMb ?? null,
            buildVersion: file?.version ?? state.draft.buildVersion,
          },
          buildValida: false,
          testIdCriado: null,
        })),

      setUploadProgress: (uploadProgress) => set({ uploadProgress }),
      setUploadState: (uploadState) => set({ uploadState }),
      setBuildValida: (buildValida) => set({ buildValida }),
      setTestIdCriado: (testIdCriado) => set({ testIdCriado }),

      setAudience: (patch) =>
        set((state) => ({
          draft: { ...state.draft, audience: { ...state.draft.audience, ...patch } },
        })),

      setBudget: (patch) =>
        set((state) => ({
          draft: {
            ...state.draft,
            budget: calculateBudget({ ...state.draft.budget, ...patch }),
          },
        })),

      isStepValid: (step) => {
        const { draft } = get();
        switch (step) {
          // O jogo vem da tela de onde o fluxo parte, não de um seletor: a
          // etapa 1 do Figma só escolhe o modelo.
          case 1:
            return !!draft.model;
          // A etapa 2 desenha só as perguntas — título e instruções não estão lá.
          case 2:
            return draft.questions.length > 0 && draft.questions.every(perguntaValida);
          // O A/B de imagens é o único modelo que roda sem build.
          case 3:
            return draft.model === 'AB_IMAGES' || (!!draft.buildId && get().buildValida);
          case 4:
            return (
              (draft.budget.untilDisabled || draft.budget.slots > 0) &&
              draft.audience.locations.length > 0
            );
          case 5:
            return true;
          default:
            return false;
        }
      },

      reset: () =>
        set({
          draft: { ...emptyDraft, budget: calculateBudget(emptyBudget) },
          currentStep: 1,
          maxStepReached: 1,
          uploadProgress: 0,
          uploadState: 'idle',
          buildValida: false,
          testIdCriado: null,
          chave: novaChave(),
        }),
    }),
    {
      name: STORAGE_KEYS.testDraft,
      // O rascunho leva imagens (A/B) em data URL: vai para o IndexedDB, não para o localStorage de ~5 MB.
      storage: createJSONStorage(() => idbStorage),
      // O progresso do upload nao sobrevive ao reload: a build precisa ser reenviada.
      partialize: (state) => ({
        draft: state.draft,
        currentStep: state.currentStep,
        maxStepReached: state.maxStepReached,
        buildValida: state.buildValida,
        testIdCriado: state.testIdCriado,
        chave: state.chave,
      }),
      // Rascunho salvo antes destes campos existirem.
      merge: (salvo, atual) => {
        const estado = { ...atual, ...(salvo as Partial<TestState>) };
        return { ...estado, draft: { ...emptyDraft, ...estado.draft } };
      },
    },
  ),
);
