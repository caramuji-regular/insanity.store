// DADOS DE DEMONSTRAÇÃO
// Produtos, preços e estoques são fictícios e servem apenas para demonstrar o funcionamento
// da loja. Não correspondem ao estoque nem aos valores reais da Insanity Store.

export const SEED_VERSION = 1;

export const GROUPS = [
  { id: 'doces', name: 'Doces' },
  { id: 'salgados', name: 'Salgados' },
  { id: 'bebidas', name: 'Bebidas' },
  { id: 'especiais', name: 'Exclusivos e edições limitadas' },
];

export const CATEGORIES = [
  { id: 'chocolates', name: 'Chocolates', group: 'doces' },
  { id: 'balas', name: 'Balas', group: 'doces' },
  { id: 'marshmallows', name: 'Marshmallows', group: 'doces' },
  { id: 'gomas', name: 'Gomas', group: 'doces' },
  { id: 'biscoitos', name: 'Biscoitos', group: 'doces' },
  { id: 'sobremesas', name: 'Sobremesas', group: 'doces' },
  { id: 'batatas-chips', name: 'Batatas chips', group: 'salgados' },
  { id: 'salgadinhos', name: 'Salgadinhos', group: 'salgados' },
  { id: 'snacks', name: 'Snacks', group: 'salgados' },
  { id: 'apimentados', name: 'Produtos apimentados', group: 'salgados' },
  { id: 'biscoitos-salgados', name: 'Biscoitos salgados', group: 'salgados' },
  { id: 'refrigerantes', name: 'Refrigerantes', group: 'bebidas' },
  { id: 'energeticos', name: 'Energéticos', group: 'bebidas' },
  { id: 'chas', name: 'Chás', group: 'bebidas' },
  { id: 'bebidas-especiais', name: 'Bebidas especiais', group: 'bebidas' },
  { id: 'outras-bebidas', name: 'Outras bebidas', group: 'bebidas' },
  { id: 'alcoolicas', name: 'Bebidas alcoólicas (+18)', group: 'bebidas', adult: true },
  { id: 'edicoes-limitadas', name: 'Edições limitadas', group: 'especiais' },
  { id: 'exclusivos', name: 'Exclusivos', group: 'especiais' },
];

// flag: código usado para desenhar a bandeira (components/Flag.jsx)
export const COUNTRIES = [
  { id: 'eua', name: 'Estados Unidos', flag: 'us', featured: true },
  { id: 'japao', name: 'Japão', flag: 'jp', featured: true },
  { id: 'coreia', name: 'Coreia do Sul', flag: 'kr', featured: true },
  { id: 'china', name: 'China', flag: 'cn', featured: true },
  { id: 'alemanha', name: 'Alemanha', flag: 'de', featured: true },
  { id: 'reino-unido', name: 'Reino Unido', flag: 'gb', featured: true },
  { id: 'espanha', name: 'Espanha', flag: 'es' },
  { id: 'belgica', name: 'Bélgica', flag: 'be' },
  { id: 'franca', name: 'França', flag: 'fr' },
  { id: 'austria', name: 'Áustria', flag: 'at' },
  { id: 'irlanda', name: 'Irlanda', flag: 'ie' },
  { id: 'polonia', name: 'Polônia', flag: 'pl' },
  { id: 'africa-do-sul', name: 'África do Sul', flag: 'za' },
];

const d = (day) => `2026-${day}T12:00:00.000Z`;

// pack: cores da arte de embalagem gerada quando não há foto
export const PRODUCTS = [
  { id: 'pringles-jamon', name: 'Pringles Sabor Jamón', brand: 'Pringles', country: 'espanha', category: 'batatas-chips', price: 39.9, promoPrice: null, stock: 24, weight: '165 g', images: ['img:pringles'], description: 'A versão espanhola do clássico em tubo, com aroma defumado de presunto curado. Uma das edições regionais mais procuradas por quem coleciona sabores de Pringles.', isNew: false, featured: true, active: true, sold: 182, createdAt: d('09-02') },
  { id: 'lays-pepino', name: "Lay's Pepino Refrescante", brand: "Lay's", country: 'china', category: 'batatas-chips', price: 29.9, promoPrice: 24.9, stock: 15, weight: '90 g', images: ['img:pringles'], description: 'Batata em tubo com sabor de pepino, um clássico do mercado chinês. Leve, levemente ácida e surpreendente para quem nunca provou.', isNew: true, featured: false, active: true, sold: 64, createdAt: d('12-10') },
  { id: 'coca-vanilla', name: 'Coca-Cola Vanilla', brand: 'Coca-Cola', country: 'eua', category: 'refrigerantes', price: 14.9, promoPrice: null, stock: 48, weight: '355 ml', images: ['img:coke-vanilla'], description: 'A Coca-Cola com toque de baunilha que faz sucesso nos Estados Unidos. Sirva bem gelada.', isNew: false, featured: true, active: true, sold: 240, createdAt: d('08-15') },
  { id: 'milka-choco-wafer', name: 'Milka Choco Wafer', brand: 'Milka', country: 'alemanha', category: 'biscoitos', price: 19.9, promoPrice: null, stock: 30, weight: '150 g', images: ['img:milka'], description: 'Wafer crocante coberto com o chocolate ao leite alpino da Milka. Ideal para o café da tarde.', isNew: false, featured: true, active: true, sold: 156, createdAt: d('08-20') },
  { id: 'belgian-truffles-caramel', name: 'Belgian Truffles Caramelo', brand: 'Belgian Truffles', country: 'belgica', category: 'chocolates', price: 54.9, promoPrice: 44.9, stock: 12, weight: '200 g', images: ['img:truffles'], description: 'Trufas belgas polvilhadas com cacau e recheio sabor caramelo. Caixa presenteável, perfeita para datas especiais.', isNew: false, featured: true, active: true, sold: 98, createdAt: d('10-01') },
  { id: 'maitre-grazioso', name: 'Maître Truffout Grazioso', brand: 'Maître Truffout', country: 'austria', category: 'chocolates', price: 22.9, promoPrice: null, stock: 4, weight: '100 g', images: ['img:maitre'], description: 'Barra de chocolate recheada com creme sabor cappuccino. Textura cremosa e sabor equilibrado.', isNew: false, featured: false, active: true, sold: 71, createdAt: d('09-12') },
  { id: '7up-mojito', name: '7UP Mojito', brand: '7UP', country: 'franca', category: 'refrigerantes', price: 16.9, promoPrice: null, stock: 36, weight: '330 ml', images: ['img:7up'], description: 'Refrigerante sem álcool com sabor de limão e hortelã inspirado no mojito. Edição do mercado europeu.', isNew: true, featured: false, active: true, sold: 45, createdAt: d('12-14') },
  { id: 'amarula-cream', name: 'Amarula Cream', brand: 'Amarula', country: 'africa-do-sul', category: 'alcoolicas', price: 169.9, promoPrice: null, stock: 8, weight: '750 ml', images: ['img:amarula'], description: 'Licor cremoso feito com o fruto da marula. Venda proibida para menores de 18 anos.', isNew: false, featured: false, active: true, sold: 39, createdAt: d('07-30') },
  { id: 'toxic-waste-nuclear', name: 'Toxic Waste Nuclear Fusion', brand: 'Toxic Waste', country: 'eua', category: 'balas', price: 34.9, promoPrice: null, stock: 20, weight: '42 g', images: ['img:toxic'], description: 'As balas mais azedas do tambor tóxico, em versão Nuclear Fusion. Desafio garantido para os amigos.', isNew: false, featured: true, active: true, sold: 210, createdAt: d('08-05') },
  { id: 'jelly-belly-draft', name: 'Jelly Belly Draft Beer', brand: 'Jelly Belly', country: 'eua', category: 'gomas', price: 29.9, promoPrice: null, stock: 18, weight: '42 g', images: ['img:jb-draft'], description: 'Jelly beans com sabor inspirado em cerveja, em garrafinha colecionável. Não contém álcool.', isNew: false, featured: false, active: true, sold: 88, createdAt: d('09-25') },
  { id: 'sheridans', name: "Sheridan's Coffee Layered", brand: "Sheridan's", country: 'irlanda', category: 'alcoolicas', price: 189.9, promoPrice: 169.9, stock: 5, weight: '700 ml', images: ['img:sheridans'], description: 'Licor irlandês em garrafa dupla: café com chocolate de um lado, creme de baunilha do outro. Venda proibida para menores de 18 anos.', isNew: false, featured: false, active: true, sold: 27, createdAt: d('07-18') },
  { id: 'trolli-gummi-lunch', name: 'Trolli Gummi Lunch', brand: 'Trolli', country: 'alemanha', category: 'gomas', price: 24.9, promoPrice: null, stock: 26, weight: '77,5 g', images: ['img:trolli'], description: 'Mini hambúrgueres, pizzas e cachorros-quentes de goma. Divertido para compartilhar.', isNew: true, featured: true, active: true, sold: 120, createdAt: d('12-05') },
  { id: 'monster-mango-loco', name: 'Monster Juiced Mango Loco', brand: 'Monster', country: 'eua', category: 'energeticos', price: 17.9, promoPrice: null, stock: 60, weight: '473 ml', images: ['img:monster'], description: 'Energético com suco de manga e frutas tropicais. Uma das latas mais coloridas da linha Juiced.', isNew: false, featured: true, active: true, sold: 198, createdAt: d('08-10') },
  { id: 'duff-beer', name: 'Duff Beer Lager', brand: 'Duff', country: 'alemanha', category: 'alcoolicas', price: 19.9, promoPrice: null, stock: 40, weight: '500 ml', images: ['img:duff'], description: 'Cerveja lager em lata colecionável. Venda proibida para menores de 18 anos.', isNew: false, featured: false, active: true, sold: 134, createdAt: d('08-28') },
  { id: 'jack-guitar-case', name: "Jack Daniel's Guitar Case", brand: "Jack Daniel's", country: 'eua', category: 'edicoes-limitadas', price: 389.9, promoPrice: null, stock: 2, weight: '700 ml', images: ['img:jack'], adult: true, description: 'Edição especial com estojo em formato de violão. Item de presente e coleção. Venda proibida para menores de 18 anos.', isNew: false, featured: true, active: true, sold: 16, createdAt: d('11-20') },
  { id: 'super-cola-sour', name: 'Super Cola Sour Candy', brand: 'Super Cola', country: 'japao', category: 'balas', price: 21.9, promoPrice: 17.9, stock: 22, weight: '25 g', images: ['img:sour'], description: 'Bala azedinha sabor cola, com embalagem em estilo mangá. Um dos doces japoneses mais divertidos da prateleira.', isNew: true, featured: false, active: true, sold: 57, createdAt: d('12-12') },
  { id: 'kit-sour-mundi', name: 'Kit Sour Challenge', brand: 'Insanity Store', country: 'eua', category: 'exclusivos', price: 99.9, promoPrice: 84.9, stock: 10, weight: '6 itens', images: ['img:sour'], description: 'Seleção de balas azedas de vários países para um desafio entre amigos. Kit montado pela loja (composição demonstrativa).', isNew: true, featured: true, active: true, sold: 33, createdAt: d('12-16') },
  { id: 'truffle-klasyczne', name: 'Trufle Klasyczne', brand: 'Trufle', country: 'polonia', category: 'chocolates', price: 39.9, promoPrice: null, stock: 14, weight: '200 g', images: ['img:truffle-k'], description: 'Trufas clássicas polonesas com recheio de avelã. Caixa elegante para presentear.', isNew: false, featured: false, active: true, sold: 42, createdAt: d('10-22') },
  { id: 'jagermeister', name: 'Jägermeister', brand: 'Jägermeister', country: 'alemanha', category: 'alcoolicas', price: 149.9, promoPrice: null, stock: 3, weight: '700 ml', images: ['img:jager'], description: 'Licor alemão de ervas, servido bem gelado. Venda proibida para menores de 18 anos.', isNew: false, featured: false, active: true, sold: 61, createdAt: d('11-02') },
  { id: 'ramune-melao', name: 'Ramune Melão', brand: 'Ramune', country: 'japao', category: 'refrigerantes', price: 24.9, promoPrice: null, stock: 28, weight: '200 ml', images: [], pack: ['#1fb8a6', '#e8fff9', 'RAMUNE'], description: 'O famoso refrigerante japonês com bolinha de gude no gargalo, sabor melão.', isNew: true, featured: false, active: true, sold: 74, createdAt: d('12-08') },
  { id: 'kitkat-matcha', name: 'Kit Kat Matcha', brand: 'Kit Kat', country: 'japao', category: 'chocolates', price: 36.9, promoPrice: 31.9, stock: 16, weight: '113 g', images: [], pack: ['#3f8a3a', '#f3ffe9', 'MATCHA'], description: 'Wafer coberto com chocolate sabor chá verde matcha, uma das versões japonesas mais famosas.', isNew: false, featured: true, active: true, sold: 167, createdAt: d('09-05') },
  { id: 'honey-butter-chip', name: 'Honey Butter Chip', brand: 'Haitai', country: 'coreia', category: 'batatas-chips', price: 27.9, promoPrice: null, stock: 0, weight: '60 g', images: [], pack: ['#f4c430', '#3a2a00', 'HONEY BUTTER'], description: 'Batata chips com mel e manteiga, sucesso na Coreia do Sul. Doce e salgada na medida.', isNew: false, featured: false, active: true, sold: 143, createdAt: d('09-18') },
  { id: 'milkis-morango', name: 'Milkis Morango', brand: 'Lotte', country: 'coreia', category: 'bebidas-especiais', price: 13.9, promoPrice: null, stock: 34, weight: '250 ml', images: [], pack: ['#ff6b9a', '#fff0f5', 'MILKIS'], description: 'Refrigerante cremoso com leite e sabor morango. Clássico das lojas de conveniência coreanas.', isNew: true, featured: false, active: true, sold: 52, createdAt: d('12-02') },
  { id: 'alga-picante', name: 'Snack de Alga Picante', brand: 'Seoul Snack', country: 'coreia', category: 'apimentados', price: 18.9, promoPrice: null, stock: 21, weight: '50 g', images: [], pack: ['#c81e1e', '#fff1e6', 'SPICY'], description: 'Folhas de alga crocantes temperadas com pimenta coreana. Petisco leve e viciante.', isNew: false, featured: false, active: true, sold: 48, createdAt: d('10-10') },
  { id: 'choco-pie', name: 'Choco Pie Original', brand: 'Lotte', country: 'coreia', category: 'sobremesas', price: 26.9, promoPrice: null, stock: 19, weight: '336 g', images: [], pack: ['#b3122e', '#ffe9c7', 'CHOCO PIE'], description: 'Bolinhos recheados com marshmallow e cobertos de chocolate. Caixa com 12 unidades.', isNew: false, featured: false, active: true, sold: 91, createdAt: d('09-30') },
  { id: 'cadbury-dairy-milk', name: 'Cadbury Dairy Milk', brand: 'Cadbury', country: 'reino-unido', category: 'chocolates', price: 24.9, promoPrice: null, stock: 25, weight: '110 g', images: [], pack: ['#4b0f8c', '#f6efff', 'DAIRY MILK'], description: 'O chocolate ao leite britânico mais conhecido, em barra da versão do Reino Unido.', isNew: false, featured: false, active: true, sold: 109, createdAt: d('08-22') },
  { id: 'walkers-prawn', name: 'Walkers Prawn Cocktail', brand: 'Walkers', country: 'reino-unido', category: 'salgadinhos', price: 19.9, promoPrice: null, stock: 3, weight: '45 g', images: [], pack: ['#e94a8a', '#fff3f8', 'PRAWN COCKTAIL'], description: 'Batata chips sabor coquetel de camarão, um clássico britânico que divide opiniões.', isNew: false, featured: false, active: true, sold: 37, createdAt: d('10-05') },
  { id: 'fluff-marshmallow', name: 'Marshmallow Fluff', brand: 'Fluff', country: 'eua', category: 'marshmallows', price: 32.9, promoPrice: null, stock: 13, weight: '213 g', images: [], pack: ['#2563eb', '#f1f6ff', 'FLUFF'], description: 'Creme de marshmallow para passar no pão, rechear cookies ou fazer o famoso sanduíche fluffernutter.', isNew: false, featured: false, active: true, sold: 76, createdAt: d('09-08') },
  { id: 'cha-jasmim', name: 'Chá Gelado de Jasmim', brand: 'Master Kong', country: 'china', category: 'chas', price: 15.9, promoPrice: null, stock: 30, weight: '500 ml', images: [], pack: ['#0f9d6b', '#effff7', 'JASMINE TEA'], description: 'Chá verde de jasmim levemente adoçado, pronto para beber. Refrescante e aromático.', isNew: false, featured: false, active: true, sold: 22, createdAt: d('11-12') },
  { id: 'senbei-shoyu', name: 'Senbei Shoyu', brand: 'Kameda', country: 'japao', category: 'biscoitos-salgados', price: 23.9, promoPrice: null, stock: 17, weight: '100 g', images: [], pack: ['#8a4b16', '#fff4e3', 'SENBEI'], description: 'Biscoito de arroz japonês tostado com molho shoyu. Crocante e salgado.', isNew: false, featured: false, active: true, sold: 29, createdAt: d('10-28') },
  { id: 'pocky-morango', name: 'Pocky Morango', brand: 'Glico', country: 'japao', category: 'snacks', price: 16.9, promoPrice: null, stock: 40, weight: '41 g', images: [], pack: ['#e6336f', '#fff0f4', 'POCKY'], description: 'Palitinhos de biscoito cobertos com creme sabor morango.', isNew: false, featured: false, active: true, sold: 158, createdAt: d('08-12') },
];

export const SETTINGS = {
  sellsAlcohol: true, // desativar oculta produtos +18 da vitrine
  lowStockThreshold: 5,
  whatsapp: '',       // a preencher com os dados reais da loja
  email: '',
  instagram: 'https://www.instagram.com/insanitystorebr/',
  instagramHandle: '@insanitystorebr',
  website: 'insanitystore.com.br',
  storesText: 'Lojas em Canela e Igrejinha',
  about: 'Comidas e bebidas de 58 países diferentes.',
  shippingOptions: [
    { id: 'retirada-canela', name: 'Retirar na loja — Canela', days: 'Combinar retirada', price: 0, pickup: true },
    { id: 'retirada-igrejinha', name: 'Retirar na loja — Igrejinha', days: 'Combinar retirada', price: 0, pickup: true },
    { id: 'padrao', name: 'Entrega padrão', days: '5 a 9 dias úteis', price: 24.9 },
    { id: 'expressa', name: 'Entrega expressa', days: '2 a 4 dias úteis', price: 42.9 },
  ],
};

// Pedidos de demonstração para o painel (marcados como demo: true).
export const ORDERS = [
  { id: 'IS-1042', demo: true, createdAt: d('12-19'), customer: { name: 'Cliente Demonstração A', email: 'cliente.a@exemplo.com', phone: '(51) 90000-0001' }, address: { street: 'Rua Exemplo', number: '100', district: 'Centro', city: 'Canela', uf: 'RS', cep: '95680-000' }, items: [{ id: 'toxic-waste-nuclear', name: 'Toxic Waste Nuclear Fusion', price: 34.9, qty: 2 }, { id: 'coca-vanilla', name: 'Coca-Cola Vanilla', price: 14.9, qty: 4 }], shipping: { name: 'Entrega padrão', price: 24.9 }, payment: 'pix', status: 'aguardando' },
  { id: 'IS-1041', demo: true, createdAt: d('12-18'), customer: { name: 'Cliente Demonstração B', email: 'cliente.b@exemplo.com', phone: '(51) 90000-0002' }, address: { street: 'Av. Exemplo', number: '45', district: 'Centro', city: 'Igrejinha', uf: 'RS', cep: '95650-000' }, items: [{ id: 'belgian-truffles-caramel', name: 'Belgian Truffles Caramelo', price: 44.9, qty: 1 }, { id: 'milka-choco-wafer', name: 'Milka Choco Wafer', price: 19.9, qty: 2 }], shipping: { name: 'Retirar na loja — Igrejinha', price: 0 }, payment: 'cartao', status: 'aprovado' },
  { id: 'IS-1040', demo: true, createdAt: d('12-17'), customer: { name: 'Cliente Demonstração C', email: 'cliente.c@exemplo.com', phone: '(51) 90000-0003' }, address: { street: 'Rua Modelo', number: '12', district: 'Bairro Exemplo', city: 'Porto Alegre', uf: 'RS', cep: '90000-000' }, items: [{ id: 'monster-mango-loco', name: 'Monster Juiced Mango Loco', price: 17.9, qty: 6 }], shipping: { name: 'Entrega expressa', price: 42.9 }, payment: 'pix', status: 'preparacao' },
  { id: 'IS-1039', demo: true, createdAt: d('12-15'), customer: { name: 'Cliente Demonstração D', email: 'cliente.d@exemplo.com', phone: '(51) 90000-0004' }, address: { street: 'Rua Teste', number: '9', district: 'Centro', city: 'Gramado', uf: 'RS', cep: '95670-000' }, items: [{ id: 'kitkat-matcha', name: 'Kit Kat Matcha', price: 31.9, qty: 2 }, { id: 'pocky-morango', name: 'Pocky Morango', price: 16.9, qty: 3 }], shipping: { name: 'Entrega padrão', price: 24.9 }, payment: 'boleto', status: 'enviado' },
  { id: 'IS-1038', demo: true, createdAt: d('12-11'), customer: { name: 'Cliente Demonstração E', email: 'cliente.e@exemplo.com', phone: '(51) 90000-0005' }, address: { street: 'Rua Amostra', number: '300', district: 'Centro', city: 'Canela', uf: 'RS', cep: '95680-000' }, items: [{ id: 'trolli-gummi-lunch', name: 'Trolli Gummi Lunch', price: 24.9, qty: 2 }], shipping: { name: 'Retirar na loja — Canela', price: 0 }, payment: 'pix', status: 'entregue' },
  { id: 'IS-1037', demo: true, createdAt: d('12-09'), customer: { name: 'Cliente Demonstração F', email: 'cliente.f@exemplo.com', phone: '(51) 90000-0006' }, address: { street: 'Rua Exemplo', number: '77', district: 'Centro', city: 'Taquara', uf: 'RS', cep: '95600-000' }, items: [{ id: 'pringles-jamon', name: 'Pringles Sabor Jamón', price: 39.9, qty: 1 }], shipping: { name: 'Entrega padrão', price: 24.9 }, payment: 'cartao', status: 'cancelado' },
];
