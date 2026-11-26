begin;
select set_config('test.owner',gen_random_uuid()::text,true);
select set_config('test.staff',gen_random_uuid()::text,true);
select set_config('test.client',gen_random_uuid()::text,true);
select set_config('test.pet',gen_random_uuid()::text,true);
select set_config('test.pet2',gen_random_uuid()::text,true);
select set_config('test.employee',gen_random_uuid()::text,true);
select set_config('test.service',gen_random_uuid()::text,true);
select set_config('test.addon',gen_random_uuid()::text,true);
insert into auth.users(id,email,raw_user_meta_data) values(current_setting('test.owner')::uuid,'test-'||current_setting('test.owner')||'@example.test','{}'),(current_setting('test.staff')::uuid,'test-'||current_setting('test.staff')||'@example.test','{}');
insert into public.user_roles select current_setting('test.owner')::uuid,id from public.roles where code='OWNER';
insert into public.user_roles select current_setting('test.staff')::uuid,id from public.roles where code='STAFF';
insert into public.clients(id,first_name) values(current_setting('test.client')::uuid,'Fixture agenda');
insert into public.pets(id,client_id,name,pet_size) values
 (current_setting('test.pet')::uuid,current_setting('test.client')::uuid,'Fixture perro','TOY'),
 (current_setting('test.pet2')::uuid,current_setting('test.client')::uuid,'Fixture perro 2','TOY');
insert into public.employees(id,profile_id,skill_level) values(current_setting('test.employee')::uuid,current_setting('test.owner')::uuid,'ALL_SERVICES');
insert into public.employee_schedules(employee_id,weekday,start_time,end_time) values(current_setting('test.employee')::uuid,3,'07:00','19:00');
insert into public.services(id,name,base_price,base_duration_minutes,requires_specialist) values(current_setting('test.service')::uuid,'Fixture baño/corte',100.10,120,true);
insert into public.services(id,name,base_price,base_duration_minutes,kind) values(current_setting('test.addon')::uuid,'Fixture adicional',5,15,'ADD_ON');
insert into public.service_addon_allowed(addon_id,main_id) values(current_setting('test.addon')::uuid,current_setting('test.service')::uuid);
select set_config('test.payload',jsonb_build_object('client_id',current_setting('test.client'),'items',jsonb_build_array(jsonb_build_object('pet_id',current_setting('test.pet'),'service_id',current_setting('test.service'),'stages',jsonb_build_array(
 jsonb_build_object('employee_id',current_setting('test.employee'),'stage','BATH','starts_local','2030-07-31T17:00','ends_local','2030-07-31T18:00'),
 jsonb_build_object('employee_id',current_setting('test.employee'),'stage','CUT','starts_local','2030-07-31T18:00','ends_local','2030-07-31T19:00')))))::text,true);
select set_config('request.jwt.claim.sub',current_setting('test.owner'),true);
set local role authenticated;
select set_config('test.appointment',(public.save_internal_appointment(current_setting('test.payload')::jsonb)->>'id'),true);

do $$
declare created jsonb; count_before integer;
begin
 created:=public.create_internal_appointment_with_planned_end(jsonb_build_object('client_id',current_setting('test.client'),'items',jsonb_build_array(jsonb_build_object('pet_id',current_setting('test.pet2'),'service_id',current_setting('test.service'),'price','125.55','planned_duration_minutes',30,'stages',jsonb_build_array(jsonb_build_object('employee_id',current_setting('test.employee'),'stage','SERVICE','starts_local','2030-07-31T08:00','ends_local','2030-07-31T08:30'))))),'2030-07-31T08:30');
 if (created->'items'->0->>'price')::numeric <> 125.55 or (created->>'total_price')::numeric <> 125.55 then raise exception 'Edited fixed service price was not saved in item and total'; end if;
 created:=public.save_internal_appointment(jsonb_build_object('client_id',current_setting('test.client'),'items',jsonb_build_array(jsonb_build_object('id',created->'items'->0->>'id','pet_id',current_setting('test.pet2'),'service_id',current_setting('test.service'),'planned_duration_minutes',45,'stages',jsonb_build_array(jsonb_build_object('employee_id',current_setting('test.employee'),'stage','SERVICE','starts_local','2030-07-31T08:10','ends_local','2030-07-31T08:55'))))), (created->>'id')::uuid, (created->>'version')::integer);
 if (created->>'starts_at')::timestamptz <> '2030-07-31 13:10+00'::timestamptz or (created->>'ends_at')::timestamptz <> '2030-07-31 13:55+00'::timestamptz or (created->'items'->0->>'planned_duration_minutes')::integer <> 45 or (created->'items'->0->>'duration_minutes')::integer <> 120 or (created->'items'->0->>'price')::numeric <> 125.55 then raise exception 'Start/end update changed quote or failed to save planned duration'; end if;
 begin
  perform public.create_internal_appointment_with_planned_end(jsonb_build_object('client_id',current_setting('test.client'),'items',jsonb_build_array(jsonb_build_object('pet_id',current_setting('test.pet2'),'service_id','d0400000-0000-4000-8000-000000000319','price','6.00','planned_duration_minutes',10,'stages',jsonb_build_array(jsonb_build_object('employee_id',current_setting('test.employee'),'stage','SERVICE','starts_local','2030-07-31T09:00','ends_local','2030-07-31T09:10'))))),'2030-07-31T09:10');
  raise exception 'Expected fixed nail price rejection';
 exception when sqlstate '22023' then
  if sqlerrm <> 'Corte de uñas conserva su precio fijo' then raise; end if;
 end;
 created:=public.create_internal_appointment_with_planned_end(jsonb_build_object('client_id',current_setting('test.client'),'items',jsonb_build_array(jsonb_build_object('pet_id',current_setting('test.pet2'),'service_id',current_setting('test.service'),'planned_duration_minutes',60,'stages',jsonb_build_array(jsonb_build_object('employee_id',current_setting('test.employee'),'stage','SERVICE','starts_local','2030-07-31T15:30','ends_local','2030-07-31T16:30'))))),'2030-07-31T16:30');
 if (created->>'ends_at')::timestamptz <> '2030-07-31 21:30+00'::timestamptz then raise exception 'Chosen end was not saved'; end if;
 if (created->'items'->0->>'duration_minutes')::integer <> 120 or (created->'items'->0->>'planned_duration_minutes')::integer <> 60 then raise exception 'Quote or planned duration changed incorrectly'; end if;
 created:=public.create_internal_appointment_with_planned_end(jsonb_build_object('client_id',current_setting('test.client'),'items',jsonb_build_array(
  jsonb_build_object('pet_id',current_setting('test.pet2'),'service_id',current_setting('test.service'),'planned_duration_minutes',5,'stages',jsonb_build_array(
   jsonb_build_object('employee_id',current_setting('test.employee'),'stage','SERVICE','starts_local','2030-07-31T12:00','ends_local','2030-07-31T12:05'))),
  jsonb_build_object('pet_id',current_setting('test.pet2'),'service_id',current_setting('test.addon'),'planned_duration_minutes',5,'stages',jsonb_build_array(
   jsonb_build_object('employee_id',current_setting('test.employee'),'stage','SERVICE','starts_local','2030-07-31T12:05','ends_local','2030-07-31T12:10'))))),'2030-07-31T12:10');
 if (created->>'ends_at')::timestamptz <> '2030-07-31 17:10+00'::timestamptz
  or (select count(*) from jsonb_array_elements(created->'items') i where (i->>'planned_duration_minutes')::integer=5)<>2
 then raise exception 'Multiple adjusted services did not respect chosen end'; end if;
 select count(*) into count_before from public.appointments where client_id=current_setting('test.client')::uuid;
 begin
  perform public.create_internal_appointment_with_planned_end(jsonb_build_object('client_id',current_setting('test.client'),'items',jsonb_build_array(jsonb_build_object('pet_id',current_setting('test.pet2'),'service_id',current_setting('test.service'),'planned_duration_minutes',150,'stages',jsonb_build_array(jsonb_build_object('employee_id',current_setting('test.employee'),'stage','SERVICE','starts_local','2030-07-31T13:30','ends_local','2030-07-31T16:00'))))),'2030-07-31T16:00');
  raise exception 'Expected conflict';
 exception when exclusion_violation then null; end;
 if (select count(*) from public.appointments where client_id=current_setting('test.client')::uuid) <> count_before then raise exception 'Rejected create left a reservation'; end if;
end $$;
rollback;
