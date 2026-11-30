/**
 * Cliente HTTP unico do app.
 *
 * Fala sempre com a orbitplay-api (`VITE_API_URL`): o app nao tem camada de mock.
 */
import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import { clearToken, getToken } from '@/lib/tokenStorage';
import type { ApiError } from '@/types';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3333/api',
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

// Anexa o token guardado em cada requisicao.
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Normaliza o erro para o formato que as telas esperam.
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiError>) => {
    const normalized: ApiError = {
      message:
        error.response?.data?.message ??
        (error.code === 'ECONNABORTED'
          ? 'A requisição demorou demais. Tente novamente.'
          : 'Não foi possível concluir a operação.'),
      code: error.response?.data?.code ?? error.code,
      fields: error.response?.data?.fields,
    };

    // 401 numa chamada que levou token (o login nao leva) e sessao expirada:
    // o authStore escuta o evento, sai da conta e o guard volta para o login.
    if (error.response?.status === 401 && error.config?.headers?.Authorization) {
      clearToken();
      window.dispatchEvent(new Event(SESSAO_EXPIRADA));
    }

    return Promise.reject(normalized);
  },
);

/** Evento disparado quando a API recusa o token guardado. */
export const SESSAO_EXPIRADA = 'orbit:sessao-expirada';

/**
 * No Electron o app diz em que sistema roda (`X-Client-Platform`): a API marca
 * como indisponivel o teste cuja build nao roda nele. No navegador nada e barrado.
 */
export function definirPlataforma(plataforma: string) {
  api.defaults.headers.common['X-Client-Platform'] = plataforma;
}

/**
 * `Idempotency-Key` das escritas que nao podem duplicar (criar teste, pagar,
 * enviar a sessao): a mesma chave devolve a mesma resposta.
 */
export function comChave(chave: string): AxiosRequestConfig {
  return { headers: { 'Idempotency-Key': chave } };
}

/** Helper tipado - todas as rotas mockadas devolvem o recurso direto no body. */
export async function get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await api.get<T>(url, { params });
  return data;
}

/** A API entrega listas por página (50 por padrão, até 100) e o total em `X-Total-Count`. */
const ITENS_POR_PAGINA = 100;

/**
 * Lista inteira de um endpoint paginado: pede as páginas em sequência até juntar o total.
 * Sem o cabeçalho (mock e MSW devolvem tudo de uma vez) a primeira resposta já é a lista.
 */
export async function getLista<T>(url: string, params?: Record<string, unknown>): Promise<T[]> {
  const pedir = (page: number) => api.get<T[]>(url, { params: { ...params, page, pageSize: ITENS_POR_PAGINA } });
  const primeira = await pedir(1);
  const total = Number(primeira.headers?.['x-total-count']);
  const itens = [...primeira.data];
  for (let page = 2; Number.isFinite(total) && itens.length < total; page += 1) {
    const { data } = await pedir(page);
    if (!data.length) break;
    itens.push(...data);
  }
  return itens;
}

export async function post<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await api.post<T>(url, body, config);
  return data;
}

export async function patch<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await api.patch<T>(url, body, config);
  return data;
}

export async function put<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await api.put<T>(url, body, config);
  return data;
}

export async function del<T>(url: string): Promise<T> {
  const { data } = await api.delete<T>(url);
  return data;
}

/**
 * Upload multipart (a build da etapa 3). Sem timeout - a build pode ter GB - e
 * com o progresso de 0 a 1. O `Content-Type` padrao do cliente e JSON; aqui ele
 * vai como multipart para o navegador completar o boundary.
 */
export async function enviarArquivo<T>(
  url: string,
  form: FormData,
  onProgresso?: (fracao: number) => void,
): Promise<T> {
  const { data } = await api.post<T>(url, form, {
    timeout: 0,
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (evento) => {
      if (evento.total) onProgresso?.(evento.loaded / evento.total);
    },
  });
  return data;
}

/**
 * Download com progresso (a build do teste, no navegador). `totalEsperado` em
 * bytes cobre a resposta sem `Content-Length`.
 */
export async function baixarArquivo(
  url: string,
  { onProgresso, totalEsperado, signal }: { onProgresso?: (fracao: number) => void; totalEsperado?: number; signal?: AbortSignal } = {},
): Promise<Blob> {
  const { data } = await api.get<Blob>(url, {
    timeout: 0,
    responseType: 'blob',
    signal,
    onDownloadProgress: (evento) => {
      const total = evento.total ?? totalEsperado;
      if (total) onProgresso?.(Math.min(1, evento.loaded / total));
    },
  });
  return data;
}

/** URL completa de um caminho da API - para quem baixa fora do axios (o Electron). */
export function urlDaApi(caminho: string): string {
  return `${api.defaults.baseURL}${caminho}`;
}
