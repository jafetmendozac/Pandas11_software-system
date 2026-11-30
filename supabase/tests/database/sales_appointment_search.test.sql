begin;
select no_plan();
select set_config('test.sales_appointment_search.owner',gen_random_uuid()::text,true);
select set_config('test.sales_appointment_search.admin',gen_random_uuid()::text,true);
select set_config('test.sales_appointment_search.staff',gen_random_uuid()::text,true);
select set_config('test.sales_appointment_search.target',gen_random_uuid()::text,true);
insert into auth.users(id,email,raw_user_meta_data)
values(current_setting('test.sales_appointment_search.owner')::uuid,
 'sales-appointment-search-'||current_setting('test.sales_appointment_search.owner')||'@example.test','{}'),
 (current_setting('test.sales_appointment_search.admin')::uuid,
 'sales-appointment-search-'||current_setting('test.sales_appointment_search.admin')||'@example.test','{}'),
 (current_setting('test.sales_appointment_search.staff')::uuid,
 'sales-appointment-search-'||current_setting('test.sales_appointment_search.staff')||'@example.test','{}');
insert into public.user_roles(user_id,role_id)
select current_setting('test.sales_appointment_search.owner')::uuid,id
from public.roles where code='OWNER';
insert into public.user_roles(user_id,role_id)
select current_setting('test.sales_appointment_search.admin')::uuid,id
from public.roles where code='ADMIN';
insert into public.user_roles(user_id,role_id)
select current_setting('test.sales_appointment_search.staff')::uuid,id
from public.roles where code='STAFF';
insert into public.clients(id,first_name,last_name)
values(current_setting('test.sales_appointment_search.target')::uuid,'Cliente','Objetivo');

create temporary table sales_appointment_search_others(seq integer primary key,id uuid not null) on commit drop;
insert into sales_appointment_search_others(seq,id)
select n,gen_random_uuid() from generate_series(1,11) n;
insert into public.clients(id,first_name)
select id,'Otro cliente '||seq from sales_appointment_search_others;
insert into public.appointments(id,client_id,starts_at,ends_at,status,total_price,created_by)
select gen_random_uuid(),id,
 '2030-01-01 10:00:00+00'::timestamptz+seq*interval '1 hour',
 '2030-01-01 11:00:00+00'::timestamptz+seq*interval '1 hour',
 'COMPLETED',0,current_setting('test.sales_appointment_search.owner')::uuid
from sales_appointment_search_others;
insert into public.appointments(id,client_id,starts_at,ends_at,status,total_price,created_by)
select gen_random_uuid(),current_setting('test.sales_appointment_search.target')::uuid,
 '2030-02-01 10:00:00+00'::timestamptz+n*interval '1 day',
 '2030-02-01 11:00:00+00'::timestamptz+n*interval '1 day',
 'COMPLETED',0,current_setting('test.sales_appointment_search.owner')::uuid
from generate_series(1,12) n;

select set_config('request.jwt.claim.sub',current_setting('test.sales_appointment_search.owner'),true);
set local role authenticated;
select is((
 select count(*)::integer
 from jsonb_array_elements(public.search_appointments(
  '2000-01-01 00:00:00+00','2100-01-01 00:00:00+00',1,10,null,'COMPLETED','')->'rows') row
 where row->>'client_id'=current_setting('test.sales_appointment_search.target')
),0,'La página global anterior no alcanza la cita del cliente objetivo');
select is((public.search_completed_appointments_for_client(current_setting('test.sales_appointment_search.target')::uuid)->>'total')::integer,
 12,'El total se calcula después de filtrar por cliente');
select is(jsonb_array_length(public.search_completed_appointments_for_client(current_setting('test.sales_appointment_search.target')::uuid)->'rows'),
 10,'La primera página contiene diez citas del cliente objetivo');
select is((select count(*)::integer
 from jsonb_array_elements(public.search_completed_appointments_for_client(current_setting('test.sales_appointment_search.target')::uuid)->'rows') row
 where row->>'client_id'=current_setting('test.sales_appointment_search.target')),
 10,'La página no mezcla citas de otros clientes');
select is(jsonb_array_length(public.search_completed_appointments_for_client(current_setting('test.sales_appointment_search.target')::uuid,'',2,10)->'rows'),
 2,'La segunda página conserva la paginación del cliente');
select throws_ok($$select public.search_completed_appointments_for_client(null)$$,
 '22023',null,'La búsqueda exige un cliente');
reset role;
select set_config('request.jwt.claim.sub',current_setting('test.sales_appointment_search.admin'),true);
set local role authenticated;
select is((public.search_completed_appointments_for_client(current_setting('test.sales_appointment_search.target')::uuid)->>'total')::integer,
 12,'ADMIN con appointments.read y sales.manage puede consultar');
reset role;
select set_config('request.jwt.claim.sub',current_setting('test.sales_appointment_search.staff'),true);
set local role authenticated;
select throws_ok($$select public.search_completed_appointments_for_client(current_setting('test.sales_appointment_search.target')::uuid)$$,
 '42501',null,'STAFF con appointments.read pero sin sales.manage no accede');
reset role;
set local role anon;
select throws_ok($$select public.search_completed_appointments_for_client(current_setting('test.sales_appointment_search.target')::uuid)$$,
 '42501',null,'Anon no tiene acceso a la RPC');
reset role;
select * from finish();
rollback;