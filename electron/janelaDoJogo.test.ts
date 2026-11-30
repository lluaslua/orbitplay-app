import { describe, expect, it, vi } from 'vitest';

// Sem monitor de verdade: a conversão de pixel físico para DIP vira identidade.
vi.mock('electron', () => ({ screen: { screenToDipRect: (_janela: unknown, retangulo: unknown) => retangulo } }));

import { lerLinha } from './janelaDoJogo';

describe('lerLinha', () => {
  it('lê a janela do jogo na frente', () => {
    expect(lerLinha('ok 637 265 646 509 1')).toEqual({
      retangulo: { x: 637, y: 265, width: 646, height: 509 },
      minimizada: false,
      emFoco: true,
    });
  });

  it('lê a janela que não está na frente', () => {
    expect(lerLinha('ok 10 20 800 600 0')?.emFoco).toBe(false);
  });

  it('lê o jogo minimizado, sem retângulo', () => {
    expect(lerLinha('min 0 0 0 0 0')).toEqual({ retangulo: null, minimizada: true, emFoco: false });
  });

  it('lê o jogo ainda sem janela', () => {
    expect(lerLinha('nenhuma 0 0 0 0 0')).toEqual({ retangulo: null, minimizada: false, emFoco: false });
  });

  it('ignora linha que não é do rastreador', () => {
    expect(lerLinha('')).toBeNull();
    expect(lerLinha('Exception calling')).toBeNull();
    expect(lerLinha('ok a b c d 1')).toBeNull();
  });
});
