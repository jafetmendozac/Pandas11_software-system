create or replace function public.search_completed_appointments_for_client(
 p_client uuid,
 p_search text default '',
 p_page integer default 1,
 p_size integer default 10
) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform private.require_sales_permission('sales.manage');
 perform private.require_work_permission('appointments.read');
 if p_client is null then raise exception 'Selecciona un cliente' using errcode='22023'; end if;

 with filtered as (
  select a.id,a.starts_at
  from public.appointments a
  join public.clients c on c.id=a.client_id
  where a.client_id=p_client
   and a.source='INTERNAL'
   and a.status='COMPLETED'
   and a.starts_at<'2100-01-01 00:00:00+00'::timestamptz
   and a.ends_at>'2000-01-01 00:00:00+00'::timestamptz
   and (coalesce(p_search,'')=''
    or position(lower(p_search) in lower(concat_ws(' ',c.first_name,c.last_name)))>0
    or exists (
     select 1
     from public.appointment_items i
     join public.pets pet on pet.id=i.pet_id
     where i.appointment_id=a.id
      and position(lower(p_search) in lower(pet.name))>0
    ))
 ), page as (
  select id,starts_at from filtered
  order by starts_at,id
  limit greatest(1,least(coalesce(p_size,10),100))
  offset (greatest(1,coalesce(p_page,1))-1)*greatest(1,least(coalesce(p_size,10),100))
 )
 select jsonb_build_object(
  'rows',coalesce((select jsonb_agg(private.appointment_json(id) order by starts_at,id) from page),'[]'::jsonb),
  'total',(select count(*) from filtered)
 ) into result;

 return result;
end $$;

revoke all on function public.search_completed_appointments_for_client(uuid,text,integer,integer) from public,anon;
grant execute on function public.search_completed_appointments_for_client(uuid,text,integer,integer) to authenticated;