# Patrimonium Web

Aplicação responsiva de gestão financeira familiar, construída com React, Vite e TypeScript.

## Requisitos

- Node.js 24
- npm
- API Patrimonium com o banco migrado e em execução

## Desenvolvimento

```powershell
npm ci
Copy-Item .env.example .env
npm run dev -- --host 0.0.0.0 --strictPort
```

Para abrir no iPhone sem publicar o site:

1. Conecte o computador e o iPhone à mesma rede Wi-Fi.
2. No `.env` da web, configure `VITE_API_URL` e `VITE_SOCKET_URL` com o endereço LAN do computador, por exemplo `http://192.168.1.20:3333`.
3. No `.env` da API, inclua `http://192.168.1.20:5173` em `CORS_ORIGIN`.
4. Inicie a API e a web; abra `http://192.168.1.20:5173` no Safari, substituindo o IP pelo endereço do computador.

O servidor da API já escuta na rede local. O firewall do computador precisa permitir as portas `3333` e `5173`. Use somente em uma rede confiável; essa configuração não publica o site na internet.

## Deploy no Cloudflare Pages

O workflow `.github/workflows/deploy.yaml` chama o pipeline reutilizável de Cloudflare Pages da infraestrutura e publica o build `dist` no projeto `patrimonium-web` após push para `master` ou execução manual. Configure os seguintes valores no repositório GitHub:

- Secrets `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`.
- Variable `VITE_API_URL` com `https://patrimonium-api.vercel.app` (origem, sem `/api` ou barra final).
- Variable `VITE_SOCKET_URL` com a mesma origem; Vercel Functions não mantém WebSocket persistente.

O arquivo `public/_redirects` mantém o fallback do React Router para rotas diretas do aplicativo.

## Funcionalidades integradas

- Lançamentos por mês, com previsões futuras, parcelas, confirmações e compartilhamento do cronograma.
- Cartões, faturas, compras parceladas, assinaturas e recorrências por dia útil.
- Metas e aportes, patrimônio (ativos, investimentos e dívidas), calendário e fluxo de caixa.
- Cotações, saúde financeira, relatórios CSV e gestão de convite do núcleo familiar.
- Sincronização em tempo real: alterações autenticadas na API notificam clientes web e mobile conectados ao mesmo núcleo familiar.

Datas civis são exibidas no formato `DD/MM/AAAA` e calculadas no fuso `America/Sao_Paulo`.

O access token permanece em memória; o refresh token é persistido no `localStorage` para restaurar a sessão após recarregar a página. A sessão expira após sete dias sem renovação e o token é rotacionado quando renovado. Como qualquer dado em `localStorage`, o refresh token pode ser acessado por JavaScript executado na origem; mantenha a aplicação atualizada e use HTTPS fora do ambiente local. O logout remove o token persistido. No mobile, os tokens continuam protegidos pelo SecureStore. O bloqueio biométrico está disponível apenas no app mobile; a web ainda não implementa autenticação biométrica/WebAuthn.

Previsão, calendário e análises usam os lançamentos mensais fornecidos pela API, incluindo parcelas, assinaturas e recorrências. A tela de saúde financeira mostra métricas reais e só exibe pontuação quando a API retorna uma avaliação calculada.

## Verificação

```powershell
npm run build
npm run lint
```
