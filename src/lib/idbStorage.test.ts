import { beforeEach, describe, expect, it } from 'vitest';
import { idbStorage } from '@/lib/idbStorage';

describe('idbStorage — sem IndexedDB (jsdom) cai no localStorage', () => {
  beforeEach(() => localStorage.clear());

  it('grava, lê e apaga o valor', async () => {
    await idbStorage.setItem('rascunho', '{"a":1}');
    expect(await idbStorage.getItem('rascunho')).toBe('{"a":1}');
    await idbStorage.removeItem('rascunho');
    expect(await idbStorage.getItem('rascunho')).toBeNull();
  });

  it('lê o que uma versão anterior deixou no localStorage', async () => {
    localStorage.setItem('antigo', 'valor-antigo');
    expect(await idbStorage.getItem('antigo')).toBe('valor-antigo');
  });

  it('cota cheia não derruba a tela', async () => {
    const setItem = localStorage.setItem.bind(localStorage);
    Storage.prototype.setItem = () => {
      throw new DOMException('cheio', 'QuotaExceededError');
    };
    try {
      await expect(idbStorage.setItem('x', 'y')).resolves.toBeUndefined();
    } finally {
      Storage.prototype.setItem = setItem as typeof Storage.prototype.setItem;
    }
  });
});
