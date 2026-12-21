# Insanity Store — prévia do e-commerce

Prévia comercial de loja virtual para a Insanity Store (@insanitystorebr): doces, snacks e bebidas importadas.
Produtos, preços, estoques e pedidos são **dados de demonstração**.

## Rodar

```bash
npm install
npm run dev            # desenvolvimento
npm run build          # gera dist/ (hospedagem estática: Vercel, Netlify, etc.)
npm run build:single   # gera dist-single/index.html (arquivo único para compartilhar a prévia)
```

Painel administrativo: `#/admin` — acesso de demonstração `admin` / `demo123`.

## Stack

React 18 · React Router (HashRouter) · Lucide React · CSS puro · localStorage · fontes self-hosted (@fontsource)

## Estrutura

```
src/
  admin/       Dashboard, produtos (CRUD + fotos), pedidos, categorias e países, estoque, configurações
  assets/      Fotos de produtos (recortes do Instagram da loja)
  components/  Header, CartDrawer, ProductCard, ProductImage, Flag, Carousel, Footer...
  context/     StoreContext (dados), CartContext (carrinho + verificação de idade), Favorites, Auth, Toast
  data/        seed.js (dados de demonstração), images.js
  hooks/       useLocalStorage, useReveal (animações de entrada)
  layouts/     StoreLayout, AdminLayout (rota protegida)
  pages/       Home, Catálogo, Produto, Países, Favoritos, Carrinho, Checkout (6 etapas), Login, Institucionais
  services/    storage.js, repository.js (ponto de troca para Supabase), paymentService.js (Mercado Pago)
  styles/      fonts.css, global.css, admin.css
```

## Próximos passos para produção

1. **Supabase**: trocar a implementação de `services/repository.js` (tabelas sugeridas: products, categories,
   countries, orders, order_items, settings) e enviar fotos para o Supabase Storage.
2. **Autenticação**: substituir o login de demonstração (`context/AuthContext.jsx`) por Supabase Auth com papéis e RLS.
3. **Pagamento**: implementar `services/paymentService.js` com Mercado Pago Checkout Pro via back-end
   (Edge Function) e webhook para atualizar o status para “Pagamento aprovado”.
4. **Frete**: cálculo por CEP (Correios / Melhor Envio) no lugar das opções demonstrativas.
5. **Bebidas alcoólicas**: confirmar com a loja se vende online e os requisitos legais aplicáveis.
   Já existe: confirmação de idade ao adicionar, data de nascimento obrigatória no checkout e opção no painel
   para ocultar produtos +18.
6. **Conteúdo real**: WhatsApp, e-mail, políticas, termos e informações de entrega (o site não inventa esses dados).
