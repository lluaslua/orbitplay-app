import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSAO_NO_MAIN, clearToken, getToken, restaurarToken, setToken } from '@/lib/tokenStorage';
import { STORAGE_KEYS } from '@/utils/constants';

describe('tokenStorage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('sem "Lembrar login" o token fica só na sessão (some ao fechar)', () => {
    setToken('abc', false);
    expect(sessionStorage.getItem(STORAGE_KEYS.token)).toBe('abc');
    expect(localStorage.getItem(STORAGE_KEYS.token)).toBeNull();
    expect(getToken()).toBe('abc');
  });

  it('com "Lembrar login" o token vai para o localStorage e não sobra cópia na sessão', () => {
    setToken('abc', false);
    setToken('xyz', true);
    expect(localStorage.getItem(STORAGE_KEYS.token)).toBe('xyz');
    expect(sessionStorage.getItem(STORAGE_KEYS.token)).toBeNull();
    expect(getToken()).toBe('xyz');
  });

  it('clearToken limpa os dois lugares', () => {
    setToken('a', true);
    sessionStorage.setItem(STORAGE_KEYS.token, 'b');
    clearToken();
    expect(getToken()).toBeNull();
  });
});

/** No app desktop o token vive no processo main: o renderer só tem um marcador (auditoria S-03). */
describe('tokenStorage no app desktop', () => {
  const token = { salvar: vi.fn(), carregar: vi.fn(), apagar: vi.fn() };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    token.salvar.mockReset().mockResolvedValue(true);
    token.carregar.mockReset().mockResolvedValue(false);
    token.apagar.mockReset().mockResolvedValue(undefined);
    (window as unknown as { orbit: unknown }).orbit = { token };
  });
  afterEach(async () => {
    clearToken();
    delete (window as unknown as { orbit?: unknown }).orbit;
  });

  it('entrega o token ao main e não guarda o valor em lugar nenhum do renderer', async () => {
    await setToken('segredo-do-token', true);

    expect(token.salvar).toHaveBeenCalledWith('segredo-do-token', true);
    expect(getToken()).toBe(SESSAO_NO_MAIN);
    expect(getToken()).not.toContain('segredo');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('sem "Lembrar login" também vai para o main (que o guarda só em memória)', async () => {
    await setToken('abc', false);
    expect(token.salvar).toHaveBeenCalledWith('abc', false);
    expect(getToken()).toBe(SESSAO_NO_MAIN);
  });

  it('se o main não guardou, não há sessão', async () => {
    token.salvar.mockResolvedValueOnce(false);
    await setToken('abc', true);
    expect(getToken()).toBeNull();
  });

  it('restaurarToken pergunta ao main se há sessão lembrada; o valor nunca volta', async () => {
    token.carregar.mockResolvedValueOnce(true);
    await restaurarToken();
    expect(getToken()).toBe(SESSAO_NO_MAIN);

    clearToken();
    token.carregar.mockResolvedValueOnce(false);
    await restaurarToken();
    expect(getToken()).toBeNull();
  });

  it('um token que uma versão antiga deixou no localStorage é entregue ao main e some do navegador', async () => {
    localStorage.setItem('orbitplay:token', 'token-antigo');
    await restaurarToken();

    expect(token.salvar).toHaveBeenCalledWith('token-antigo', true);
    expect(localStorage.getItem('orbitplay:token')).toBeNull();
    expect(getToken()).toBe(SESSAO_NO_MAIN);
  });

  it('logout com o endereço da API manda o main revogar o token lá; sessão vencida só esquece', async () => {
    await setToken('abc', true);
    clearToken('http://localhost:3333/api');
    expect(token.apagar).toHaveBeenCalledWith('http://localhost:3333/api');
    expect(getToken()).toBeNull();

    await setToken('def', true);
    clearToken();
    expect(token.apagar).toHaveBeenLastCalledWith(undefined);
  });
});
