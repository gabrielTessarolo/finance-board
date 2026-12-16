# PROJECT-STATE
_Last updated: 2026-12-16 (cartões + parcelamentos)_

## Overview
**FinanceBoard** — app pessoal de controle financeiro. Usuário registra receitas/despesas classificadas e acompanha via dashboard mensal. Multi-tenant por conta Supabase, com RLS por usuário. Bot do Telegram permite registrar transações e consultar gastos sem abrir a UI.

## Stack
- **Next.js 16.3.6** (App Router, Turbopack, SSR + RSC) — não é o Next que você conhece, APIs mudaram; consultar `node_modules/next/dist/docs/` antes de criar coisa nova
- React 19.2 + TypeScript 5
- **TailwindCSS v4** via `@tailwindcss/postcss` (sem CLI)
- Supabase: `@supabase/ssr` (cookies) + `@supabase/supabase-js` (clients) + migrations SQL em `supabase/migrations/`
- **Zod 4** — validação de schema de API, com mensagens em pt-BR
- **Recharts 3** — gráficos (bar, line) no dashboard
- **Vitest 5** — testes unitários co-localizados (`*.test.ts`)
- **next-themes** — toggle de tema (light/dark/system) com SSR-safe e anti-flash
- **lucide-react** — ícones (usados na sidebar e nos `PageHeader`)
- **Sem** TanStack Query, sem Axios, sem Zustand/Redux, sem shadcn/ui, sem React Router (é Next)

## Entry Points
| Path | Papel |
|------|-------|
| `src/app/layout.tsx` | Root layout; fonte Geist; metadata pt-BR; envolve em `<ThemeProvider>` |
| `src/app/icon.svg` | Favicon (convenção Next 16 App Router — auto-serve + `<link rel="icon">`). Mesma arte do `<BrandLogo>` |
| `src/app/(app)/layout.tsx` | Layout autenticado; busca perfil, renderiza `Sidebar` flutuante; `main` com `pl-[calc(var(--sidebar-width)+2rem)]` |
| `src/proxy.ts` | Proxy (middleware Next 16) — renova sessão, redirect `/login` |
| `src/app/login/page.tsx` | Login |
| `src/app/(app)/page.tsx` | Dashboard (home) |

## Routes

### Páginas autenticadas (`src/app/(app)/*`)
| Path | Component | Papel |
|------|-----------|-------|
| `/` | `OverviewDashboard` | Dashboard com KPIs + gráfico de barras + linha + tabela mensal |
| `/transactions` | `Transactions` | Listagem/CRUD de transações do mês + importação CSV. Linhas de parcela mostram badge "parcela N/M · Cartão" |
| `/installments` | `InstallmentsManager` | CRUD de parcelamentos (cancelamento é soft via `cancelled_at`) |
| `/cards` | `CardsManager` | CRUD de cartões (inativação soft via `inactivated_at`; bloqueada se houver parcela futura ativa) |
| `/classes` | `ClassesManager` | CRUD das classes de item |
| `/settings` | — | Configurações; inclui `<TelegramSettings>` |
| `/admin/users` | `UsersManager` | (admin) CRUD de usuários |

### API interna (`/api/*`) — session cookie, env `/api/*`
| Método | Path | O que faz |
|--------|------|-----------|
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/logout` | Logout |
| GET | `/api/auth/me` | Perfil atual |
| GET/POST | `/api/classes` | Listar/criar classes |
| GET/PATCH/DELETE | `/api/classes/[id]` | Detalhe/editar/remover classe |
| GET/POST | `/api/transactions` | Listar/criar transações. O `GET` une `transaction_items` + `installment_items` e devolve `TransactionDto` com `source` + `installment` ref |
| GET/PATCH/DELETE | `/api/transactions/[id]` | Detalhe/editar/remover (opera só em `transaction_items`) |
| GET | `/api/transactions/summary` | Totais + `byClass` por período |
| GET/POST | `/api/cards` | Listar/criar cartões |
| GET/PATCH | `/api/cards/[id]` | Detalhe/editar (inativa via `{ inactivated: boolean }`). Sem DELETE — soft-only |
| GET/POST | `/api/installments` | Listar/criar parcelamentos. `POST` gera N `installment_items` |
| GET/PATCH/DELETE | `/api/installments/[id]` | Detalhe/editar (regenera parcelas futuras)/cancelar (soft + apaga futuras) |
| GET/PATCH/DELETE | `/api/installments/items/[id]` | CRUD da parcela individual (edição se comporta como transação avulsa) |
| GET/POST | `/api/users` | (admin) listar/criar usuários |
| GET/PATCH/DELETE | `/api/users/[id]` | (admin) detalhe/editar/remover |
| POST | `/api/telegram` | Webhook do bot (secret header) |
| POST | `/api/telegram/connect` | Inicia pareamento conta ↔ chat |

### API pública (`/v1/*`) — Bearer token, documentada via OpenAPI
| Método | Path | Observação |
|--------|------|------------|
| POST | `/v1/auth/token` | Login via API |
| POST | `/v1/auth/refresh` | Refresh token |
| GET | `/v1/me` | Perfil |
| GET/POST | `/v1/classes` | mesma semântica de `/api/classes` |
| GET/PATCH/DELETE | `/v1/classes/[id]` | — |
| GET/POST | `/v1/transactions` | — |
| GET/PATCH/DELETE | `/v1/transactions/[id]` | — |
| GET | `/v1/transactions/summary` | — |
| GET | `/v1/docs` | Swagger UI |
| GET | `/v1/openapi.json` | Schema OpenAPI |

## Components (src/components/)
| Arquivo | Papel |
|---------|-------|
| `overview-dashboard.tsx` | Dashboard: MonthRangePicker + KPIs + Barras (filtro por classe + top-5 no hover) + Linha + Tabela |
| `transactions.tsx` | Listagem/CRUD de transações do mês. Roteia edit/delete para `/installments/items/:id` quando `source === 'installment'` |
| `transaction-form.tsx` | Form de criar/editar transação ou parcela (detecta `source`) |
| `classes-manager.tsx` | CRUD de classes |
| `cards-manager.tsx` | CRUD de cartões (ativos/inativos em seções separadas; inativar via PATCH) |
| `installments-manager.tsx` | Lista parcelamentos + toggle "mostrar cancelados"; abre `InstallmentForm` |
| `installment-form.tsx` | Form de criar/editar parcelamento. Em edição, exibe aviso de que mudanças só afetam parcelas futuras |
| `users-manager.tsx` | CRUD de usuários (admin) |
| `csv-import-modal.tsx` | Importação de CSV |
| `telegram-settings.tsx` | Pareamento com bot Telegram |
| `sidebar.tsx` | Sidebar flutuante expansível (desktop) + drawer (mobile); inclui `ThemeToggle` interno. Persiste `collapsed` em `localStorage` via `useSyncExternalStore`. Sincroniza `--sidebar-width` em `document.documentElement` |
| `theme-provider.tsx` | Wrapper `next-themes` com `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange` |
| `brand-logo.tsx` | Marca da aplicação — SVG inline: fundo esmeralda `#059669` arredondado + ícone wallet branco. Mesmo visual do favicon (`src/app/icon.svg`) |
| `month-range-picker.tsx` | **Reutilizável** — seletor de período (dois `input[type=month]`, validação) |
| `combobox.tsx` | **Reutilizável** — dropdown com typeahead e teclado |
| `ui.tsx` | Primitivos: `PageHeader` (prop `icon`), `Field`, `Modal`, `ErrorBox`, `Spinner`, `LoadingOverlay`, classes `btnPrimary`, `btnSecondary`, `btnLink`, `btnLinkDanger`, `inputCls`. Todos usam tokens semânticos (`bg-surface`, `text-foreground`, `border-border`, `text-primary`…) |

## Lib

### `src/lib/api/` — camada de API
| Arquivo | Papel |
|---------|-------|
| `route.ts` | `withSession`, `withBearer`, `publicRoute`, `readJson` |
| `errors.ts` | `ApiError` + helpers (`notFound`, `badRequest`, ...) + `fromDb` + `errorResponse` |
| `schemas.ts` | Zod schemas (pt-BR) para auth, classes, transactions, users |
| `mappers.ts` | Row↔DTO + constantes de `.select()` |
| `handlers/common.ts` | `fetchProfile`, `resolveRange`, `searchParamsObject` |
| `handlers/auth.ts` | login, logout, me |
| `handlers/classes.ts` | CRUD de classes (bloqueia defaults do sistema) |
| `handlers/transactions.ts` | CRUD + `summary` (via RPC `transaction_summary`). `list` une `transaction_items` + `installment_items` em memória |
| `handlers/cards.ts` | CRUD de cartões. Inativação bloqueada se houver `installment_items` futuras de parcelamentos não cancelados |
| `handlers/installments.ts` | CRUD de parcelamentos + CRUD de parcela individual. `computeInstallmentDates` gera N datas mensais (clamp para último dia quando o mês não tem o dia). `update` apaga parcelas futuras e recria a partir do spec atual (edit do pai vence para futuras) |
| `handlers/users.ts` | CRUD de usuários (admin) |

### `src/lib/supabase/clients.ts`
- `createSessionClient()` — SSR com cookies, RLS aplicado
- `createBearerClient(token)` — autenticação por token, RLS aplicado
- `createAnonClient()` — sem sessão, para login/refresh
- `createServiceClient()` — service role, ignora RLS (admin only)

### `src/lib/client/api.ts`
- `api<T>(path, init?)` — fetch envolto, trata 401 global (redireciona para `/login`), `ApiRequestError` tipado

### `src/lib/telegram/`
| Arquivo | Papel |
|---------|-------|
| `send.ts` | `sendMessage`, `sendMessageWithKeyboard`, `sendMessageWithForceReply`, `answerCallbackQuery` |
| `session.ts` | Resolve sessão a partir de `telegram_chat_id`; rotaciona refresh token |
| `parse.ts` | `parseValue`, `parseInput`, `evaluateExpression` (aritmética: + − × ÷, `x`/`X`, precedência padrão) |
| `handlers/start.ts` | `/start <token>` — vincula chat ao usuário |
| `handlers/dashboard.ts` | `/dashboard` — resumo do mês atual |
| `handlers/registrar.ts` | `/registrar` — teclado de categorias + force_reply para valor |
| `handlers/gastos_por_classe.ts` | `/gastos_por_classe` — histograma 6 meses de uma classe (bloco monospace) |
| `handlers/meus_cartoes.ts` | `/meus_cartoes` — lista cartões + botão de adicionar (callback `card:new`) |
| `handlers/parcelamentos.ts` | `/parcelamentos` — lista parcelamentos ativos + fluxo de novo (prefixos `par-c:`, `par-k:`, `par:new`) |

### Globais
- `src/lib/types.ts` — DTOs e enums (`CLASS_TYPES`, `SummaryDto`, `TransactionDto` [com `source` + `installment`], `CardDto`, `InstallmentDto`, `InstallmentRefDto`, `UserDto`, ...)
- `src/lib/format.ts` — BRL, meses, datas, utilitários de período
- `src/lib/openapi.ts` — spec OpenAPI para `/v1` (**não** cobre cards/installments ainda)

## Banco de dados (Supabase / Postgres)

### Tabelas (`public.*`)
| Tabela | Papel |
|--------|-------|
| `users` | Espelho de `auth.users` com `role` ('admin'\|'user') |
| `items_classes` | Categorias de item. `is_default=true` + `user_id=null` = classe padrão do sistema (todos veem, ninguém edita) |
| `transaction_items` | Transações do usuário (valor, data, classe, custom_data JSON) |
| `cards` | Cartões do usuário (nome, `closing_day`, `inactivated_at` para soft-inativação). Nome único por usuário entre ativos |
| `installments` | Parcelamento mensal: `card_id`, `classification_id` (obriga despesa, bloqueia receita/transferência), `installments_count`, `installment_value`, `first_installment_date`, `cancelled_at` |
| `installment_items` | Parcelas materializadas no momento da criação (unique `installment_id+sequence`) |
| `telegram_enrollment_tokens` | Tokens efêmeros (10min) para pareamento |
| `telegram_sessions` | Sessão ativa do bot por chat |

### RPCs usadas
- `transaction_summary(p_from, p_to)` — totais por classe no período. **Une** `transaction_items` + `installment_items` via `UNION ALL` (atualizado na migration 0004)

### RLS
- Ativo em todas as tabelas de domínio
- `users` / `items_classes` (próprias) / `transaction_items` / `cards` / `installments` / `installment_items`: cada usuário vê apenas os seus; classes com `is_default` são públicas para leitura
- `installments`: `INSERT` valida que o cartão pertence ao usuário e está ativo + que a classe é despesa (não receita, não transferência)
- `telegram_sessions`: usuário autenticado vê as suas; bot usa service role

## Key Dependencies (não óbvias)
| Pacote | Por quê está aqui |
|--------|-------------------|
| `@supabase/ssr` | Cliente SSR com gestão de cookies |
| `@supabase/supabase-js` | Cliente JS padrão (bearer, service) |
| `recharts` | Gráficos do dashboard |
| `zod` | Validação de schemas da API, locale pt-BR |
| `next-themes` | Toggle de tema (light/dark/system) sem flash; usado no `ThemeProvider` do root layout |
| `lucide-react` | Ícones da sidebar e `PageHeader` |

## Variáveis de ambiente
| Nome | Onde |
|------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase (projetos dev/prod separados) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin only; nunca expor ao cliente |
| `TELEGRAM_BOT_TOKEN` | Bot — envio de mensagens |
| `TELEGRAM_WEBHOOK_SECRET` | Validação do header do webhook |
| `VERCEL_ENV` | Injetada pela Vercel; `handlers/start.ts` usa para escolher URL do app no welcome do `/start` (`production` → prod URL, demais → dev URL) |

## Scripts
| Script | O que faz |
|--------|-----------|
| `npm run dev` | Next dev (Turbopack) |
| `npm run build` | Next build (prod) |
| `npm start` | Next start |
| `npm run lint` | ESLint 9 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest run |
| `npm run test:watch` | Vitest watch |

## CI/CD (GitHub Actions)
- `.github/workflows/cd-dev.yml` — push em `dev`: migrate → build Docker (`ghcr.io/gabrieltessarolo/finance-board:dev`) → `vercel deploy` → re-registrar webhook Telegram
- `.github/workflows/cd-prod.yml` — push em `master`: idem, mas `--prod` no Vercel e tag `:latest`
- `.github/workflows/ci.yml` — CI de PR

## Deployment
- **Vercel** para o Next.js (runtime)
- **Supabase** (projetos dev/prod) para auth + DB
- **GHCR** armazena imagem Docker (usado por hosts alternativos; o deploy ativo é na Vercel)
- Webhook do Telegram é re-registrado pra URL do deployment após cada release

## Convenções-chave (resumo; detalhes em CONVENTIONS.md)
- Pt-BR em UI, erros, comentários e commits
- Server Components por padrão; `'use client'` só quando precisa
- Arquivos em kebab-case; componentes em PascalCase
- API: rota fina + `with*` wrapper + handler em `src/lib/api/handlers/`
- DB em snake_case, DTO em camelCase, conversão via mappers
- RLS é a defesa principal — nunca contornar sem motivo explícito
- Sem TanStack/Axios: fetch via `api()` helper
