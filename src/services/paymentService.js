// Formas de pagamento oferecidas no checkout. O pagamento em si acontece na página do
// Mercado Pago (Checkout Pro): dados de cartão nunca passam pelo site nem pelo nosso servidor.
// A forma escolhida aqui define o que aparece na página do Mercado Pago. Ver
// supabase/functions/order-payment e supabase/functions/mp-webhook.

export const PAYMENT_METHODS = [
  { id: 'pix', name: 'Pix', hint: 'Aprovação imediata após o pagamento' },
  { id: 'cartao', name: 'Cartão de crédito', hint: 'Parcelamento conforme regras do Mercado Pago' },
  { id: 'boleto', name: 'Boleto bancário', hint: 'Compensação em até 3 dias úteis' },
];
