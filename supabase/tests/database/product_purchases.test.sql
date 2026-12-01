begin;
select no_plan();
select set_config('test.cmp.owner',gen_random_uuid()::text,true);
select set_config('test.cmp.admin',gen_random_uuid()::text,true);
select set_config('test.cmp.staff',gen_random_uuid()::text,true);
select set_config('test.cmp.client',gen_random_uuid()::text,true);
insert into auth.users(id,email,raw_user_meta_data)
select current_setting('test.cmp.'||actor)::uuid,'cmp-'||gen_random_uuid()||'@example.test','{}'::jsonb
from unnest(array['owner','admin','staff','client']) actor;
insert into public.user_roles(user_id,role_id)
select current_setting('test.cmp.'||lower(code))::uuid,id from public.roles where code in ('OWNER','ADMIN','STAFF');
insert into public.clients(id,first_name) values(current_setting('test.cmp.client')::uuid,'Cliente sintético');
select set_config('request.jwt.claim.sub',current_setting('test.cmp.owner'),true);
set local role authenticated;
select set_config('test.cmp.product',public.save_product(null,'Compra sintética A',null,'25')->>'id',true);
select set_config('test.cmp.other',public.save_product(null,'Compra sintética B',null,'8')->>'id',true);
create function pg_temp.purchase_input(cost text,qty integer default 1) returns jsonb language sql as $$
 select jsonb_build_object('request_id',gen_random_uuid(),'purchased_on','2026-01-01','items',jsonb_build_array(
 jsonb_build_object('product_id',current_setting('test.cmp.product'),'quantity',qty,'unit_cost',cost)))
$$;
select set_config('test.cmp.input',pg_temp.purchase_input('10',2)::text,true);
select lives_ok($$select public.record_purchase(current_setting('test.cmp.input')::jsonb)$$,'Primera compra');
select lives_ok($$select public.record_purchase(current_setting('test.cmp.input')::jsonb)$$,'Reintento idéntico');
select is((select quantity from public.inventory_balances where product_id=current_setting('test.cmp.product')::uuid),2,'No duplica stock');
select throws_ok($$select public.record_purchase(jsonb_set(current_setting('test.cmp.input')::jsonb,'{items,0,unit_cost}','"11"'))$$,'22023',null,'Rechaza UUID reutilizado con otro contenido');
select lives_ok($$select public.record_purchase(pg_temp.purchase_input('15',50))$$,'Segunda compra con distinta cantidad');
select lives_ok($$select public.record_purchase(pg_temp.purchase_input('18',3))$$,'Tercera compra');
select is(public.product_purchase_costs(current_setting('test.cmp.product')::uuid)->>'average_cost','14.33','Promedio simple histórico');
select is(public.product_purchase_costs(current_setting('test.cmp.product')::uuid)->>'suggested_price','28.67','Dobla antes de redondear');
select is(public.product_purchase_costs(current_setting('test.cmp.product')::uuid)->>'purchase_count','3','Cada compra cuenta una vez');
select is(public.product_purchase_costs(current_setting('test.cmp.product')::uuid)->>'price','25','Compra conserva precio vigente');
select is((select quantity from public.inventory_balances where product_id=current_setting('test.cmp.product')::uuid),55,'Suma todas las cantidades');
select is(public.product_purchase_costs(current_setting('test.cmp.other')::uuid)->>'average_cost',null,'Producto antiguo sin costo no inventa promedio');
select throws_ok($$select public.record_purchase(pg_temp.purchase_input('0'))$$,'22023',null,'Costo cero rechazado');
select throws_ok($$select public.record_purchase(pg_temp.purchase_input('1.555'))$$,'22023',null,'No redondea entrada inválida');
select throws_ok($$select public.record_purchase(jsonb_set(pg_temp.purchase_input('10'),'{items,0,quantity}','1.5'))$$,'22023',null,'Cantidad fraccionaria rechazada');
select throws_ok($$select public.record_purchase(jsonb_set(pg_temp.purchase_input('10'),'{purchased_on}','"2999-01-01"'))$$,'22023',null,'Fecha futura rechazada');
select throws_ok($$select public.record_purchase(jsonb_set(pg_temp.purchase_input('10'),'{items}','[]'))$$,'22023',null,'Compra vacía rechazada');
select throws_ok($$select public.record_purchase(jsonb_set(pg_temp.purchase_input('10'),'{items}',(pg_temp.purchase_input('10')->'items')||(pg_temp.purchase_input('11')->'items')))$$,'22023',null,'Producto duplicado rechazado');
select throws_ok($$select public.record_purchase(jsonb_set(pg_temp.purchase_input('10'),'{items}',(pg_temp.purchase_input('10')->'items')||jsonb_build_array(jsonb_build_object('product_id',current_setting('test.cmp.other'),'quantity',1,'unit_cost','-1'))))$$,'22023',null,'Fallo en segunda línea revierte la compra');
select is((select quantity from public.inventory_balances where product_id=current_setting('test.cmp.product')::uuid),55,'Sin entrada parcial');
select is(public.product_purchase_costs(current_setting('test.cmp.product')::uuid)->>'purchase_count','3','Sin costo parcial');
select lives_ok($$select public.record_purchase(jsonb_set(pg_temp.purchase_input('20',2),'{items}',(pg_temp.purchase_input('20',2)->'items')||jsonb_build_array(jsonb_build_object('product_id',current_setting('test.cmp.other'),'quantity',3,'unit_cost','4'))))$$,'Compra con dos productos');
select is((select quantity from public.inventory_balances where product_id=current_setting('test.cmp.other')::uuid),3,'Stock del segundo producto');
select set_config('test.cmp.sale',public.create_sale_draft(jsonb_build_object('request_id',gen_random_uuid(),'client_id',current_setting('test.cmp.client'),'products',jsonb_build_array(jsonb_build_object('product_id',current_setting('test.cmp.product'),'quantity',1))))->>'id',true);
select lives_ok($$select public.set_product_sale_price(current_setting('test.cmp.product')::uuid,'25','29')$$,'Confirma precio manual');
select lives_ok($$select public.set_product_sale_price(current_setting('test.cmp.product')::uuid,'25','29')$$,'Reintento precio confirmado');
select throws_ok($$select public.set_product_sale_price(current_setting('test.cmp.product')::uuid,'25','30')$$,'40001',null,'Rechaza sobrescribir precio cambiado');
select is(public.product_purchase_costs(current_setting('test.cmp.product')::uuid)->>'price','29','Precio manual guardado');
select is((select unit_price::text from public.sale_items where sale_id=current_setting('test.cmp.sale')::uuid),'25','Venta previa conserva precio');
select throws_ok($$update public.purchase_items set unit_cost=1$$,'42501',null,'Historial inmutable');
select throws_ok($$delete from public.purchases$$,'42501',null,'Sin borrado directo');
select set_config('request.jwt.claim.sub',current_setting('test.cmp.admin'),true);
select lives_ok($$select public.record_purchase(pg_temp.purchase_input('19'))$$,'ADMIN registra');
select set_config('request.jwt.claim.sub',current_setting('test.cmp.staff'),true);
select throws_ok($$select public.record_purchase(pg_temp.purchase_input('10'))$$,'42501',null,'STAFF no registra');
select throws_ok($$select public.product_purchase_costs(current_setting('test.cmp.product')::uuid)$$,'42501',null,'STAFF no ve costos');
select throws_ok($$select public.set_product_sale_price(current_setting('test.cmp.product')::uuid,'29','1')$$,'42501',null,'STAFF no fija precio');
select is((select count(*)::integer from public.purchases),0,'RLS oculta compras a STAFF');
select set_config('request.jwt.claim.sub',current_setting('test.cmp.client'),true);
select throws_ok($$select public.product_purchase_costs(current_setting('test.cmp.product')::uuid)$$,'42501',null,'CLIENT no ve costos');
set local role anon;
select throws_ok($$select public.product_purchase_costs(current_setting('test.cmp.product')::uuid)$$,'42501',null,'Anon sin ejecución');
reset role;
select * from finish();
rollback;
