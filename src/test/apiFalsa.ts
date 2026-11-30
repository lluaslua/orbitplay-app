/* eslint-disable @typescript-eslint/no-explicit-any -- o corpo cru do axios não tem tipo próprio; é só a API falsa dos testes */
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import acessos from './fixtures/acessos.json';

/**
 * API falsa só para os testes que precisam de uma resposta: um adapter do axios com as rotas de
 * "Gerenciamento de acessos" que as suítes usam. Não existe fora dos testes; o app de verdade
 * fala sempre com a orbitplay-api (cujas regras têm os próprios e2e).
 *
 * O papel vem do token: `token-de-teste-STUDIO` / `token-de-teste-PLAYER` (ver `entrarComo`).
 */
type Estado = { users: Array<Record<string, any>>; groups: Array<Record<string, any>> };

let estado: Estado = copia();

function copia(): Estado {
  return JSON.parse(JSON.stringify(acessos)) as Estado;
}

/** Volta ao dado original — as suítes que mudam o estado chamam no `beforeEach`. */
export function reiniciarApiFalsa() {
  estado = copia();
}

/** O `AccessOverview` como a API monta: grupos pelo nome em cada usuário, membros em cada grupo e o resumo. */
function visaoGeral() {
  const users: Array<Record<string, any>> = estado.users.map((u) => ({
    ...u,
    groups: estado.groups.filter((g) => (g.memberIds as string[]).includes(u.id)).map((g) => g.name),
  }));
  const groups = estado.groups.map((g) => {
    const members = (g.memberIds as string[])
      .map((id) => estado.users.find((u) => u.id === id))
      .filter(Boolean)
      .map((u) => ({ id: u!.id, name: u!.name, avatarUrl: u!.avatarUrl }));
    return { id: g.id, name: g.name, status: members.length ? 'ACTIVE' : 'INACTIVE', members };
  });
  return {
    summary: {
      activeUsers: users.filter((u) => u.status === 'ACTIVE').length,
      groups: groups.length,
      pendingInvites: users.filter((u) => u.status === 'PENDING').length,
      admins: users.filter((u) => u.admin).length,
    },
    users,
    groups,
  };
}

function resposta<T>(config: InternalAxiosRequestConfig, data: T, status = 200): AxiosResponse<T> {
  return { data, status, statusText: String(status), headers: {}, config };
}

function recusa(config: InternalAxiosRequestConfig, status: number, message: string): never {
  throw new AxiosError(message, 'ERR_BAD_REQUEST', config, null, resposta(config, { message }, status));
}

export const apiFalsa: AxiosAdapter = async (config) => {
  const metodo = (config.method ?? 'get').toUpperCase();
  const caminho = new URL(config.url ?? '', 'http://api.local').pathname.replace(/^\/api/, '');
  const autorizacao = String(config.headers?.Authorization ?? '');
  const papel = autorizacao.replace('Bearer token-de-teste-', '');
  if (!caminho.startsWith('/studio/access')) recusa(config, 404, `Rota sem resposta na API falsa: ${metodo} ${caminho}`);
  if (papel !== 'STUDIO') recusa(config, 403, 'Só o estúdio acessa o gerenciamento de acessos.');

  const corpo = typeof config.data === 'string' && config.data ? (JSON.parse(config.data) as Record<string, any>) : {};

  if (metodo === 'GET' && caminho === '/studio/access') return resposta(config, visaoGeral());

  const usuario = /^\/studio\/access\/users\/([^/]+)$/.exec(caminho);
  const grupo = /^\/studio\/access\/groups\/([^/]+)$/.exec(caminho);
  const comoUsuario = (u: Record<string, any>) => visaoGeral().users.find((x) => x.id === u.id)!;

  if (metodo === 'POST' && caminho === '/studio/access/users') {
    const novo = {
      id: `usr-${corpo.email}`,
      name: String(corpo.email).split('@')[0],
      email: corpo.email,
      status: 'PENDING',
      admin: false,
      lastAccessAt: null,
      permissions: { manageUsers: false, deleteUsers: false },
    };
    estado.users.push(novo);
    return resposta(config, comoUsuario(novo), 201);
  }
  if (metodo === 'PATCH' && usuario) {
    const alvo = estado.users.find((u) => u.id === usuario[1]);
    if (!alvo) recusa(config, 404, 'Usuário não encontrado.');
    if (corpo.status) alvo.status = corpo.status;
    if (corpo.permissions) alvo.permissions = { ...alvo.permissions, ...corpo.permissions };
    return resposta(config, comoUsuario(alvo));
  }
  if (metodo === 'DELETE' && usuario) {
    estado.users = estado.users.filter((u) => u.id !== usuario[1]);
    for (const g of estado.groups) g.memberIds = (g.memberIds as string[]).filter((id) => id !== usuario[1]);
    return resposta(config, { id: usuario[1] });
  }
  if (metodo === 'POST' && /^\/studio\/access\/users\/[^/]+\/password$/.test(caminho)) {
    return resposta(config, { message: 'Senha definida.' });
  }
  if (metodo === 'POST' && caminho === '/studio/access/groups') {
    const novo = { id: `grp-${corpo.name}`, name: corpo.name, memberIds: corpo.memberIds ?? [] };
    estado.groups.push(novo);
    return resposta(config, visaoGeral().groups.find((g) => g.id === novo.id), 201);
  }
  if (metodo === 'PATCH' && grupo) {
    const alvo = estado.groups.find((g) => g.id === grupo[1]);
    if (!alvo) recusa(config, 404, 'Grupo não encontrado.');
    if (corpo.name) alvo.name = corpo.name;
    if (corpo.memberIds) alvo.memberIds = corpo.memberIds;
    return resposta(config, visaoGeral().groups.find((g) => g.id === alvo.id));
  }
  if (metodo === 'DELETE' && grupo) {
    estado.groups = estado.groups.filter((g) => g.id !== grupo[1]);
    return resposta(config, { id: grupo[1] });
  }

  return recusa(config, 404, `Rota sem resposta na API falsa: ${metodo} ${caminho}`);
};
