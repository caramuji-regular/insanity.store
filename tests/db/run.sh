#!/usr/bin/env bash
# Sobe um Postgres temporário, aplica a simulação do Supabase, as migrations,
# o seed e roda os testes. Uso: npm run test:db
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$PGBIN/initdb" ] || { echo "Postgres não encontrado (defina PGBIN)"; exit 1; }

WORK="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
AS=()
if [ "$(id -u)" = "0" ]; then
  chown postgres "$WORK"
  AS=(runuser -u postgres --)
fi

cleanup() { "${AS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

"${AS[@]}" "$PGBIN/initdb" -D "$WORK/data" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
"${AS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null

PSQL=(psql -X -q -h "$WORK" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1)

echo "→ simulação do Supabase"
"${PSQL[@]}" -f "$ROOT/tests/db/supabase-stub.sql"
echo "→ migrations"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "   $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
echo "→ seed"
"${PSQL[@]}" -f "$ROOT/supabase/seed.sql"
"${PSQL[@]}" -f "$ROOT/supabase/scripts/demo-dimensions.sql"
"${PSQL[@]}" -tA -c "select 'produtos demo com medidas de teste: ' || count(*) from public.products where is_demo and weight_grams is not null"
"${PSQL[@]}" -f "$ROOT/tests/db/helpers.sql"
echo "→ testes"
for f in "$ROOT"/tests/db/*.test.sql; do
  echo "   $(basename "$f")"
  if ! "${PSQL[@]}" -o /dev/null -f "$f" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|ERROR): +/     /'; then
    echo "✗ falhou em $(basename "$f")"
    exit 1
  fi
done
echo "→ concorrência"
"$ROOT/tests/db/concorrencia.sh" "${PSQL[@]}"
echo "→ remoção dos dados de demonstração"
"${PSQL[@]}" -f "$ROOT/supabase/scripts/remove-demo.sql"
"${PSQL[@]}" -tA -c "select 'produtos demo restantes: ' || count(*) from public.products where is_demo"
echo "✓ banco ok"
