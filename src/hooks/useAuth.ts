import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { queryClient } from '@/lib/queryClient';
import { ROUTES } from '@/utils/constants';
import type { LoginCredentials, RegisterPayload, UserRole } from '@/types';

/**
 * Ponte entre o authStore e a navegacao.
 * As telas usam este hook; ninguem chama o store direto para login/logout.
 */
export function useAuth() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const status = useAuthStore((state) => state.status);
  const error = useAuthStore((state) => state.error);
  const remember = useAuthStore((state) => state.remember);
  const loginAction = useAuthStore((state) => state.login);
  const registerAction = useAuthStore((state) => state.register);
  const verifyEmail = useAuthStore((state) => state.verifyEmail);
  const startSession = useAuthStore((state) => state.startSession);
  const resendCode = useAuthStore((state) => state.resendCode);
  const resetPassword = useAuthStore((state) => state.resetPassword);
  const logoutAction = useAuthStore((state) => state.logout);
  const recoverPassword = useAuthStore((state) => state.recoverPassword);
  const clearError = useAuthStore((state) => state.clearError);

  const homeFor = useCallback((role: UserRole) => {
    return role === 'STUDIO' ? ROUTES.studio.home : ROUTES.player.home;
  }, []);

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      const loggedUser = await loginAction(credentials);
      navigate(homeFor(loggedUser.role), { replace: true });
      return loggedUser;
    },
    [loginAction, navigate, homeFor],
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const resultado = await registerAction(payload);
      if ('verificationRequired' in resultado) {
        navigate(ROUTES.verifyEmail, { replace: true, state: { email: resultado.email } });
        return resultado;
      }
      navigate(homeFor(resultado.role), { replace: true });
      return resultado;
    },
    [registerAction, navigate, homeFor],
  );


  const logout = useCallback(() => {
    logoutAction();
    // Sem isso a proxima conta veria o cache da anterior.
    queryClient.clear();
    navigate(ROUTES.login, { replace: true });
  }, [logoutAction, navigate]);

  return {
    user,
    token,
    status,
    error,
    remember,
    isAuthenticated: !!user && !!token,
    isLoading: status === 'loading',
    role: user?.role ?? null,
    login,
    register,
    verifyEmail,
    startSession,
    resendCode,
    logout,
    recoverPassword,
    resetPassword,
    clearError,
    homeFor,
  };
}
