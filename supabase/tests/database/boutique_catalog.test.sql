begin;
select no_plan();
select set_config('test.b.owner',gen_random_uuid()::text,true);
select set_config('test.b.admin',gen_random_uuid()::text,true);
select set_config('test.b.staff',gen_random_uuid()::text,true);
select set_config('test.b.client',gen_random_uuid()::text,true);
insert into auth.users(id,email,raw_user_meta_data)
select current_setting('test.b.'||actor)::uuid,'boutique-'||gen_random_uuid()||'@example.test','{}'::jsonb
from unnest(array['owner','admin','staff','client']) actor;
insert into public.user_roles(user_id,role_id)
select current_setting('test.b.'||lower(code))::uuid,id from public.roles where code in ('OWNER','ADMIN','STAFF');
select set_config('request.jwt.claim.sub',current_setting('test.b.admin'),true);
set local role authenticated;
select set_config('test.b.cat',public.save_product_category(null,'Prueba '||gen_random_uuid(),array['S','M'],true)::text,true);
select set_config('test.b.payload',jsonb_build_object('request_id',gen_random_uuid(),'category_id',current_setting('test.b.cat'),
 'name','Arnés sintético','brand','Prueba','active',true,'reason','Conteo de apertura','items',
 '[{"variant":"S","price":"12.50","initial_unit_cost":"7.25","initial_quantity":3,"minimum_stock":3},{"variant":"M","price":"16.00"}]'::jsonb)::text,true);
select set_config('test.b.ids',public.save_catalog_products(current_setting('test.b.payload')::jsonb)::text,true);
select set_config('test.b.p',(current_setting('test.b.ids')::uuid[])[1]::text,true);
select set_config('test.b.m',(current_setting('test.b.ids')::uuid[])[2]::text,true);
select is(public.save_catalog_products(current_setting('test.b.payload')::jsonb),current_setting('test.b.ids')::uuid[],'Mismo reintento devuelve los mismos artículos');
select throws_ok($$select public.save_catalog_products(current_setting('test.b.payload')::jsonb||'{"name":"Otro"}')$$,'22023',null,'Mismo UUID exige mismo contenido');
select is((select count(distinct group_id)::int from public.products where category_id=current_setting('test.b.cat')::uuid),1,'Un modelo');
select is(public.search_product_catalog('prueba',1,10,true,current_setting('test.b.cat')::uuid,false)->>'total','2','Dos tallas con filtro');
select is(public.search_product_catalog('',1,10,null,current_setting('test.b.cat')::uuid,true)->'rows'->0->>'quantity','3','Mínimo incluye saldo exacto');
select is(public.product_purchase_costs(current_setting('test.b.p')::uuid)->>'initial_unit_cost','7.25','Costo inicial visible');
select is(public.product_purchase_costs(current_setting('test.b.p')::uuid)->>'purchase_count','0','No duplica como compra');
select is((select quantity from public.inventory_balances where product_id=current_setting('test.b.m')::uuid),0,'Otra talla inicia a cero');
select throws_ok($$select public.save_catalog_products(current_setting('test.b.payload')::jsonb||jsonb_build_object('request_id',gen_random_uuid()))$$,'23505',null,'Evita variante duplicada');
select throws_ok($$select public.save_catalog_products(jsonb_set(current_setting('test.b.payload')::jsonb,'{items,1,price}','"-2"')||jsonb_build_object('name','Falla ficticia','request_id',gen_random_uuid()))$$,'22023',null,'Fallo de segunda línea');
select is(public.search_product_catalog('',1,10,true,current_setting('test.b.cat')::uuid,false)->>'total','2','Revierte también la primera');
select lives_ok($$select public.record_purchase(jsonb_build_object('request_id',gen_random_uuid(),'purchased_on','2026-01-01','items',jsonb_build_array(jsonb_build_object('product_id',current_setting('test.b.p'),'unit_cost','8.50','quantity',1))))$$,'Compra de talla S');
select is(public.product_purchase_costs(current_setting('test.b.p')::uuid)->>'average_cost','8.50','Promedio conserva compras reales');
select is(public.product_purchase_costs(current_setting('test.b.p')::uuid)->>'suggested_price','17.00','Sugerido independiente de apertura');
select ok(private.product_photo_allowed(current_setting('test.b.p')||'/photo',true),'Administrador puede subir su archivo de producto');
select ok(not private.product_photo_allowed(current_setting('test.b.p')||'/otra',true),'No permite otras rutas');
select lives_ok($$insert into storage.objects(bucket_id,name) values ('product-photos',current_setting('test.b.p')||'/photo')$$,'RLS permite la ruta de una foto de producto');
select throws_ok($$insert into storage.objects(bucket_id,name) values ('product-photos',current_setting('test.b.p')||'/fuera')$$,'42501',null,'RLS deniega una segunda ruta');
select is(public.search_product_catalog('Prueba S',1,10,null,current_setting('test.b.cat')::uuid,false)->>'total','0','Filtra por un término sin coincidencias');
select is(public.search_product_catalog('· S',1,10,null,current_setting('test.b.cat')::uuid,false)->'rows'->0->>'has_photo','true','Marca la presentación que tiene foto');
select lives_ok($$select public.record_inventory_movement(jsonb_build_object('request_id',gen_random_uuid(),'product_id',current_setting('test.b.m'),
 'kind','INITIAL','expected_version',1,'delta',2,'initial_unit_cost','6.40','reason','Conteo pendiente'))$$,'Primera carga posterior al alta');
select is(public.product_purchase_costs(current_setting('test.b.m')::uuid)->>'initial_unit_cost','6.40','Costo manual de otra variante');
select throws_ok($$select public.record_inventory_movement(jsonb_build_object('request_id',gen_random_uuid(),'product_id',current_setting('test.b.m'),
 'kind','RECEIPT','expected_version',2,'delta',1,'initial_unit_cost','7','reason','Prueba'))$$,'22023',null,'Reposición no cambia costo inicial');
select set_config('test.b.draft',jsonb_build_object('request_id',gen_random_uuid(),'client_id',null,'products',
 jsonb_build_array(jsonb_build_object('product_id',current_setting('test.b.p'),'quantity',2)))::text,true);
select throws_ok($$select public.create_sale_draft(current_setting('test.b.draft')::jsonb||jsonb_build_object('appointment_id',gen_random_uuid()))$$,'22023',null,'Cita sin cliente denegada');
select throws_ok($$select public.create_sale_draft(current_setting('test.b.draft')::jsonb||'{"products":[]}')$$,'22023',null,'Mostrador vacío denegado');
select set_config('test.b.sale',public.create_sale_draft(current_setting('test.b.draft')::jsonb)->>'id',true);
select is(public.create_sale_draft(current_setting('test.b.draft')::jsonb)->>'id',current_setting('test.b.sale'),'No duplica borrador');
select is(public.get_sale(current_setting('test.b.sale')::uuid)->>'client_name','Venta de mostrador','Detalle sin cliente ficticio');
select is(public.search_sales(current_setting('test.b.sale'))->>'total','1','Venta recuperable en listado');
select is((select quantity from public.inventory_balances where product_id=current_setting('test.b.p')::uuid),4,'Borrador no reserva');
select is((public.confirm_sale(current_setting('test.b.sale')::uuid,1)->>'total')::numeric,25.00,'Confirma el precio de dos unidades');
select is((select quantity from public.inventory_balances where product_id=current_setting('test.b.p')::uuid),2,'Descuenta solo la talla elegida');
select is(public.register_sale_payment(jsonb_build_object('sale_id',current_setting('test.b.sale'),'amount','25','method','CASH','request_id',gen_random_uuid()))->>'client_name','Venta de mostrador','Registra cobro sin cliente');
select is(public.search_sale_payments(current_setting('test.b.sale')::uuid)->'rows'->0->>'status','PENDING','Separa confirmación comercial de cobro');
select set_config('request.jwt.claim.sub',current_setting('test.b.owner'),true);
select is(public.cancel_sale(current_setting('test.b.sale')::uuid,2,'Prueba de devolución','RESTOCK')->>'status','CANCELLED','Anulación con reposición por propietario');
select is((select quantity from public.inventory_balances where product_id=current_setting('test.b.p')::uuid),4,'Repone sin duplicar');
select is(public.search_sale_payments(current_setting('test.b.sale')::uuid)->'rows'->0->>'status','PENDING','Anular mantiene el cobro pendiente en el historial');
select is(public.reject_sale_payment((public.search_sale_payments(current_setting('test.b.sale')::uuid)->'rows'->0->>'id')::uuid,1,'Venta anulada')->>'status','FAILED','El propietario puede rechazar el cobro de la venta anulada');
select set_config('test.b.edit',jsonb_build_object('request_id',gen_random_uuid(),'id',current_setting('test.b.m'),
 'category_id',current_setting('test.b.cat'),'name','Arnés sintético','brand','Prueba','active',true,'expected_price','16.00',
 'items','[{"variant":"M","price":"19","sku":"SKU-BOUTIQUE-TEST"}]'::jsonb)::text,true);
select lives_ok($$select public.set_product_sale_price(current_setting('test.b.m')::uuid,'16','18')$$,'Otro usuario cambia el precio');
select throws_ok($$select public.save_catalog_products(current_setting('test.b.edit')::jsonb)$$,'40001',null,'Rechaza precio obsoleto');
select throws_ok($$select public.save_catalog_products(current_setting('test.b.edit')::jsonb-'expected_price')$$,'22023',null,'Exige precio inicial al editar');
select ok((select price=18 and sku is null from public.products where id=current_setting('test.b.m')::uuid),'Conserva precio y SKU sin cambios parciales');
select set_config('test.b.edit',(current_setting('test.b.edit')::jsonb||'{"expected_price":"18.00"}')::text,true);
select lives_ok($$select public.save_catalog_products(current_setting('test.b.edit')::jsonb)$$,'Admite precio actualizado');
select lives_ok($$select public.save_catalog_products(current_setting('test.b.edit')::jsonb)$$,'Reconoce reintento antes de comprobar precio');
select is((select price from public.products where id=current_setting('test.b.m')::uuid),19::numeric,'Aplica el precio explícito una vez');
select lives_ok($$select public.save_product_category(current_setting('test.b.cat')::uuid,'Retirada '||gen_random_uuid(),'{}',false)$$,'Puede desactivar categoría');
select throws_ok($$select public.save_catalog_products(current_setting('test.b.payload')::jsonb||jsonb_build_object('name','Otro','request_id',gen_random_uuid()))$$,'22023',null,'Categoría retirada no recibe nuevas altas');
select set_config('request.jwt.claim.sub',current_setting('test.b.staff'),true);
select throws_ok($$select public.search_product_catalog('',1,10,null,null,false)$$,'42501',null,'Personal sin catálogo comercial');
select throws_ok($$select public.save_product_category(null,'No permitida','{}',true)$$,'42501',null,'Personal sin gestión de categorías');
select ok(not private.product_photo_allowed(current_setting('test.b.p')||'/photo',false),'Personal sin fotos');
select is((select count(*)::int from public.product_categories),0,'RLS oculta categorías');
select is((select count(*)::int from storage.objects where bucket_id='product-photos' and name=current_setting('test.b.p')||'/photo'),0,'Personal no lee la foto privada');
select set_config('request.jwt.claim.sub',current_setting('test.b.client'),true);
select throws_ok($$select public.save_catalog_products(current_setting('test.b.payload')::jsonb)$$,'42501',null,'Cliente no registra artículos');
select throws_ok($$select public.create_sale_draft(current_setting('test.b.draft')::jsonb)$$,'42501',null,'Cliente no crea ventas de mostrador');
reset role;
set local role anon;
select throws_ok($$select public.search_product_catalog('',1,10,null,null,false)$$,'42501',null,'Visitante sin catálogo');
reset role;
select * from finish();
rollback;
