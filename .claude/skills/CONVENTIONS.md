# CONVENTIONS
_Last updated: 2026-12-16 (cartões + parcelamentos)_

## Folder Structure
- Páginas e layouts (Next.js App Router): `src/app/` com route groups
  - `src/app/(app)/` — páginas autenticadas, sob o `AppLayout` (redireciona para `/login` se não logado)
  - `src/app/login/` — pública
  - `src/app/api/` — API interna (sessão via cookie), consumida pelo próprio front
  - `src/app/v1/` — API externa documentada via OpenAPI (Bearer token)
- Componentes de UI: `src/components/` (plano, sem subpastas por feature)
- Lib compartilhada: `src/lib/`
  - `src/lib/api/` — handlers, schemas Zod, mappers, errors, route wrappers
  - `src/lib/api/handlers/<recurso>.ts` — lógica de negócio reaproveitada entre `/api` e `/v1`
  - `src/lib/client/api.ts` — helper de fetch do cliente para `/api`
  - `src/lib/supabase/clients.ts` — factories de SupabaseClient por contexto
  - `src/lib/telegram/` — bot do Telegram (handlers, send, parse, session)
  - `src/lib/format.ts` / `src/lib/types.ts` / `src/lib/openapi.ts` — utilitários globais
- Proxy (middleware Next 16): `src/proxy.ts` — export `proxy` (Next 16 renomeou de `middleware` para `proxy`)
- Migrations SQL: `supabase/migrations/NNNN_descricao.sql` (numeradas sequencialmente)

## Naming
- Arquivos de componente e lib: **kebab-case** (`overview-dashboard.tsx`, `month-range-picker.tsx`, `gastos_por_classe.ts`*)
  - *exceção: comandos do Telegram usam `_` para bater com o nome do comando (sem hífen, requisito do Telegram)
- Rotas Next.js: convenção da framework — `route.ts`, `page.tsx`, `layout.tsx`, `[id]/`, `(group)/`
- Componentes React: **PascalCase** (`OverviewDashboard`, `MonthRangePicker`)
- Hooks: `use<Nome>` camelCase
- Tipos/interfaces: **PascalCase** com sufixo quando faz sentido (`SummaryDto`, `ItemClassDto`, `TransactionRow`)
- Zod schemas: camelCase com sufixo `Schema` (`transactionCreateSchema`, `monthSchema`)
- Enums de tipo (classe, role): **SCREAMING_SNAKE** (`RECEITA`, `DESPESA_ESSENCIAL`, `TRANSFERENCIA_INTERNA`)
- Constantes de módulo: `SCREAMING_SNAKE` (`CLASS_TYPES`, `TRANSACTION_SELECT`, `APP_TIMEZONE`)

## Language & Localization
- **UI, mensagens, comentários e PRs em pt-BR**.
- Zod com locale pt: `z.config(z.locales.pt())` no topo de `schemas.ts`.
- Datas: ISO `YYYY-MM-DD`; meses: `YYYY-MM`. Fuso canônico `America/Sao_Paulo` em `src/lib/format.ts`.
- Dinheiro: `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })` via `formatBRL()`. Nunca multiplicar por 100 para armazenar centavos — usamos `numeric` no DB e arredondamento com `Math.round(v*100)/100` quando necessário.

## Component Pattern
- **Server Component por padrão**. Adicionar `'use client'` só quando usa hooks/estado/eventos/APIs do browser.
- Páginas em `src/app/(app)/.../page.tsx` podem ser leves e delegar para um componente cliente em `src/components/`.
- Sem lib de forms — formulários controlados com `useState`.
- Componentes utilitários reaproveitados ficam em `src/components/ui.tsx` como exports nomeados (`PageHeader`, `Field`, `Modal`, `Spinner`, `LoadingOverlay`, `ErrorBox`, `btnPrimary`, `btnSecondary`, `inputCls`).
- Modais via `<Modal title onClose>` de `ui.tsx` (Escape fecha, click fora fecha).
- Loading states:
  - Primeira carga de dados: skeleton (`animate-pulse rounded-xl bg-muted`)
  - Refresh sobre dados existentes: `<LoadingOverlay label="..." />` em container `relative`, conteúdo com `opacity-60 pointer-events-none`
- `PageHeader` aceita prop `icon` (lucide-react). Toda página deve passar um ícone correspondente ao módulo (ex.: `<LayoutDashboard className="h-6 w-6" />`).

## Data Fetching
- **Sem TanStack Query, sem Axios, sem SWR**. Chamada cliente → API via `api()` de `src/lib/client/api.ts` (fetch cru).
- Padrão: `api<{ data: T }>('/rota')` — todas as respostas da API são envelope `{ data, meta? }` ou `{ error }`.
- 401 global: o helper redireciona para `/login` automaticamente.
- Server Components usam `createSessionClient()` e chamam o Supabase direto, não a própria API.

## API Layer
- Toda rota Next.js é um export curto que delega para um handler em `src/lib/api/handlers/*`:
  ```ts
  export const GET = withSession(h.list);
  export const POST = withSession(h.create);
  ```
- Wrappers em `src/lib/api/route.ts`:
  - `withSession(handler)` — cookie session, usado em `/api/*`
  - `withBearer(handler)` — Bearer token, usado em `/v1/*`
  - `publicRoute(handler)` — só captura erros (ex.: login)
- Validação de corpo: `readJson(req, schema)` com Zod — nunca confiar em `await req.json()` cru.
- Validação de query: `schema.parse(searchParamsObject(req))`.
- Resposta: `Response.json({ data })`, status explícito quando ≠ 200/204.
- Períodos: usar `resolveRange(q, defaultToCurrent)` de `handlers/common.ts` (aceita `month=YYYY-MM` OU `from`+`to`).

## Errors
- Lançar `ApiError` tipado via helpers: `notFound()`, `badRequest()`, `conflict()`, `forbidden()`, `unauthorized()` (em `src/lib/api/errors.ts`).
- Erros do Postgres: passar por `fromDb(error)` — mapeia `23505` → conflict, `42501` → forbidden, etc.
- `errorResponse(e)` converte `ApiError` e `ZodError` em JSON de erro. Qualquer outro erro vira 500 genérico com log.
- Formato do body de erro: `{ error: { code, message, details? } }`.

## Mappers (DB ⇄ DTO)
- DB usa **snake_case**; DTOs expostos ao cliente/API usam **camelCase**.
- Interfaces `<Entidade>Row` em `src/lib/api/mappers.ts` tipam o retorno do Supabase.
- Funções `to<Entidade>Dto(row)` fazem a conversão. Sempre usar — nunca retornar a row crua.
- Constantes de projeção (`USER_COLUMNS`, `CLASS_COLUMNS`, `TRANSACTION_SELECT`) centralizam o `.select()` do Supabase.

## Auth & Access Control
- **Supabase Auth** é a fonte da verdade. Tabela `public.users` espelha `auth.users` via trigger.
- Roles: `'admin' | 'user'`. Admin vê rotas extras em `/admin/*`; verificado em `AppLayout` via `profile.role`.
- **RLS ativo em todas as tabelas de domínio**. Nunca contornar com `createServiceClient()` fora de operações admin (ex.: criação de usuário).
- Clientes Supabase (factories em `src/lib/supabase/clients.ts`):
  - `createSessionClient()` — SSR com cookies (páginas e `/api`)
  - `createBearerClient(token)` — `/v1` e handlers do Telegram
  - `createAnonClient()` — login, refresh de sessão
  - `createServiceClient()` — admin only, ignora RLS (usar com extremo cuidado)
- Proxy em `src/proxy.ts` renova a sessão em toda navegação e `/api`; `/v1` fica fora (matcher exclui).

## Types
- DTOs e enums compartilhados em `src/lib/types.ts` — camelCase, prontos para serializar como JSON.
- `CLASS_TYPES` e `ClassType` são a fonte da verdade para tipos de classe.
- `SummaryDto` carrega `byClass: SummaryClassDto[]` com totais por categoria — usado pelo dashboard e pelo bot.

## Formatação e Utilidades (src/lib/format.ts)
- `formatBRL(value)` — moeda
- `formatMonth(month)` / `formatMonthShort(month)` — pt-BR longo / curto
- `formatDate(iso)` — dd/mm/yyyy
- `currentMonth()` / `todayISO()` — "agora" no fuso do app
- `monthRange(month)` / `shiftMonth(month, delta)` / `monthsInRange(from, to)` / `monthSpan(from, to)`
- `CLASS_TYPE_LABELS` — mapeamento de enum → label pt-BR

## Styling
- **TailwindCSS v4** (PostCSS plugin, sem CLI). Classes utilitárias inline, zero CSS modules.
- **Tokens semânticos** definidos em `src/app/globals.css` — nunca usar paletas Tailwind cruas (`bg-white`, `text-slate-900`, `border-emerald-200`, etc). Em vez disso, sempre usar:
  - Superfícies: `bg-background` (página), `bg-surface` (cards), `bg-surface-elevated` (modais/sidebar/popovers), `bg-muted` (áreas secundárias)
  - Texto: `text-foreground` (principal), `text-muted-foreground` (secundário), `text-subtle-foreground` (hint/placeholder)
  - Bordas: `border-border`, `border-border-strong`, `border-input` (inputs); separadores: `divide-border`
  - Acento: `text-primary`, `bg-primary`, `bg-primary-hover`, `text-primary-foreground`, `bg-primary-soft`, `text-primary-soft-foreground`
  - Estados: `text-success`/`bg-success-soft`, `text-danger`/`bg-danger-soft`/`border-danger-border`, `text-warning-soft-foreground`/`bg-warning-soft`, `text-info`/`bg-info-soft`
  - Overlay de modal: `bg-overlay`, foco: `focus:ring-ring`
- **Dark mode** via `next-themes` com `attribute="class"` (toggle adiciona `.dark` em `<html>`). As variáveis em `:root` e `.dark` já cobrem claro/escuro — ao usar tokens, não precisa de `dark:` nas classes.
- **Tema inicial** = `system` (segue preferência do OS). O toggle fica na sidebar e cicla `system → claro → escuro → system`.
- **Ícones**: `lucide-react` (ex.: `import { LayoutDashboard } from 'lucide-react'`). Tamanho padrão `h-5 w-5` (sidebar/botões), `h-6 w-6` (`PageHeader`).
- Botões base em `src/components/ui.tsx`: `btnPrimary`, `btnSecondary`, `btnLink`, `btnLinkDanger`.
- Cantos arredondados padrão: `rounded-xl` (cards), `rounded-2xl` (cards de gráfico modernos), `rounded-lg` (inputs/botões).
- **Recharts**: cores de série continuam como hex (são "cores de dado", não UI). Para eixos/grid/tooltip, ler `resolvedTheme` do `useTheme()` e escolher valores por tema (ver `overview-dashboard.tsx` — vars `axisColor`, `gridColor`, `cursorFill`). Tooltip custom usa `style={{ background: 'var(--surface-elevated)', border: '1px solid var(--border)', ... }}`.
- Para gráfico empilhado com topo arredondado só no segmento mais alto: usar `makeStackedBarShape(name, stackOrder)` do dashboard como referência (shape custom detecta o topo via payload).

## Layout & Navegação
- Navegação principal via `<Sidebar>` em `src/components/sidebar.tsx` (flutuante, cantos arredondados). Substitui a antiga topbar.
- Desktop: largura `15rem` expandida ↔ `5rem` colapsada. Estado persistido em `localStorage` (`fb.sidebar.collapsed`) e sincronizado em `--sidebar-width` em `document.documentElement`. O `main` do `(app)/layout.tsx` usa `lg:pl-[calc(var(--sidebar-width,15rem)+2rem)]`.
- Mobile: top bar com botão de menu + drawer com overlay. Links fecham o drawer no `onClick`.
- Adicionar módulo novo = adicionar entrada em `items` no `Sidebar` (com ícone lucide).

## Client-side state patterns
- **Nada de `setState` dentro de `useEffect`** (lint `react-hooks/set-state-in-effect` em React 19 reclama). Em vez disso:
  - Sincronizar com storage externo (localStorage, matchMedia, etc): usar `useSyncExternalStore` com um "store" módulo-scopo (ver `collapsedStore` em `sidebar.tsx`).
  - Fechar estado em resposta a navegação (ex.: fechar drawer ao mudar de rota): usar `onClick` no `<Link>`, não `useEffect([pathname])`.
  - "Já montou?" para evitar hydration mismatch: usar `useSyncExternalStore` com `getServerSnapshot` que retorna o estado inicial do servidor (ver `mountedStore` em `sidebar.tsx`).
- `useEffect` continua válido para efeitos colaterais que não chamam `setState` (ex.: atualizar CSS var em `document.documentElement`).

## Testing (Vitest)
- Arquivos `<nome>.test.ts` colocados **ao lado** do código testado (não em `__tests__/`).
- Unitário puro é o foco (zero mocks de IO). Hoje temos testes de `parse.ts` e `schemas.ts`.
- Rodar com `npm test` (Vitest run) ou `npm run test:watch`.
- Novos módulos de parsing/validação **devem** ganhar testes.

## Validation Workflow
Depois de alterar código:
1. `npm run typecheck` — sempre
2. `npm run lint` — sempre (ESLint 9 + eslint-config-next)
3. `npm test` — quando mexeu em lib testada
4. `npm run build` — **só** para mudanças em rotas, middleware/proxy, server components ou quando há suspeita real de problema só visível em prod (evitar builds longos de rotina)

## Telegram Bot
- Comandos Telegram **não aceitam hífen**, só `[a-zA-Z0-9_]+`. Nomear o arquivo e o comando com `_` (ex.: `/gastos_por_classe`, `gastos_por_classe.ts`).
- Webhook em `src/app/api/telegram/route.ts` — valida `x-telegram-bot-api-secret-token`.
- Handlers em `src/lib/telegram/handlers/<comando>.ts`.
- Dispatch de `callback_query` por prefixo (ex.: `reg:`, `exp:`, `par-c:`, `par-k:`, `card:new`, `par:new`) no webhook.
- Sessão por chat em `src/lib/telegram/session.ts` — rotaciona refresh token a cada uso.
- Envio de mensagens: `sendMessage` / `sendMessageWithKeyboard` / `sendMessageWithForceReply` em `src/lib/telegram/send.ts` (`parse_mode: 'Markdown'`).
- Para histogramas/alinhamento, envelopar em bloco de código ```` ``` ```` (força monospace).
- **Callback data tem limite de 64 bytes.** Para fluxos multi-step que precisam carregar >1 UUID, colocar IDs no texto da mensagem anterior (`reply_to_message.text` / `message.text`) e extrair via regex (ex.: `class:<uuid>` em `parcelamentos.ts`).
- **Força-respostas são roteadas por marcador no texto da mensagem original** (`reply_to_message.text`). Ordem no dispatcher importa: casar o marcador mais específico primeiro (ex.: `par:<uuid>:<uuid>` antes de `card:new` antes de `ref:<uuid>`).
- **Comandos registrados no BotFather** (`/setcommands`): `start`, `registrar`, `gastos_por_classe`, `dashboard`, `meus_cartoes`, `parcelamentos`. Lista canônica também aparece no texto do `/start` conectado em `handlers/start.ts`.

## Soft-delete / Inativação
- Tabelas com ciclo de vida longo usam **colunas de data nullable** em vez de delete físico:
  - `cards.inactivated_at` — inativação; única por nome só vale entre ativos (índice parcial `where inactivated_at is null`)
  - `installments.cancelled_at` — cancelamento; apagar parcelas futuras na mesma operação
- Rota de "DELETE" vira um `UPDATE` no handler; não há DELETE físico pra essas tabelas.
- Filtro padrão do list: `.is('<col>', null)`; expor via query param (ex.: `?includeCancelled=true`) quando a UI precisar.

## Deploy & CI
- GitHub Actions: `cd-dev.yml` (push em `dev`) e `cd-prod.yml` (push em `master`).
- Fluxo: `supabase link` → `supabase db push --remote --yes --password ...` → build Docker (ghcr.io) → `vercel deploy` → re-registrar webhook do Telegram.
- Flags obrigatórias em CI pro `supabase db push`:
  - `--remote` — sem isso, versões recentes da CLI aplicam no DB local (de `supabase start`) e rejeitam `--password`
  - `--yes` — CI não tem TTY; sem a flag a CLI pede confirmação e falha
- Pinar versão da CLI Supabase quando possível (`version: latest` já quebrou duas vezes: `--remote` e `--yes`).
