import { beforeEach, expect, it, vi } from 'vitest';
import { post, SESSAO_EXPIRADA } from '@/lib/api';
import { STORAGE_KEYS } from '@/utils/constants';
import { CONTA_SEM_APP, useAuthStore } from './authStore';

// O cadastro não tem rota no mock: a resposta da API é simulada aqui.
vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>();
  return { ...original, post: vi.fn() };
});

const sessao = (role: string) => ({
  token: 'token-novo',
  expiresAt: '2026-12-31T00:00:00.000Z',
  user: { id: 'u-1', name: 'Ana', email: 'ana@x.com', role, status: 'ACTIVE', createdAt: '2026-10-05T00:00:00.000Z' },
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(post).mockReset();
  vi.mocked(post).mockResolvedValue(undefined);
  useAuthStore.setState({ user: null, token: null, status: 'idle', error: null });
});

it('criar a conta já entra no app, como o login', async () => {
  vi.mocked(post).mockResolvedValueOnce(sessao('PLAYER'));

  await useAuthStore.getState().register({ role: 'PLAYER', name: 'Ana', email: 'ana@x.com', password: 'Senha@123' });

  expect(vi.mocked(post).mock.calls[0][0]).toBe('/auth/register');
  expect(useAuthStore.getState()).toMatchObject({ token: 'token-novo', status: 'authenticated' });
  // Sem "Lembrar login" o token fica só na sessão do navegador (não em localStorage).
  expect(sessionStorage.getItem(STORAGE_KEYS.token)).toBe('token-novo');
  expect(localStorage.getItem(STORAGE_KEYS.token)).toBeNull();
});

it('conta da administração da plataforma não entra no app', async () => {
  vi.mocked(post).mockResolvedValueOnce(sessao('OWNER'));

  await expect(
    useAuthStore.getState().login({ email: 'owner@x.com', password: '123456', role: 'PLAYER' }),
  ).rejects.toMatchObject({ message: CONTA_SEM_APP });

  expect(useAuthStore.getState()).toMatchObject({ user: null, error: CONTA_SEM_APP });
  expect(localStorage.getItem(STORAGE_KEYS.token)).toBeNull();
});

it('sessão recusada pela API sai da conta', async () => {
  vi.mocked(post).mockResolvedValueOnce(sessao('STUDIO'));
  await useAuthStore.getState().login({ email: 'ana@x.com', password: '123456', role: 'STUDIO' });

  window.dispatchEvent(new Event(SESSAO_EXPIRADA));

  expect(useAuthStore.getState()).toMatchObject({ user: null, token: null });
});

it('com a verificação de e-mail ligada, o cadastro não entra: devolve o pendente e segue para o código', async () => {
  vi.mocked(post).mockResolvedValueOnce({ email: 'ana@x.com', verificationRequired: true });

  const resultado = await useAuthStore.getState().register({ role: 'PLAYER', name: 'Ana', email: 'ana@x.com', password: 'Senha@123' });

  expect(resultado).toEqual({ email: 'ana@x.com', verificationRequired: true });
  expect(useAuthStore.getState()).toMatchObject({ user: null, token: null, status: 'idle', error: null });
  expect(sessionStorage.getItem(STORAGE_KEYS.token)).toBeNull();
});

it('o código certo confirma o e-mail e devolve a sessão, que só começa em startSession', async () => {
  vi.mocked(post).mockResolvedValueOnce(sessao('PLAYER'));

  const confirmada = await useAuthStore.getState().verifyEmail('ana@x.com', '123456');

  expect(vi.mocked(post).mock.calls[0]).toEqual(['/auth/verify-email', { email: 'ana@x.com', code: '123456' }]);
  // Até a tela de "E-mail verificado!" ser dispensada, o app segue sem sessão.
  expect(useAuthStore.getState()).toMatchObject({ user: null, token: null, status: 'idle' });

  await useAuthStore.getState().startSession(confirmada);
  expect(useAuthStore.getState()).toMatchObject({ token: 'token-novo', status: 'authenticated' });
});

it('código errado mostra o erro e não entra', async () => {
  vi.mocked(post).mockRejectedValueOnce({ message: 'Código inválido ou expirado.' });

  await expect(useAuthStore.getState().verifyEmail('ana@x.com', '000000')).rejects.toMatchObject({ message: 'Código inválido ou expirado.' });
  expect(useAuthStore.getState()).toMatchObject({ token: null, status: 'idle' });
});

it('reenviar o código devolve a mensagem da API', async () => {
  vi.mocked(post).mockResolvedValueOnce({ message: 'Se existir um cadastro, enviaremos um novo código.' });

  expect(await useAuthStore.getState().resendCode('ana@x.com')).toBe('Se existir um cadastro, enviaremos um novo código.');
  expect(vi.mocked(post).mock.calls[0]).toEqual(['/auth/resend-code', { email: 'ana@x.com' }]);
});
