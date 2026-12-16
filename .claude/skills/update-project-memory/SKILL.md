---
name: update-project-memory
description: >
  ALWAYS invoke after completing any task that adds, removes, renames,
  or relocates files, components, routes, API endpoints, DB tables/RPCs,
  dependencies, env vars, design tokens, CI steps, or Telegram
  commands/handlers. Also invoke when project conventions, folder layout,
  naming, validation workflow, or any pattern that will matter in
  future sessions changes. Do not skip this after structural changes.
---

## Files to maintain
- `.claude/skills/PROJECT-STATE.md` — snapshot factual do projeto (rotas, componentes, dependências, env, DB)
- `.claude/skills/CONVENTIONS.md` — regras e padrões que norteiam código novo

Tratar os dois como vivos. Cada mudança significativa deve ser refletida em pelo menos um deles.

## On every update

1. **Ler** PROJECT-STATE.md e CONVENTIONS.md antes de começar
2. **Diferenciar** o estado real contra o documentado (foco no que mudou nesta sessão)
3. **Atualizar APENAS** as seções afetadas:
   - **PROJECT-STATE.md**:
     - Componentes: nome, path, papel (uma linha)
     - Rotas (pages e API): path, handler/componente, o que faz
     - DB: tabelas, RPCs, políticas RLS que mudaram
     - Dependências: pacote, por quê está lá (adicionadas/removidas)
     - Env vars (adicionadas/removidas)
     - Scripts/CI (quando mudaram)
   - **CONVENTIONS.md**:
     - Qualquer padrão novo/alterado (naming, estrutura, data fetching, errors, tests, estilo...)
     - Preferências do usuário que valem para o projeto todo (ex.: "não rodar build de rotina")
     - Armadilhas específicas descobertas (ex.: comandos Telegram não aceitam hífen)
4. **Timestamp** do topo do arquivo que mudou (`_Last updated: YYYY-MM-DD_`)
5. **Não reescrever** seções que não mudaram
6. **Manter entradas curtas** — uma linha quando possível. Esses arquivos são índices, não documentação longa

## O que NÃO colocar aqui
- Detalhes de implementação de uma task específica (pertence ao PR, não ao estado)
- Decisões que podem mudar em breve (use memory ou plan)
- Código ou exemplos longos — linkar o arquivo basta

## Gatilho mental
Se outra sessão começar amanhã sem nenhum contexto desta e ler esses dois arquivos, ela deve conseguir:
- Saber onde ficam as coisas (PROJECT-STATE.md)
- Saber como escrever código novo no estilo do projeto (CONVENTIONS.md)

Se a mudança desta sessão quebra essa garantia, atualize.
