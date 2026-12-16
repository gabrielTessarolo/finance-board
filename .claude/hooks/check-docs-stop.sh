#!/usr/bin/env bash
# Stop hook: lembra Claude de atualizar PROJECT-STATE.md / CONVENTIONS.md
# quando arquivos estruturais foram modificados mas os docs não.
# Silencioso quando não há lembrete a dar. Sempre sai com código 0.

set -u

root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0

changes=$(git status --porcelain=1 2>/dev/null)
[ -z "$changes" ] && exit 0

relevant=0
docs_touched=0

while IFS= read -r line; do
  [ -z "$line" ] && continue
  # Formato: "XY <path>" ou "XY <orig> -> <new>" (rename)
  path=${line:3}
  case "$path" in
    *" -> "*) path=${path##* -> } ;;
  esac
  case "$path" in
    src/*|supabase/migrations/*|package.json|.env|.env.*|.github/workflows/*)
      relevant=1
      ;;
    .claude/skills/PROJECT-STATE.md|.claude/skills/CONVENTIONS.md)
      docs_touched=1
      ;;
  esac
done <<< "$changes"

if [ "$relevant" = "1" ] && [ "$docs_touched" = "0" ]; then
  cat <<'JSON'
{"decision":"block","reason":"Arquivos estruturais foram modificados (src/, supabase/migrations/, package.json, .env, .github/workflows/) sem alteração em .claude/skills/PROJECT-STATE.md ou CONVENTIONS.md. Reveja se há mudanças que mereçam ser registradas — novos/renomeados componentes, rotas, API endpoints, DB tables/RPCs, dependências, env vars, scripts/CI, ou convenções/padrões — e atualize os dois .md usando a skill update-project-memory. Se já verificou e nada é estrutural, só responda confirmando."}
JSON
fi

exit 0
