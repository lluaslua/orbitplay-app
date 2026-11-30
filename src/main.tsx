import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { Sobreposicao } from '@/components/Player/Sobreposicao';
import { queryClient } from '@/lib/queryClient';
import { definirPlataforma } from '@/lib/api';
import { restaurarToken } from '@/lib/tokenStorage';
import { restaurarSessao } from '@/stores/authStore';
import { useTestStore } from '@/stores/testStore';
import './styles/globals.css';
import './App.css';

/**
 * A sobreposição por cima do jogo é uma janela à parte (electron/sobreposicao.ts) que carrega este mesmo
 * pacote: ela monta só o painel, sem sessão, rascunho nem roteador — e sem tocar na janela principal.
 */
function montarSobreposicao() {
  // Antes do primeiro quadro: senão o fundo escuro do `body` pisca por trás do painel.
  document.documentElement.classList.add('sobreposicao');
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <Sobreposicao />
    </React.StrictMode>,
  );
}

/** Boot: prepara plataforma, token e rascunho antes de montar o React. */
async function bootstrap() {
  if (window.location.hash.startsWith('#/sobreposicao')) return montarSobreposicao();
  // No app desktop a API sabe em que sistema o tester joga (teste incompatível fica indisponível).
  if (window.orbit) definirPlataforma(await window.orbit.getPlatform());
  // O token lembrado fica cifrado no main: carrega e, com ele, busca o perfil na API.
  await restaurarToken();
  await restaurarSessao();
  // O rascunho do teste vem do IndexedDB (assíncrono): a tela só monta com ele já carregado.
  await useTestStore.persist.rehydrate();

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </React.StrictMode>,
  );
}

void bootstrap();
