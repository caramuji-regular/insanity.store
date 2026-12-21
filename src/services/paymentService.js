// Integração de pagamento — PREPARADA, NÃO IMPLEMENTADA.
//
// Nesta prévia nenhum pagamento é processado. O pedido é registrado com status
// "Aguardando pagamento". Para integrar o Mercado Pago (Checkout Pro):
// 1. No back-end (ex.: Supabase Edge Function), criar a preferência com o Access Token
//    (nunca expor o token no front-end): POST https://api.mercadopago.com/checkout/preferences
// 2. Redirecionar o cliente para o init_point retornado.
// 3. Receber o webhook de notificação e atualizar o status do pedido para "aprovado".

export const PAYMENT_METHODS = [
  { id: 'pix', name: 'Pix', hint: 'Aprovação imediata após o pagamento' },
  { id: 'cartao', name: 'Cartão de crédito', hint: 'Parcelamento conforme regras do Mercado Pago' },
  { id: 'boleto', name: 'Boleto bancário', hint: 'Compensação em até 3 dias úteis' },
];

export async function createPayment(order) {
  return {
    provider: 'mercadopago',
    status: 'not_configured',
    orderId: order.id,
    message: 'Integração com o Mercado Pago ainda não configurada. Nenhuma cobrança foi feita.',
  };
}
