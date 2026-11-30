import { beforeEach, describe, expect, it, vi } from 'vitest';
import { restaurarSessao, useAuthStore } from '@/stores/authStore';
import { getToken, setToken } from '@/lib/tokenStorage';
import { api } from '@/lib/api';
import { STORAGE_KEYS } from '@/utils/constants';

describe('authStore — token e logout', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    useAuthStore.setState({ user: null, token: null, status: 'idle', error: null });
  });

  it('nem o token nem o perfil são persistidos: só a escolha "Lembrar login"', () => {
    setToken('segredo-do-token', false);
    useAuthStore.setState({
      user: { id: 'u1', role: 'STUDIO', name: 'Ana', email: 'a@a.com' } as never,
      token: 'segredo-do-token',
      remember: false,
    });
    const guardado = sessionStorage.getItem(STORAGE_KEYS.user) ?? localStorage.getItem(STORAGE_KEYS.user) ?? '';
    expect(guardado).not.toContain('u1');
    expect(guardado).not.toContain('Ana');
    expect(guardado).not.toContain('segredo-do-token');
    expect(guardado).toContain('remember');
  });

  it('logout apaga o token local e pede à API que o revogue, enviando o token explicitamente', async () => {
    setToken('token-a-revogar', true);
    useAuthStore.setState({ user: { id: 'u1', role: 'PLAYER' } as never, token: 'token-a-revogar' });
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });

    useAuthStore.getState().logout();

    expect(getToken()).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(post).toHaveBeenCalledWith('/auth/logout', undefined, {
      headers: { Authorization: 'Bearer token-a-revogar' },
    });
  });

  it('logout sem token não chama a API', () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} });
    useAuthStore.getState().logout();
    expect(post).not.toHaveBeenCalled();
  });

  it('ao abrir, o perfil vem da API e não do navegador', async () => {
    // Um perfil adulterado no storage (papel falso) não vale nada: o que manda é a resposta da API.
    localStorage.setItem(STORAGE_KEYS.user, JSON.stringify({ state: { user: { id: 'x', role: 'STUDIO' }, remember: true } }));
    setToken('token-valido', true);
    vi.spyOn(api, 'get').mockResolvedValue({ data: { id: 'u9', role: 'PLAYER', name: 'Real' } });

    await restaurarSessao();

    expect(useAuthStore.getState().user).toMatchObject({ id: 'u9', role: 'PLAYER' });
    expect(useAuthStore.getState().token).toBe('token-valido');
    expect(localStorage.getItem(STORAGE_KEYS.user) ?? '').not.toContain('STUDIO');
  });

  it('ao abrir sem token, não chama a API e fica sem perfil', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: {} });
    await restaurarSessao();
    expect(get).not.toHaveBeenCalled();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('com o token recusado pela API, fica sem perfil', async () => {
    setToken('token-vencido', true);
    vi.spyOn(api, 'get').mockRejectedValue({ response: { status: 401 } });
    await restaurarSessao();
    expect(useAuthStore.getState().user).toBeNull();
  });
});
