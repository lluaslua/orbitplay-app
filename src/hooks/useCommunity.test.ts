import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { get } from '@/lib/api';
import type { ChatMessage } from '@/types';
import { MENSAGENS_POR_PAGINA, juntarHistorico, useHistoricoDoCanal } from './useCommunity';

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>();
  return { ...original, get: vi.fn() };
});

const mensagem = (n: number): ChatMessage =>
  ({ id: `m-${String(n).padStart(4, '0')}`, channelId: 'geral', text: `mensagem ${n}`, sentAt: new Date(2026, 10, 1, 0, n).toISOString() }) as ChatMessage;
const faixa = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => mensagem(de + i));

describe('juntarHistorico', () => {
  it('põe o histórico antes da página recente, sem repetir o que as duas têm', () => {
    const resultado = juntarHistorico(faixa(1, 5), faixa(4, 8));
    expect(resultado.map((m) => m.id)).toEqual(faixa(1, 8).map((m) => m.id));
  });
});

describe('useHistoricoDoCanal', () => {
  beforeEach(() => vi.mocked(get).mockReset());

  it('uma conversa curta não oferece histórico e não pede nada à API', () => {
    const { result } = renderHook(() => useHistoricoDoCanal('jogo-1', 'geral', faixa(1, 30)));
    expect(result.current.temMais).toBe(false);
    expect(result.current.todas).toHaveLength(30);
    expect(get).not.toHaveBeenCalled();
  });

  it('página recente cheia indica mais atrás: pede por cursor, a partir da mensagem mais antiga', async () => {
    const recentes = faixa(201, 200 + MENSAGENS_POR_PAGINA);
    vi.mocked(get).mockResolvedValueOnce(faixa(1, 200));
    const { result } = renderHook(() => useHistoricoDoCanal('jogo-1', 'geral', recentes));
    expect(result.current.temMais).toBe(true);

    await act(() => result.current.carregarAnteriores());

    expect(get).toHaveBeenCalledWith('/games/jogo-1/community/channels/geral/messages', { before: 'm-0201' });
    expect(result.current.todas).toHaveLength(2 * MENSAGENS_POR_PAGINA);
    expect(result.current.todas[0].id).toBe('m-0001');
    // A página veio cheia (200): ainda pode haver mais.
    expect(result.current.temMais).toBe(true);
  });

  it('uma página menor que o limite é o começo da conversa: acaba o histórico', async () => {
    const recentes = faixa(101, 100 + MENSAGENS_POR_PAGINA);
    vi.mocked(get).mockResolvedValueOnce(faixa(1, 100));
    const { result } = renderHook(() => useHistoricoDoCanal('jogo-1', 'geral', recentes));

    await act(() => result.current.carregarAnteriores());

    expect(result.current.temMais).toBe(false);
  });

  it('se a API falha, o histórico fica como estava e dá para tentar de novo', async () => {
    const recentes = faixa(1, MENSAGENS_POR_PAGINA);
    vi.mocked(get).mockRejectedValueOnce({ message: 'caiu' });
    const { result } = renderHook(() => useHistoricoDoCanal('jogo-1', 'geral', recentes));

    await act(() => result.current.carregarAnteriores());

    expect(result.current.falhou).toBe(true);
    expect(result.current.todas).toHaveLength(MENSAGENS_POR_PAGINA);
    expect(result.current.temMais).toBe(true);
  });

  it('não confunde o balão provisório (ainda não confirmado) com a mensagem mais antiga', async () => {
    const provisoria = { ...mensagem(0), id: 'provisoria-1' };
    vi.mocked(get).mockResolvedValueOnce([]);
    const recentes = [provisoria, ...faixa(1, MENSAGENS_POR_PAGINA - 1)];
    const { result } = renderHook(() => useHistoricoDoCanal('jogo-1', 'geral', recentes));

    await act(() => result.current.carregarAnteriores());

    expect(get).toHaveBeenCalledWith(expect.any(String), { before: 'm-0001' });
  });
});
