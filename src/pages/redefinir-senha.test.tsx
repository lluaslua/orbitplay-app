import { render } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expect, it } from 'vitest';
import RedefinirSenhaPage from './redefinir-senha';

const TOKEN = 'a'.repeat(48);

function Sonda({ aoLer }: { aoLer: (busca: string) => void }) {
  aoLer(useLocation().search);
  return null;
}

function montar(estrito: boolean, rotas: string[]) {
  let busca = '';
  const arvore = (
    <MemoryRouter initialEntries={rotas}>
      <Sonda aoLer={(valor) => (busca = valor)} />
      <Routes>
        <Route path="/reset-password" element={<RedefinirSenhaPage />} />
      </Routes>
    </MemoryRouter>
  );
  const tela = render(estrito ? <StrictMode>{arvore}</StrictMode> : arvore);
  return { tela, busca: () => busca };
}

it('o token do link sai da URL logo na abertura e a tela continua com ele', async () => {
  const { tela, busca } = montar(false, [`/reset-password?token=${TOKEN}`]);
  await tela.findByLabelText(/Nova senha/);

  expect(busca()).toBe('');
  expect(tela.queryByText(/link está incompleto/)).toBeNull();
});

it('também em modo estrito (dev): a URL é limpa e o token não se perde', async () => {
  const { tela, busca } = montar(true, [`/reset-password?token=${TOKEN}`]);
  await tela.findByLabelText(/Nova senha/);

  expect(busca()).toBe('');
  expect(tela.queryByText(/link está incompleto/)).toBeNull();
});

it('sem token, a tela avisa que o link está incompleto', () => {
  const { tela } = montar(false, ['/reset-password']);

  expect(tela.getByText(/link está incompleto/)).toBeTruthy();
});

it('no HashRouter do app o token também sai do endereço', async () => {
  const { HashRouter } = await import('react-router-dom');
  window.location.hash = `#/reset-password?token=${TOKEN}`;
  const tela = render(
    <StrictMode>
      <HashRouter>
        <Routes>
          <Route path="/reset-password" element={<RedefinirSenhaPage />} />
        </Routes>
      </HashRouter>
    </StrictMode>,
  );
  await tela.findByLabelText(/Nova senha/);
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(window.location.hash).toBe('#/reset-password');
  expect(tela.queryByText(/link está incompleto/)).toBeNull();
});

it('um link novo com a tela já aberta troca o token (não fica com o antigo nem com "incompleto")', async () => {
  const { HashRouter } = await import('react-router-dom');
  window.location.hash = '#/reset-password';
  const tela = render(
    <HashRouter>
      <Routes>
        <Route path="/reset-password" element={<RedefinirSenhaPage />} />
      </Routes>
    </HashRouter>,
  );
  expect(tela.getByText(/link está incompleto/)).toBeTruthy();

  window.location.hash = `#/reset-password?token=${TOKEN}`;
  await tela.findByLabelText(/Nova senha/);

  expect(tela.queryByText(/link está incompleto/)).toBeNull();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(window.location.hash).toBe('#/reset-password');
});
