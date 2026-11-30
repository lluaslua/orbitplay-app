import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { arquivoDoApp, rotaDoLink, rotaDosArgumentos, urlDoApp } from './seguranca';

describe('urlDoApp (S-05)', () => {
  afterEach(() => {
    delete process.env.VITE_DEV_SERVER_URL;
  });

  it('aceita só o index.html do app://orbitplay, com ou sem hash e query', () => {
    expect(urlDoApp('app://orbitplay/index.html')).toBe(true);
    expect(urlDoApp('app://orbitplay/index.html#/studio/games')).toBe(true);
    expect(urlDoApp('app://orbitplay/index.html?x=1')).toBe(true);
  });

  it('recusa outro host, outro arquivo, file:// e esquemas de rede', () => {
    expect(urlDoApp('app://outro/index.html')).toBe(false);
    expect(urlDoApp('app://orbitplay/evil.html')).toBe(false);
    expect(urlDoApp('app://orbitplay.evil.com/index.html')).toBe(false);
    expect(urlDoApp('file:///C:/Users/x/AppData/builds/jogo/index.html')).toBe(false);
    expect(urlDoApp('https://orbitplay-api.onrender.com/index.html')).toBe(false);
    expect(urlDoApp('')).toBe(false);
    expect(urlDoApp(undefined)).toBe(false);
  });

  it('em desenvolvimento aceita a origem exata do dev server, não um host que só começa igual', () => {
    process.env.VITE_DEV_SERVER_URL = 'http://localhost:5173';
    expect(urlDoApp('http://localhost:5173/#/login')).toBe(true);
    expect(urlDoApp('http://localhost:5173.evil.com/')).toBe(false);
    expect(urlDoApp('app://orbitplay/index.html')).toBe(false);
  });
});

describe('arquivoDoApp (S-05)', () => {
  const raiz = path.resolve('/app/dist');

  it('resolve arquivos de dentro da pasta e manda / para o index.html', () => {
    expect(arquivoDoApp(raiz, '/')).toBe(path.join(raiz, 'index.html'));
    expect(arquivoDoApp(raiz, '/assets/app.js')).toBe(path.join(raiz, 'assets', 'app.js'));
    expect(arquivoDoApp(raiz, '/images/games/a%20b.jpg')).toBe(path.join(raiz, 'images', 'games', 'a b.jpg'));
  });

  it('recusa caminho que sai da pasta, codificado ou não', () => {
    expect(arquivoDoApp(raiz, '/../secreto.txt')).toBeNull();
    expect(arquivoDoApp(raiz, '/%2e%2e/secreto.txt')).toBeNull();
    expect(arquivoDoApp(raiz, '/assets/../../secreto.txt')).toBeNull();
    expect(arquivoDoApp(raiz, '/..%5Csecreto.txt')).toBeNull();
    expect(arquivoDoApp(raiz, '/a%00.js')).toBeNull();
    expect(arquivoDoApp(raiz, '/%E0%A4%A')).toBeNull();
  });
});

describe('rotaDoLink (link do e-mail de recuperação de senha)', () => {
  const token = 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8s9T0';

  it('aceita só orbitplay://reset-password com um token no formato da API', () => {
    expect(rotaDoLink(`orbitplay://reset-password?token=${token}`)).toBe(`/reset-password?token=${token}`);
    // O Windows acrescenta uma barra ao host.
    expect(rotaDoLink(`orbitplay://reset-password/?token=${token}`)).toBe(`/reset-password?token=${token}`);
  });

  it('ignora outro host, outro esquema, token curto ou com caracteres estranhos', () => {
    expect(rotaDoLink(`orbitplay://login?token=${token}`)).toBeNull();
    expect(rotaDoLink(`https://reset-password/?token=${token}`)).toBeNull();
    expect(rotaDoLink('orbitplay://reset-password?token=curto')).toBeNull();
    expect(rotaDoLink('orbitplay://reset-password?token=' + 'a'.repeat(200))).toBeNull();
    expect(rotaDoLink(`orbitplay://reset-password?token=${token}%2F..%2F..`)).toBeNull();
    expect(rotaDoLink(`orbitplay://reset-password?token=${token}&next=https://evil.example`)).toBe(`/reset-password?token=${token}`);
    expect(rotaDoLink('orbitplay://reset-password')).toBeNull();
    expect(rotaDoLink(undefined)).toBeNull();
    expect(rotaDoLink('isto não é uma URL')).toBeNull();
  });

  it('acha o link entre os argumentos da linha de comando', () => {
    const link = `orbitplay://reset-password?token=${token}`;
    expect(rotaDosArgumentos(['C:\OrbitPlay.exe', '--flag', link])).toBe(`/reset-password?token=${token}`);
    expect(rotaDosArgumentos(['C:\OrbitPlay.exe'])).toBeNull();
  });
});
