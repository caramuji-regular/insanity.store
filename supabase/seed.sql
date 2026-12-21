-- Dados iniciais. Gerado a partir da prévia aprovada (não editar à mão sem necessidade).
--
-- Reais (estrutura da loja): grupos, categorias, países, configurações e retirada nas lojas.
-- Demonstração (is_demo = true, apagar antes de abrir ao público com supabase/scripts/remove-demo.sql):
--   produtos, fotos, entregas padrão/expressa e pedidos.
-- As fotos são enviadas ao Storage por scripts/upload-demo-images.mjs.

begin;

insert into public.category_groups (id, name, sort_order) values
  ('doces', 'Doces', 1),
  ('salgados', 'Salgados', 2),
  ('bebidas', 'Bebidas', 3),
  ('especiais', 'Exclusivos e edições limitadas', 4);

insert into public.categories (id, name, group_id, is_adult, sort_order) values
  ('chocolates', 'Chocolates', 'doces', false, 1),
  ('balas', 'Balas', 'doces', false, 2),
  ('marshmallows', 'Marshmallows', 'doces', false, 3),
  ('gomas', 'Gomas', 'doces', false, 4),
  ('biscoitos', 'Biscoitos', 'doces', false, 5),
  ('sobremesas', 'Sobremesas', 'doces', false, 6),
  ('batatas-chips', 'Batatas chips', 'salgados', false, 7),
  ('salgadinhos', 'Salgadinhos', 'salgados', false, 8),
  ('snacks', 'Snacks', 'salgados', false, 9),
  ('apimentados', 'Produtos apimentados', 'salgados', false, 10),
  ('biscoitos-salgados', 'Biscoitos salgados', 'salgados', false, 11),
  ('refrigerantes', 'Refrigerantes', 'bebidas', false, 12),
  ('energeticos', 'Energéticos', 'bebidas', false, 13),
  ('chas', 'Chás', 'bebidas', false, 14),
  ('bebidas-especiais', 'Bebidas especiais', 'bebidas', false, 15),
  ('outras-bebidas', 'Outras bebidas', 'bebidas', false, 16),
  ('alcoolicas', 'Bebidas alcoólicas (+18)', 'bebidas', true, 17),
  ('edicoes-limitadas', 'Edições limitadas', 'especiais', false, 18),
  ('exclusivos', 'Exclusivos', 'especiais', false, 19);

insert into public.countries (id, name, flag_code, featured, sort_order) values
  ('eua', 'Estados Unidos', 'us', true, 1),
  ('japao', 'Japão', 'jp', true, 2),
  ('coreia', 'Coreia do Sul', 'kr', true, 3),
  ('china', 'China', 'cn', true, 4),
  ('alemanha', 'Alemanha', 'de', true, 5),
  ('reino-unido', 'Reino Unido', 'gb', true, 6),
  ('espanha', 'Espanha', 'es', false, 7),
  ('belgica', 'Bélgica', 'be', false, 8),
  ('franca', 'França', 'fr', false, 9),
  ('austria', 'Áustria', 'at', false, 10),
  ('irlanda', 'Irlanda', 'ie', false, 11),
  ('polonia', 'Polônia', 'pl', false, 12),
  ('africa-do-sul', 'África do Sul', 'za', false, 13);

-- Venda de álcool fica desligada até o dono confirmar (Etapa 7). WhatsApp e e-mail: a preencher.
update public.settings set
  sells_alcohol       = false,
  low_stock_threshold = 5,
  whatsapp            = '',
  contact_email       = '',
  instagram_url       = 'https://www.instagram.com/insanitystorebr/',
  instagram_handle    = '@insanitystorebr',
  website             = 'insanitystore.com.br',
  stores_text         = 'Lojas em Canela e Igrejinha',
  about               = 'Comidas e bebidas de 58 países diferentes.'
where id;

-- Retirada nas lojas: real (grátis). Entregas padrão e expressa: valores da prévia, só demonstração.
insert into public.shipping_options (id, name, delivery_estimate, price, is_pickup, sort_order, is_demo) values
  ('retirada-canela', 'Retirar na loja — Canela', 'Combinar retirada', 0.00, true, 1, false),
  ('retirada-igrejinha', 'Retirar na loja — Igrejinha', 'Combinar retirada', 0.00, true, 2, false),
  ('padrao', 'Entrega padrão', '5 a 9 dias úteis', 24.90, false, 3, true),
  ('expressa', 'Entrega expressa', '2 a 4 dias úteis', 42.90, false, 4, true);

insert into public.products (slug, name, brand, description, country_id, category_id, price, promo_price, stock, size_label, is_adult, is_new, featured, active, pack_style, is_demo, created_at) values
  ('pringles-jamon', 'Pringles Sabor Jamón', 'Pringles', 'A versão espanhola do clássico em tubo, com aroma defumado de presunto curado. Uma das edições regionais mais procuradas por quem coleciona sabores de Pringles.', 'espanha', 'batatas-chips', 39.90, null, 24, '165 g', false, false, true, true, null, true, '2026-09-02T12:00:00.000Z'),
  ('lays-pepino', 'Lay''s Pepino Refrescante', 'Lay''s', 'Batata em tubo com sabor de pepino, um clássico do mercado chinês. Leve, levemente ácida e surpreendente para quem nunca provou.', 'china', 'batatas-chips', 29.90, 24.90, 15, '90 g', false, true, false, true, null, true, '2026-12-10T12:00:00.000Z'),
  ('coca-vanilla', 'Coca-Cola Vanilla', 'Coca-Cola', 'A Coca-Cola com toque de baunilha que faz sucesso nos Estados Unidos. Sirva bem gelada.', 'eua', 'refrigerantes', 14.90, null, 48, '355 ml', false, false, true, true, null, true, '2026-08-15T12:00:00.000Z'),
  ('milka-choco-wafer', 'Milka Choco Wafer', 'Milka', 'Wafer crocante coberto com o chocolate ao leite alpino da Milka. Ideal para o café da tarde.', 'alemanha', 'biscoitos', 19.90, null, 30, '150 g', false, false, true, true, null, true, '2026-08-20T12:00:00.000Z'),
  ('belgian-truffles-caramel', 'Belgian Truffles Caramelo', 'Belgian Truffles', 'Trufas belgas polvilhadas com cacau e recheio sabor caramelo. Caixa presenteável, perfeita para datas especiais.', 'belgica', 'chocolates', 54.90, 44.90, 12, '200 g', false, false, true, true, null, true, '2026-10-01T12:00:00.000Z'),
  ('maitre-grazioso', 'Maître Truffout Grazioso', 'Maître Truffout', 'Barra de chocolate recheada com creme sabor cappuccino. Textura cremosa e sabor equilibrado.', 'austria', 'chocolates', 22.90, null, 4, '100 g', false, false, false, true, null, true, '2026-09-12T12:00:00.000Z'),
  ('7up-mojito', '7UP Mojito', '7UP', 'Refrigerante sem álcool com sabor de limão e hortelã inspirado no mojito. Edição do mercado europeu.', 'franca', 'refrigerantes', 16.90, null, 36, '330 ml', false, true, false, true, null, true, '2026-12-14T12:00:00.000Z'),
  ('amarula-cream', 'Amarula Cream', 'Amarula', 'Licor cremoso feito com o fruto da marula. Venda proibida para menores de 18 anos.', 'africa-do-sul', 'alcoolicas', 169.90, null, 8, '750 ml', false, false, false, true, null, true, '2026-07-30T12:00:00.000Z'),
  ('toxic-waste-nuclear', 'Toxic Waste Nuclear Fusion', 'Toxic Waste', 'As balas mais azedas do tambor tóxico, em versão Nuclear Fusion. Desafio garantido para os amigos.', 'eua', 'balas', 34.90, null, 20, '42 g', false, false, true, true, null, true, '2026-08-05T12:00:00.000Z'),
  ('jelly-belly-draft', 'Jelly Belly Draft Beer', 'Jelly Belly', 'Jelly beans com sabor inspirado em cerveja, em garrafinha colecionável. Não contém álcool.', 'eua', 'gomas', 29.90, null, 18, '42 g', false, false, false, true, null, true, '2026-09-25T12:00:00.000Z'),
  ('sheridans', 'Sheridan''s Coffee Layered', 'Sheridan''s', 'Licor irlandês em garrafa dupla: café com chocolate de um lado, creme de baunilha do outro. Venda proibida para menores de 18 anos.', 'irlanda', 'alcoolicas', 189.90, 169.90, 5, '700 ml', false, false, false, true, null, true, '2026-07-18T12:00:00.000Z'),
  ('trolli-gummi-lunch', 'Trolli Gummi Lunch', 'Trolli', 'Mini hambúrgueres, pizzas e cachorros-quentes de goma. Divertido para compartilhar.', 'alemanha', 'gomas', 24.90, null, 26, '77,5 g', false, true, true, true, null, true, '2026-12-05T12:00:00.000Z'),
  ('monster-mango-loco', 'Monster Juiced Mango Loco', 'Monster', 'Energético com suco de manga e frutas tropicais. Uma das latas mais coloridas da linha Juiced.', 'eua', 'energeticos', 17.90, null, 60, '473 ml', false, false, true, true, null, true, '2026-08-10T12:00:00.000Z'),
  ('duff-beer', 'Duff Beer Lager', 'Duff', 'Cerveja lager em lata colecionável. Venda proibida para menores de 18 anos.', 'alemanha', 'alcoolicas', 19.90, null, 40, '500 ml', false, false, false, true, null, true, '2026-08-28T12:00:00.000Z'),
  ('jack-guitar-case', 'Jack Daniel''s Guitar Case', 'Jack Daniel''s', 'Edição especial com estojo em formato de violão. Item de presente e coleção. Venda proibida para menores de 18 anos.', 'eua', 'edicoes-limitadas', 389.90, null, 2, '700 ml', true, false, true, true, null, true, '2026-11-20T12:00:00.000Z'),
  ('super-cola-sour', 'Super Cola Sour Candy', 'Super Cola', 'Bala azedinha sabor cola, com embalagem em estilo mangá. Um dos doces japoneses mais divertidos da prateleira.', 'japao', 'balas', 21.90, 17.90, 22, '25 g', false, true, false, true, null, true, '2026-12-12T12:00:00.000Z'),
  ('kit-sour-mundi', 'Kit Sour Challenge', 'Insanity Store', 'Seleção de balas azedas de vários países para um desafio entre amigos. Kit montado pela loja (composição demonstrativa).', 'eua', 'exclusivos', 99.90, 84.90, 10, '6 itens', false, true, true, true, null, true, '2026-12-16T12:00:00.000Z'),
  ('truffle-klasyczne', 'Trufle Klasyczne', 'Trufle', 'Trufas clássicas polonesas com recheio de avelã. Caixa elegante para presentear.', 'polonia', 'chocolates', 39.90, null, 14, '200 g', false, false, false, true, null, true, '2026-10-22T12:00:00.000Z'),
  ('jagermeister', 'Jägermeister', 'Jägermeister', 'Licor alemão de ervas, servido bem gelado. Venda proibida para menores de 18 anos.', 'alemanha', 'alcoolicas', 149.90, null, 3, '700 ml', false, false, false, true, null, true, '2026-11-02T12:00:00.000Z'),
  ('ramune-melao', 'Ramune Melão', 'Ramune', 'O famoso refrigerante japonês com bolinha de gude no gargalo, sabor melão.', 'japao', 'refrigerantes', 24.90, null, 28, '200 ml', false, true, false, true, '{"bg":"#1fb8a6","fg":"#e8fff9","label":"RAMUNE"}'::jsonb, true, '2026-12-08T12:00:00.000Z'),
  ('kitkat-matcha', 'Kit Kat Matcha', 'Kit Kat', 'Wafer coberto com chocolate sabor chá verde matcha, uma das versões japonesas mais famosas.', 'japao', 'chocolates', 36.90, 31.90, 16, '113 g', false, false, true, true, '{"bg":"#3f8a3a","fg":"#f3ffe9","label":"MATCHA"}'::jsonb, true, '2026-09-05T12:00:00.000Z'),
  ('honey-butter-chip', 'Honey Butter Chip', 'Haitai', 'Batata chips com mel e manteiga, sucesso na Coreia do Sul. Doce e salgada na medida.', 'coreia', 'batatas-chips', 27.90, null, 0, '60 g', false, false, false, true, '{"bg":"#f4c430","fg":"#3a2a00","label":"HONEY BUTTER"}'::jsonb, true, '2026-09-18T12:00:00.000Z'),
  ('milkis-morango', 'Milkis Morango', 'Lotte', 'Refrigerante cremoso com leite e sabor morango. Clássico das lojas de conveniência coreanas.', 'coreia', 'bebidas-especiais', 13.90, null, 34, '250 ml', false, true, false, true, '{"bg":"#ff6b9a","fg":"#fff0f5","label":"MILKIS"}'::jsonb, true, '2026-12-02T12:00:00.000Z'),
  ('alga-picante', 'Snack de Alga Picante', 'Seoul Snack', 'Folhas de alga crocantes temperadas com pimenta coreana. Petisco leve e viciante.', 'coreia', 'apimentados', 18.90, null, 21, '50 g', false, false, false, true, '{"bg":"#c81e1e","fg":"#fff1e6","label":"SPICY"}'::jsonb, true, '2026-10-10T12:00:00.000Z'),
  ('choco-pie', 'Choco Pie Original', 'Lotte', 'Bolinhos recheados com marshmallow e cobertos de chocolate. Caixa com 12 unidades.', 'coreia', 'sobremesas', 26.90, null, 19, '336 g', false, false, false, true, '{"bg":"#b3122e","fg":"#ffe9c7","label":"CHOCO PIE"}'::jsonb, true, '2026-09-30T12:00:00.000Z'),
  ('cadbury-dairy-milk', 'Cadbury Dairy Milk', 'Cadbury', 'O chocolate ao leite britânico mais conhecido, em barra da versão do Reino Unido.', 'reino-unido', 'chocolates', 24.90, null, 25, '110 g', false, false, false, true, '{"bg":"#4b0f8c","fg":"#f6efff","label":"DAIRY MILK"}'::jsonb, true, '2026-08-22T12:00:00.000Z'),
  ('walkers-prawn', 'Walkers Prawn Cocktail', 'Walkers', 'Batata chips sabor coquetel de camarão, um clássico britânico que divide opiniões.', 'reino-unido', 'salgadinhos', 19.90, null, 3, '45 g', false, false, false, true, '{"bg":"#e94a8a","fg":"#fff3f8","label":"PRAWN COCKTAIL"}'::jsonb, true, '2026-10-05T12:00:00.000Z'),
  ('fluff-marshmallow', 'Marshmallow Fluff', 'Fluff', 'Creme de marshmallow para passar no pão, rechear cookies ou fazer o famoso sanduíche fluffernutter.', 'eua', 'marshmallows', 32.90, null, 13, '213 g', false, false, false, true, '{"bg":"#2563eb","fg":"#f1f6ff","label":"FLUFF"}'::jsonb, true, '2026-09-08T12:00:00.000Z'),
  ('cha-jasmim', 'Chá Gelado de Jasmim', 'Master Kong', 'Chá verde de jasmim levemente adoçado, pronto para beber. Refrescante e aromático.', 'china', 'chas', 15.90, null, 30, '500 ml', false, false, false, true, '{"bg":"#0f9d6b","fg":"#effff7","label":"JASMINE TEA"}'::jsonb, true, '2026-11-12T12:00:00.000Z'),
  ('senbei-shoyu', 'Senbei Shoyu', 'Kameda', 'Biscoito de arroz japonês tostado com molho shoyu. Crocante e salgado.', 'japao', 'biscoitos-salgados', 23.90, null, 17, '100 g', false, false, false, true, '{"bg":"#8a4b16","fg":"#fff4e3","label":"SENBEI"}'::jsonb, true, '2026-10-28T12:00:00.000Z'),
  ('pocky-morango', 'Pocky Morango', 'Glico', 'Palitinhos de biscoito cobertos com creme sabor morango.', 'japao', 'snacks', 16.90, null, 40, '41 g', false, false, false, true, '{"bg":"#e6336f","fg":"#fff0f4","label":"POCKY"}'::jsonb, true, '2026-08-12T12:00:00.000Z');

insert into public.product_images (product_id, storage_path, alt, sort_order)
select p.id, v.path, v.alt, v.ord
from (values
  ('pringles-jamon', 'demo/pringles.jpg', 'Pringles Sabor Jamón', 0),
  ('lays-pepino', 'demo/pringles.jpg', 'Lay''s Pepino Refrescante', 0),
  ('coca-vanilla', 'demo/coke-vanilla.jpg', 'Coca-Cola Vanilla', 0),
  ('milka-choco-wafer', 'demo/milka.jpg', 'Milka Choco Wafer', 0),
  ('belgian-truffles-caramel', 'demo/truffles.jpg', 'Belgian Truffles Caramelo', 0),
  ('maitre-grazioso', 'demo/maitre.jpg', 'Maître Truffout Grazioso', 0),
  ('7up-mojito', 'demo/7up.jpg', '7UP Mojito', 0),
  ('amarula-cream', 'demo/amarula.jpg', 'Amarula Cream', 0),
  ('toxic-waste-nuclear', 'demo/toxic.jpg', 'Toxic Waste Nuclear Fusion', 0),
  ('jelly-belly-draft', 'demo/jb-draft.jpg', 'Jelly Belly Draft Beer', 0),
  ('sheridans', 'demo/sheridans.jpg', 'Sheridan''s Coffee Layered', 0),
  ('trolli-gummi-lunch', 'demo/trolli.jpg', 'Trolli Gummi Lunch', 0),
  ('monster-mango-loco', 'demo/monster.jpg', 'Monster Juiced Mango Loco', 0),
  ('duff-beer', 'demo/duff.jpg', 'Duff Beer Lager', 0),
  ('jack-guitar-case', 'demo/jack.jpg', 'Jack Daniel''s Guitar Case', 0),
  ('super-cola-sour', 'demo/sour.jpg', 'Super Cola Sour Candy', 0),
  ('kit-sour-mundi', 'demo/sour.jpg', 'Kit Sour Challenge', 0),
  ('truffle-klasyczne', 'demo/truffle-k.jpg', 'Trufle Klasyczne', 0),
  ('jagermeister', 'demo/jager.jpg', 'Jägermeister', 0)
) as v(slug, path, alt, ord)
join public.products p on p.slug = v.slug;

-- Pedidos da prévia (fictícios, sem cliente vinculado).
insert into public.orders (code, status, payment_method, contact_name, contact_email, contact_phone, shipping_option_id, shipping_name, is_pickup, ship_cep, ship_street, ship_number, ship_complement, ship_district, ship_city, ship_uf, subtotal, shipping_price, total, is_demo, created_at)
values ('IS-1042', 'aguardando', 'pix', 'Cliente Demonstração A', 'cliente.a@exemplo.com', '(51) 90000-0001', 'padrao', 'Entrega padrão', false, '95680000', 'Rua Exemplo', '100', '', 'Centro', 'Canela', 'RS', 129.40, 24.90, 154.30, true, '2026-12-19T12:00:00.000Z');
insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
select o.id, p.id, v.name, v.price, v.qty
from (values
  ('toxic-waste-nuclear', 'Toxic Waste Nuclear Fusion', 34.90, 2),
  ('coca-vanilla', 'Coca-Cola Vanilla', 14.90, 4)
) as v(slug, name, price, qty)
join public.orders o on o.code = 'IS-1042'
join public.products p on p.slug = v.slug;

insert into public.orders (code, status, payment_method, contact_name, contact_email, contact_phone, shipping_option_id, shipping_name, is_pickup, ship_cep, ship_street, ship_number, ship_complement, ship_district, ship_city, ship_uf, subtotal, shipping_price, total, is_demo, created_at)
values ('IS-1041', 'aprovado', 'cartao', 'Cliente Demonstração B', 'cliente.b@exemplo.com', '(51) 90000-0002', 'retirada-igrejinha', 'Retirar na loja — Igrejinha', true, '95650000', 'Av. Exemplo', '45', '', 'Centro', 'Igrejinha', 'RS', 84.70, 0.00, 84.70, true, '2026-12-18T12:00:00.000Z');
insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
select o.id, p.id, v.name, v.price, v.qty
from (values
  ('belgian-truffles-caramel', 'Belgian Truffles Caramelo', 44.90, 1),
  ('milka-choco-wafer', 'Milka Choco Wafer', 19.90, 2)
) as v(slug, name, price, qty)
join public.orders o on o.code = 'IS-1041'
join public.products p on p.slug = v.slug;

insert into public.orders (code, status, payment_method, contact_name, contact_email, contact_phone, shipping_option_id, shipping_name, is_pickup, ship_cep, ship_street, ship_number, ship_complement, ship_district, ship_city, ship_uf, subtotal, shipping_price, total, is_demo, created_at)
values ('IS-1040', 'preparacao', 'pix', 'Cliente Demonstração C', 'cliente.c@exemplo.com', '(51) 90000-0003', 'expressa', 'Entrega expressa', false, '90000000', 'Rua Modelo', '12', '', 'Bairro Exemplo', 'Porto Alegre', 'RS', 107.40, 42.90, 150.30, true, '2026-12-17T12:00:00.000Z');
insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
select o.id, p.id, v.name, v.price, v.qty
from (values
  ('monster-mango-loco', 'Monster Juiced Mango Loco', 17.90, 6)
) as v(slug, name, price, qty)
join public.orders o on o.code = 'IS-1040'
join public.products p on p.slug = v.slug;

insert into public.orders (code, status, payment_method, contact_name, contact_email, contact_phone, shipping_option_id, shipping_name, is_pickup, ship_cep, ship_street, ship_number, ship_complement, ship_district, ship_city, ship_uf, subtotal, shipping_price, total, is_demo, created_at)
values ('IS-1039', 'enviado', 'boleto', 'Cliente Demonstração D', 'cliente.d@exemplo.com', '(51) 90000-0004', 'padrao', 'Entrega padrão', false, '95670000', 'Rua Teste', '9', '', 'Centro', 'Gramado', 'RS', 114.50, 24.90, 139.40, true, '2026-12-15T12:00:00.000Z');
insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
select o.id, p.id, v.name, v.price, v.qty
from (values
  ('kitkat-matcha', 'Kit Kat Matcha', 31.90, 2),
  ('pocky-morango', 'Pocky Morango', 16.90, 3)
) as v(slug, name, price, qty)
join public.orders o on o.code = 'IS-1039'
join public.products p on p.slug = v.slug;

insert into public.orders (code, status, payment_method, contact_name, contact_email, contact_phone, shipping_option_id, shipping_name, is_pickup, ship_cep, ship_street, ship_number, ship_complement, ship_district, ship_city, ship_uf, subtotal, shipping_price, total, is_demo, created_at)
values ('IS-1038', 'entregue', 'pix', 'Cliente Demonstração E', 'cliente.e@exemplo.com', '(51) 90000-0005', 'retirada-canela', 'Retirar na loja — Canela', true, '95680000', 'Rua Amostra', '300', '', 'Centro', 'Canela', 'RS', 49.80, 0.00, 49.80, true, '2026-12-11T12:00:00.000Z');
insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
select o.id, p.id, v.name, v.price, v.qty
from (values
  ('trolli-gummi-lunch', 'Trolli Gummi Lunch', 24.90, 2)
) as v(slug, name, price, qty)
join public.orders o on o.code = 'IS-1038'
join public.products p on p.slug = v.slug;

insert into public.orders (code, status, payment_method, contact_name, contact_email, contact_phone, shipping_option_id, shipping_name, is_pickup, ship_cep, ship_street, ship_number, ship_complement, ship_district, ship_city, ship_uf, subtotal, shipping_price, total, is_demo, created_at)
values ('IS-1037', 'cancelado', 'cartao', 'Cliente Demonstração F', 'cliente.f@exemplo.com', '(51) 90000-0006', 'padrao', 'Entrega padrão', false, '95600000', 'Rua Exemplo', '77', '', 'Centro', 'Taquara', 'RS', 39.90, 24.90, 64.80, true, '2026-12-09T12:00:00.000Z');
insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
select o.id, p.id, v.name, v.price, v.qty
from (values
  ('pringles-jamon', 'Pringles Sabor Jamón', 39.90, 1)
) as v(slug, name, price, qty)
join public.orders o on o.code = 'IS-1037'
join public.products p on p.slug = v.slug;

commit;
