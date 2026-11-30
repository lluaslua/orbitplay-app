import type { ReactElement, ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { api } from '@/lib/api';
import type { UserRole } from '@/types';
import { STORAGE_KEYS } from '@/utils/constants';
import { apiFalsa } from './apiFalsa';

// Os testes de hook falam com a API falsa em memória, nunca com a rede.
api.defaults.adapter = apiFalsa;

/**
 * Guarda o token de teste de um perfil, como o login faz. A API falsa lê o papel dele
 * (as rotas de "Gerenciamento de acessos" só respondem ao estúdio).
 */
export function entrarComo(role: UserRole) {
  localStorage.setItem(STORAGE_KEYS.token, `token-de-teste-${role}`);
}

export function clienteDeTeste() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

/** QueryClient novo e roteador em memória, o que toda tela e hook do app esperam por cima. */
export function Provedores({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={clienteDeTeste()}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

export function renderizarComProvedores(ui: ReactElement) {
  return render(ui, { wrapper: Provedores });
}
