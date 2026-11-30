# OrbitPlay — MVP de front-end

Plataforma de playtesting em tempo real para estúdios de games. App desktop (Electron) que fala com a `orbitplay-api`: **não há dados mockados** — suba a API antes (`npm run start:dev` na pasta dela) e o Postgres local (`npm run db:up`).

## Rodar

```bash
npm install
```

```bash
npm run dev
```

Abre em http://localhost:5173. Para rodar dentro do Electron durante o desenvolvimento:

```bash
npm run dev:electron
```

### Contas de demonstração

Senha para todas: `123456`

| Perfil | E-mail |
| --- | --- |
| Estúdio | `studio@orbitplay.com` |
| Jogador | `player@orbitplay.com` |

O login valida o perfil contra a aba escolhida — entrar com a conta de estúdio na aba "Sou um tester" é recusado.

## Gerar o executável

```bash
npm run build:win
```

Produz em `release/`:

- `OrbitPlay-0.1.0-setup.exe` — instalador NSIS (~84 MB)
- `win-unpacked/OrbitPlay.exe` — app já descompactado, roda direto

O ícone vem de `build/icon.png`, gerado por `node build/make-icon.mjs` (desenha o logo e codifica o PNG sem dependência externa).

## Atualização automática (local)

```bash
npm run release
```

Sobe a versão (patch), empacota e publica em `~/OrbitPlayFeed`.

> **O feed local só funciona em desenvolvimento** (`npm run dev:electron`), onde aparece a faixa com a versão nova. No **app instalado ele está desligado**: sem assinatura de código, uma pasta gravável por qualquer programa do usuário seria um caminho para executar um instalador falso (auditoria S-04). Para atualizar o app instalado, rode o instalador novo por cima.

Como funciona: `scripts/publish-local.mjs` escreve um `latest.json` ao lado do instalador; ao abrir, o app compara com a própria versão. Sem servidor, sem conta, sem rede. Para apontar para outra pasta, use a variável `ORBITPLAY_FEED`.

**Por que não usamos `electron-updater`:** ele só busca o feed por HTTP, o que exigiria um servidor no ar toda vez que o app abrisse. Quando for distribuir de verdade, ele é o caminho — aí a troca é o provider, não a interface.

**Por que o aviso não é um diálogo nativo:** a primeira versão usava `dialog.showMessageBox` na inicialização e ele retornou "Atualizar agora" **sem nenhum clique**, disparando o instalador sozinho. Hoje o processo main só responde "existe versão nova?"; quem decide é a faixa dentro do app. `runInstaller` não é alcançável sem uma ação do usuário.

Diagnóstico fica em `%APPDATA%\orbitplay-desktop\updater.log` — sem ele, uma checagem que devolve `null` é indistinguível de "não há atualização".

### "Cannot create symbolic link" — já resolvido automaticamente

O electron-builder baixa o pacote `winCodeSign` para pegar o `rcedit`, que grava ícone e metadados no `.exe`. Esse `.7z` traz symlinks do macOS, e o Windows só permite criá-los com **Modo de Desenvolvedor** ligado ou terminal como administrador. Sem isso a extração falha, o electron-builder tenta 4 vezes e desiste — **sem gerar instalador**. O `win-unpacked` ainda sai, então o erro passa fácil despercebido.

`scripts/ensure-wincodesign.mjs` roda antes do empacotamento e extrai o pacote excluindo `darwin*` (pasta que só serve para assinar builds de macOS). Não é preciso fazer nada.

**A pegadinha:** o cache fica em `Cache\winCodeSign\2.6.0` — só a versão, **sem** o prefixo `winCodeSign-` que aparece na URL de download. Pré-extrair usando o nome da URL não adianta: o app-builder ignora a pasta e baixa tudo de novo.

O script também confere o **SHA-256** do `.7z` (download e cache) antes de extrair (auditoria S-11): se não bater, o build para. Ao subir a versão do `winCodeSign`, recalcule o hash e troque `SHA256_ESPERADO` no script.

### Assinatura de código (auditoria S-07)

O instalador **sai sem assinatura**, e o Windows SmartScreen mostra "editor desconhecido" (clique em *Mais informações → Executar assim mesmo*). Os Electron Fuses já estão ligados (`electron-builder.yml`). Assinar exige um certificado de uma autoridade reconhecida; certificado autoassinado não resolve, porque o SmartScreen continua avisando. O electron-builder assina sozinho quando as variáveis existem, sem mudar nenhum arquivo:

```powershell
$env:CSC_LINK = "C:\caminho\certificado.pfx"      # ou base64 do .pfx
$env:CSC_KEY_PASSWORD = "senha-do-certificado"
npm run build:win
```

Caminhos para obter o certificado: pago (certificado de assinatura OV/EV, ou Azure Trusted Signing, cerca de US$ 10/mês) ou gratuito pela **SignPath Foundation**, que assina projetos de código aberto aprovados (exige repositório público com licença open source reconhecida, como a MIT). O certificado e a senha nunca entram no git. No macOS, `hardenedRuntime` já está ligado; para notarizar é preciso uma conta Apple Developer (US$ 99/ano) e as variáveis `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` e `APPLE_TEAM_ID`.

## Stack

React 18 · TypeScript · Vite 6 · Electron 44 · Tailwind 3 · Zustand · TanStack Query · React Hook Form + Zod · Recharts · Radix UI · Axios · Vitest

## De onde vêm os dados

Tudo vem da `orbitplay-api`, no endereço de `VITE_API_URL` (padrão `http://localhost:3333/api`, em `.env.local`). Não existe camada de mock: o fluxo de desenvolvimento é a API local com o seed (`npm run db:seed` na API), com as contas de demonstração do README dela. Os testes unitários do app usam uma API falsa mínima só deles (`src/test/apiFalsa.ts`).

## Design system

Os tokens vêm do arquivo Figma "Orbit Play" (`VaWtE2wPPYL7GvMqxCY2zY`), prancha *Design System*.

O arquivo tem **duas coleções de variables** que não são equivalentes:

| | Coleção pt-BR | Coleção en |
| --- | --- | --- |
| Onde | componentes = UI do app | landing page (frames `Home`) |
| Tema | claro (`#F3F4F8`) | escuro (`#080321`) |
| Ação | `#2563EB` | `#875AF2` / `#248FF7` |
| Neutros | `#8A8D91` `#C5C9CE` `#E5E5ED` | `#585D68` `#A0A3A9` `#E7E8E9` |

No código: a do app vive em `orbit.*`, a da landing em `orbit.mkt.*`. Misturar as duas gera cor errada.

São também **duas famílias tipográficas**: Montserrat (display em *Bold Italic*, headline, corpo, botões) e Ubuntu (labels, tags, títulos pequenos).

Gráficos usam as 14 cores `Graphic` da prancha Color, expostas em `src/utils/colors.ts`.

## Estrutura

```
electron/          processo main, preload e config de build
src/
  components/      Auth · Studio · Player · Admin · Common · UI
  pages/           as 20 telas, carregadas sob demanda
  hooks/           TanStack Query por domínio
  stores/          Zustand: auth, games, testes
  types/           contratos compartilhados com o backend futuro
  utils/           paleta, constantes e helpers
```

## Estado do MVP

As telas estão implementadas e navegáveis, e a fundação já foi refeita em cima do Figma: tema escuro, barra de título do Electron, navegação no topo e tokens colapsados numa paleta só.

**Falta refazer o layout de cada tela a partir do frame correspondente** e trocar os fixtures para o conteúdo do Figma. Hoje o layout ainda é interpretação; os componentes e os tokens é que vieram com valores exatos.

Telas sem frame no Figma foram removidas a pedido — `Novo Jogo` e a `Central de Usuários`, junto com o perfil de administrador inteiro. Itens de menu que o Figma desenha mas não tem tela (Benchmark, Tutorial e formação, Comunidade) aparecem inertes, sem navegar.

### Onde ficam as telas no Figma

Página `Design` (`1:71`), cluster de 1920px. O cluster de 1440px é iteração anterior e a página `Slide` é apresentação — ambos fora do escopo.

Ao listar as páginas do arquivo, o MCP oficial devolve só `Cover + Logo` e `Design System`, **omitindo `Design`**. Ele enxerga a página normalmente quando recebe o nodeId; é só a listagem que mente. Para enumerar páginas, use o `figma-bridge`, que lê o documento vivo pelo plugin.

## Sessão e armazenamento no navegador

- **No app desktop o renderer não tem o token.** Ele vive no processo main (`electron/token.ts`): em memória e, com "Lembrar login", cifrado pelo sistema (`safeStorage`). O renderer manda um marcador no `Authorization` e o main o troca pelo token de verdade em `onBeforeSendHeaders`, só para a API configurada. Downloads e abertura do jogo usam o token do main, e é o main quem busca o nome e o hash da build na API. No logout o main revoga o token na API e o esquece.
- No navegador (sem Electron) o token fica no `localStorage` (com "Lembrar login") ou no `sessionStorage`.
- O perfil (papel, saldo, dados pessoais) não é guardado no navegador: ao abrir, o app o busca em `/auth/me`.
- O rascunho do teste (com imagens do A/B) fica no IndexedDB (`src/lib/idbStorage.ts`).
- `npm run lint` roda o ESLint (typescript-eslint e regras de hooks).
