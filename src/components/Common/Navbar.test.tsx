import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import contas from '@/test/fixtures/contas.json';
import type { AuthUser } from '@/types';
import { Navbar } from './Navbar';

const estudio = contas.studio as AuthUser;
const tester = contas.player as AuthUser;

/** Expõe para onde o menu navegou. */
function RotaAtual() {
  return <p data-testid="rota">{useLocation().pathname}</p>;
}

function abrirMenuDoPerfil(user: AuthUser) {
  useAuthStore.setState({ user, token: 'token-teste' });
  render(
    <MemoryRouter>
      <Navbar />
      <RotaAtual />
    </MemoryRouter>,
  );
  fireEvent.keyDown(screen.getByRole('button', { expanded: false, name: /Blackstar|Guilherme/ }), {
    key: 'Enter',
  });
}

describe('menu do perfil', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, token: null });
  });

  it('mostra gerenciamento de acessos para o estúdio', () => {
    abrirMenuDoPerfil(estudio);

    const itens = screen.getAllByRole('menuitem').map((item) => item.textContent);
    expect(itens).toEqual(['Gerenciamento de acessos', 'Minha conta', 'Sair']);
  });

  it('esconde gerenciamento de acessos do tester', () => {
    abrirMenuDoPerfil(tester);

    const itens = screen.getAllByRole('menuitem').map((item) => item.textContent);
    expect(itens).toEqual(['Minha conta', 'Sair']);
  });

  it('abre o gerenciamento de acessos pelo menu', () => {
    abrirMenuDoPerfil(estudio);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Gerenciamento de acessos' }));

    expect(screen.getByTestId('rota').textContent).toBe('/studio/access');
  });

  it('abre a Minha conta do próprio perfil pelo menu', () => {
    abrirMenuDoPerfil(tester);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Minha conta' }));

    expect(screen.getByTestId('rota').textContent).toBe('/player/account');
  });

  it('encerra a sessão ao escolher sair', () => {
    abrirMenuDoPerfil(estudio);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Sair' }));

    expect(useAuthStore.getState().user).toBeNull();
  });
});
