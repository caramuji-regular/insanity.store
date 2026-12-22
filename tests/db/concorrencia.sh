#!/usr/bin/env bash
# Dois pedidos ao mesmo tempo para a ÚLTIMA unidade: só um pode levar.
# Chamado pelo run.sh com o comando psql do banco temporário em "$@".
set -euo pipefail
PSQL=("$@")
payload() {
  printf '{"idempotency_key":"%s","customer":{"name":"Corrida %s","email":"corrida%s@exemplo.com","phone":"51999990000"},"shipping_option_id":"retirada-canela","payment_method":"pix","items":[{"product":"pocky-morango","quantity":1}]}' "$1" "$1" "$1"
}
"${PSQL[@]}" -c "update public.products set stock = 1 where slug = 'pocky-morango'"
# A cria o pedido e segura a transação aberta por 2 s; B tenta no meio disso.
"${PSQL[@]}" -tA -c "begin; select public.create_order(null, '$(payload corrida-a)') ->> 'code'; select pg_sleep(2); commit;" >/tmp/corrida-a.$$ 2>&1 &
A=$!
sleep 0.5
B=$("${PSQL[@]}" -tA -c "select public.create_order(null, '$(payload corrida-b)') ->> 'code'" 2>&1 || true)
wait $A
STOCK=$("${PSQL[@]}" -tA -c "select stock from public.products where slug = 'pocky-morango'")
ORDERS=$("${PSQL[@]}" -tA -c "select count(*) from public.orders where idempotency_key like 'corrida-%'")
rm -f /tmp/corrida-a.$$
if [[ "$B" == *out_of_stock* && "$STOCK" == "0" && "$ORDERS" == "1" ]]; then
  echo "     ok - última unidade disputada por dois pedidos simultâneos: só um leva, estoque não fica negativo"
else
  echo "     FALHOU - corrida pela última unidade: B=[$B] estoque=$STOCK pedidos=$ORDERS"
  exit 1
fi
"${PSQL[@]}" -c "delete from public.orders where idempotency_key like 'corrida-%'; update public.products set stock = 40 where slug = 'pocky-morango'" >/dev/null
