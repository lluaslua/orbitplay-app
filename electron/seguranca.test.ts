import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { arquivoDoApp, urlDoApp } from './seguranca';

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
