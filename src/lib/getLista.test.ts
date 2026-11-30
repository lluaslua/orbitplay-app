import { afterEach, expect, it, vi } from 'vitest';
import { api, getLista } from './api';

afterEach(() => vi.restoreAllMocks());

const pagina = (itens: number[], total?: number) => ({
  data: itens,
  headers: total === undefined ? {} : { 'x-total-count': String(total) },
});

it('junta as páginas até alcançar o total informado em X-Total-Count', async () => {
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValueOnce(pagina([1, 2], 5))
    .mockResolvedValueOnce(pagina([3, 4], 5))
    .mockResolvedValueOnce(pagina([5], 5));
  expect(await getLista<number>('/jogos', { studioId: 'a' })).toEqual([1, 2, 3, 4, 5]);
  expect(get).toHaveBeenCalledTimes(3);
  expect(get.mock.calls[0][1]).toEqual({ params: { studioId: 'a', page: 1, pageSize: 100 } });
  expect(get.mock.calls[2][1]).toEqual({ params: { studioId: 'a', page: 3, pageSize: 100 } });
});

it('sem X-Total-Count (mock) a primeira resposta já é a lista inteira', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValueOnce(pagina([1, 2, 3]));
  expect(await getLista<number>('/jogos')).toEqual([1, 2, 3]);
  expect(get).toHaveBeenCalledTimes(1);
});

it('para se uma página vier vazia, sem repetir a requisição para sempre', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValueOnce(pagina([1], 9)).mockResolvedValueOnce(pagina([], 9));
  expect(await getLista<number>('/jogos')).toEqual([1]);
  expect(get).toHaveBeenCalledTimes(2);
});
