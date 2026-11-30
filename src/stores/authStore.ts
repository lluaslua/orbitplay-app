import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  AuthSession,
  AuthUser,
  LoginCredentials,
  PlayerUser,
  RegisterPayload,
  RegisterPending,
  StudioUser,
  UserRole,
} from '@/types';
import { get, post, SESSAO_EXPIRADA, urlDaApi } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
import { clearToken, getToken, setToken } from '@/lib/tokenStorage';
import { STORAGE_KEYS } from '@/utils/constants';

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  remember: boolean;
  status: 'idle' | 'loading' | 'authenticated' | 'error';
  error: string | null;

  login: (credentials: LoginCredentials) => Promise<AuthUser>;
  /** "Criar uma conta grátis": cria a conta e já entra, como o login. */
  register: (payload: RegisterPayload) => Promise<AuthUser | RegisterPending>;
  /**
   * Confirma o e-mail do cadastro com o código de 6 dígitos. Só devolve a sessão: quem entra no app é
   * `startSession`, depois de a tela mostrar "E-mail verificado!" (o desenho ainda é a janela do login).
   */
  verifyEmail: (email: string, code: string) => Promise<AuthSession>;
  startSession: (session: AuthSession) => Promise<AuthUser>;
  resendCode: (email: string) => Promise<string>;
  logout: () => void;
  recoverPassword: (email: string) => Promise<string>;
  /** Nova senha pelo link do e-mail (recuperação ou convite da equipe). */
  resetPassword: (token: string, password: string) => Promise<string>;
  clearError: () => void;
  /** Aplica ganhos de XP/saldo vindos do fim de uma sessao. */
  applyPlayerProgress: (patch: {
    xp?: number;
    level?: number;
    pendingBalanceDelta?: number;
    /** A recompensa entra no saldo ao enviar o teste e o saque sai dele no pedido. */
    balanceDelta?: number;
    completedSessionsDelta?: number;
  }) => void;
}

/** Contas da administração da plataforma (OWNER/ADMIN) não têm tela no app. */
/** Sinal interno: o cadastro foi aceito, mas falta confirmar o e-mail. */
const PENDENTE = Symbol('cadastro-pendente');

export const CONTA_SEM_APP = 'Esta conta é da administração da plataforma e não tem acesso pelo app.';

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => {
      /** Login e cadastro terminam igual: a sessão da API vira a sessão do app. */
      async function entrar(pedido: () => Promise<AuthSession>, remember: boolean): Promise<AuthUser> {
        set({ status: 'loading', error: null });
        try {
          const session = await pedido();
          const role = (session.user as { role: string }).role;
          if (role !== 'STUDIO' && role !== 'PLAYER') throw { message: CONTA_SEM_APP };

          // O interceptor do axios lê o token de `tokenStorage`: localStorage só com "Lembrar login".
          await setToken(session.token, remember);

          set({ user: session.user, token: session.token, remember, status: 'authenticated', error: null });
          return session.user;
        } catch (error) {
          const message =
            (error as { message?: string })?.message ?? 'Não foi possível entrar. Tente novamente.';
          set({ status: 'error', error: message });
          throw error;
        }
      }

      return {
        user: null,
        token: null,
        remember: false,
        status: 'idle',
        error: null,

        login: (credentials) =>
          entrar(() => post<AuthSession>('/auth/login', credentials), credentials.remember ?? false),

        register: async (payload) => {
          // Com a verificação de e-mail ligada a API não devolve sessão: o cadastro segue para a tela do código.
          let pendente: RegisterPending | null = null;
          const usuario = await entrar(async () => {
            const resposta = await post<AuthSession | RegisterPending>('/auth/register', payload);
            if ('verificationRequired' in resposta) {
              pendente = resposta;
              throw PENDENTE;
            }
            return resposta;
          }, false).catch((erro) => {
            if (erro === PENDENTE) return null;
            throw erro;
          });
          if (pendente) {
            set({ status: 'idle', error: null });
            return pendente;
          }
          return usuario as AuthUser;
        },

        verifyEmail: (email, code) => post<AuthSession>('/auth/verify-email', { email, code }),

        startSession: (session) => entrar(() => Promise.resolve(session), false),

        resendCode: async (email) => {
          const response = await post<{ message: string }>('/auth/resend-code', { email });
          return response.message;
        },

        logout: () => {
          // A API revoga o token (ele deixa de valer mesmo antes de vencer). No desktop quem o revoga é o main,
          // que é o dono do token; no navegador o pedido leva o token explicitamente, porque a limpeza local
          // acontece logo em seguida.
          const noDesktop = !!window.orbit?.token;
          const token = getToken();
          clearToken(noDesktop ? urlDaApi('') : undefined);
          set({ user: null, token: null, status: 'idle', error: null });
          if (token && !noDesktop) {
            void post('/auth/logout', undefined, { headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
          }
        },

        recoverPassword: async (email) => {
          const response = await post<{ message: string }>('/auth/recover', { email });
          return response.message;
        },

        resetPassword: async (token, password) => {
          const response = await post<{ message: string }>('/auth/reset-password', { token, password });
          return response.message;
        },

        clearError: () => set({ error: null }),

        applyPlayerProgress: (patch) => {
          const current = get().user;
          if (!current || current.role !== 'PLAYER') return;

          set({
            user: {
              ...current,
              player: {
                ...current.player,
                xp: patch.xp ?? current.player.xp,
                level: patch.level ?? current.player.level,
                balance: current.player.balance + (patch.balanceDelta ?? 0),
                pendingBalance: current.player.pendingBalance + (patch.pendingBalanceDelta ?? 0),
                completedSessions:
                  current.player.completedSessions + (patch.completedSessionsDelta ?? 0),
              },
            },
          });
        },
      };
    },
    {
      name: STORAGE_KEYS.user,
      storage: createJSONStorage(() => localStorage),
      // Só a escolha "Lembrar login" fica no navegador. O perfil (papel, saldo, dados pessoais) NÃO é
      // persistido: quem edita o storage não ganha papel nenhum, e o app o busca na API ao abrir
      // (`restaurarSessao`). O TOKEN também não: ele vive só em `tokenStorage`.
      partialize: (state) => ({ remember: state.remember }),
      // Perfil que uma versão anterior deixou guardado é descartado na leitura.
      merge: (salvo, atual) => ({ ...atual, remember: (salvo as { remember?: boolean } | undefined)?.remember ?? atual.remember }),
    },
  ),
);

/**
 * Ao abrir o app: com token guardado, pede o perfil à API (a fonte da verdade do papel e do saldo).
 * Token recusado ou rede fora do ar deixam o app no login; o 401 já limpa o token no interceptor.
 */
export async function restaurarSessao(): Promise<void> {
  // Perfil que versões anteriores deixaram no storage: regravar o estado com `partialize` o sobrescreve.
  try {
    sessionStorage.removeItem(STORAGE_KEYS.user);
    useAuthStore.setState({ remember: useAuthStore.getState().remember });
  } catch {
    /* storage indisponível */
  }
  const token = getToken();
  if (!token) return;
  try {
    const me = await get<AuthUser>('/auth/me');
    const role = (me as { role?: string } | undefined)?.role;
    if (role === 'STUDIO' || role === 'PLAYER') {
      useAuthStore.setState({ user: me, token, status: 'authenticated', error: null });
    }
  } catch {
    /* sem sessão: segue para o login */
  }
}

/*
 * A API recusou o token guardado (venceu, a senha mudou, a conta foi
 * suspensa): sai da conta e limpa o cache, e o guard das rotas volta ao login.
 */
if (typeof window !== 'undefined') {
  window.addEventListener(SESSAO_EXPIRADA, () => {
    if (!useAuthStore.getState().user) return;
    useAuthStore.getState().logout();
    queryClient.clear();
  });
}

// --- Seletores tipados -------------------------------------------------------

export const selectIsAuthenticated = (state: AuthState) => !!state.user && !!state.token;

export const selectRole = (state: AuthState): UserRole | null => state.user?.role ?? null;

export function useStudioUser(): StudioUser | null {
  const user = useAuthStore((state) => state.user);
  return user?.role === 'STUDIO' ? user : null;
}

export function usePlayerUser(): PlayerUser | null {
  const user = useAuthStore((state) => state.user);
  return user?.role === 'PLAYER' ? user : null;
}
