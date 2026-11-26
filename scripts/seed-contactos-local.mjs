// Variantes ficticias de recordatorio y seguimiento para /por-contactar. Solo Supabase local.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { Temporal } from 'temporal-polyfill';

const dbUrl = 'postgresql://postgres:postgres@127.0.0.1:55322/postgres';
const id = n => `d0400000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const datedId = (kind, date) => {
  const hex = createHash('sha256').update(`pandas11-contactos-v1:${kind}:${date}`).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
};
const literal = value => `'${String(value).replaceAll("'", "''")}'`;
const sql = statement => execFileSync('psql', [dbUrl, '-X', '-At', '-v', 'ON_ERROR_STOP=1'], {
  input: statement, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
}).trim();
const result = async request => {
  const response = await request;
  if (response.error) throw new Error(response.error.message);
  return response.data;
};
const timestamp = (date, time) => Temporal.PlainDateTime.from(`${date}T${time}`)
  .toZonedDateTime('America/Lima').toInstant().toString();

async function main() {
  const env = JSON.parse(execFileSync('supabase', ['status', '--output', 'json'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }));
  assert.equal(env.API_URL, 'http://127.0.0.1:55321', 'Solo Supabase local 55321');
  assert.equal(env.DB_URL, dbUrl, 'Solo PostgreSQL local 55322');
  assert.equal(sql("select count(*) from supabase_migrations.schema_migrations where version='20261029130000'"), '1',
    'Falta la migración local de contactos. Ejecutar supabase migration up --local.');
  const root = createClient(env.API_URL, env.SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const users = await result(root.auth.admin.listUsers({ page: 1, perPage: 100 }));
  const owner = users.users.find(user => user.email === 'demo.fases.owner@example.test');
  assert.equal(owner?.app_metadata.local_demo_seed, 'pandas11-phases-0-4-v1',
    'Falta la cuenta ficticia OWNER del seed base. Ejecutar npm run seed:local.');

  const today = Temporal.Now.zonedDateTimeISO('America/Lima').toPlainDate();
  const tomorrow = today.add({ days: 1 }).toString();
  const historic = today.subtract({ days: 35 }).toString();
  const boundary = today.subtract({ days: 30 }).toString();
  const older = today.subtract({ days: 42 }).toString();
  const reminder = datedId('reminder', tomorrow);
  const reminderItem = datedId('reminder-item', tomorrow);
  const reminderStaff = datedId('reminder-staff', tomorrow);
  const followup = id(913);
  const cases = [
    { client: id(901), pet: id(902), appointment: reminder, item: reminderItem, staff: reminderStaff,
      first: 'Caso', last: 'Recordatorio', petName: 'Nube', status: 'CONFIRMED',
      date: tomorrow, start: '10:00', end: '10:30', marker: `[pandas11-contactos-v1:recordatorio:${tomorrow}]` },
    { client: id(921), pet: id(922), appointment: datedId('reminder-whatsapp', tomorrow),
      item: datedId('reminder-whatsapp-item', tomorrow), staff: datedId('reminder-whatsapp-staff', tomorrow),
      first: 'Caso', last: 'WhatsApp', petName: 'Coco', status: 'CONFIRMED', whatsapp: true, consent: id(923),
      date: tomorrow, start: '11:00', end: '11:30', marker: `[pandas11-contactos-v1:whatsapp:${tomorrow}]` },
    { client: id(931), pet: id(932), appointment: datedId('reminder-no-answer', tomorrow),
      item: datedId('reminder-no-answer-item', tomorrow), staff: datedId('reminder-no-answer-staff', tomorrow),
      first: 'Caso', last: 'Sin respuesta', petName: 'Mora', status: 'CONFIRMED', attempted: true,
      date: tomorrow, start: '12:00', end: '12:30', marker: `[pandas11-contactos-v1:sin-respuesta:${tomorrow}]` },
    { client: id(911), pet: id(912), appointment: followup, item: id(914), staff: id(915),
      first: 'Caso', last: 'Seguimiento', petName: 'Sol', status: 'COMPLETED',
      date: historic, start: '10:00', end: '10:30', marker: '[pandas11-contactos-v1:seguimiento]' },
    { client: id(941), pet: id(942), appointment: id(943), item: id(944), staff: id(945),
      first: 'Caso', last: 'Treinta días', petName: 'Lila', status: 'COMPLETED',
      date: boundary, start: '10:00', end: '10:30', marker: '[pandas11-contactos-v1:treinta-dias]' },
    { client: id(951), pet: id(952), appointment: id(953), item: id(954), staff: id(955),
      first: 'Caso', last: 'Retorno WhatsApp', petName: 'Milo', status: 'COMPLETED',
      whatsapp: true, consent: id(956), date: older, start: '10:00', end: '10:30',
      marker: '[pandas11-contactos-v1:retorno-whatsapp]' },
  ];
  const statements = ['begin;', 'select pg_advisory_xact_lock(930053);'];
  for (const entry of cases) {
    const start = timestamp(entry.date, entry.start);
    const end = timestamp(entry.date, entry.end);
    statements.push(`do $$ begin
      if exists(select 1 from public.clients where id=${literal(entry.client)}::uuid
        and (first_name<>${literal(entry.first)} or last_name<>${literal(entry.last)} or deleted_at is not null))
        or exists(select 1 from public.pets where id=${literal(entry.pet)}::uuid
        and (client_id<>${literal(entry.client)}::uuid or name<>${literal(entry.petName)}))
        or exists(select 1 from public.appointments where id=${literal(entry.appointment)}::uuid
        and (client_id<>${literal(entry.client)}::uuid or client_notes<>${literal(entry.marker)}))
        or exists(select 1 from public.appointment_items where id=${literal(entry.item)}::uuid
        and appointment_id<>${literal(entry.appointment)}::uuid)
        or exists(select 1 from public.appointment_item_staff where id=${literal(entry.staff)}::uuid
        and item_id<>${literal(entry.item)}::uuid)
        ${entry.consent ? `or exists(select 1 from public.client_contact_consents where id=${literal(entry.consent)}::uuid
          and client_id<>${literal(entry.client)}::uuid)` : ''}
        ${entry.attempted ? `or exists(select 1 from public.contact_attempts
          where request_id=${literal(datedId('no-answer-request', tomorrow))}::uuid
          and appointment_id<>${literal(entry.appointment)}::uuid)` : ''} then
        raise exception 'UUID de seed de contactos ocupado por otro registro';
      end if;
    end $$;`);
    statements.push(`insert into public.clients(id,first_name,last_name,phone,whatsapp,whatsapp_opt_in)
      values(${literal(entry.client)}::uuid,${literal(entry.first)},${literal(entry.last)},'000000000',
        ${entry.whatsapp ? "'0000000000'" : 'null'},${entry.whatsapp ? 'true' : 'false'})
      on conflict(id) do nothing;`);
    statements.push(`insert into public.pets(id,client_id,name)
      values(${literal(entry.pet)}::uuid,${literal(entry.client)}::uuid,${literal(entry.petName)})
      on conflict(id) do nothing;`);
    statements.push(`insert into public.appointments(id,client_id,starts_at,ends_at,status,total_price,created_by,client_notes)
      values(${literal(entry.appointment)}::uuid,${literal(entry.client)}::uuid,${literal(start)}::timestamptz,
        ${literal(end)}::timestamptz,${literal(entry.status)}::public.appointment_status,30.00,
        ${literal(owner.id)}::uuid,${literal(entry.marker)}) on conflict(id) do nothing;`);
    statements.push(`insert into public.appointment_items(id,appointment_id,pet_id,client_id,service_id,
        service_name_snapshot,price,duration_minutes,requires_specialist_snapshot)
      values(${literal(entry.item)}::uuid,${literal(entry.appointment)}::uuid,${literal(entry.pet)}::uuid,
        ${literal(entry.client)}::uuid,${literal(id(305))}::uuid,'Baño estético',30.00,30,false)
      on conflict(id) do nothing;`);
    statements.push(`insert into public.appointment_item_staff(id,item_id,employee_id,stage,starts_at,ends_at)
      values(${literal(entry.staff)}::uuid,${literal(entry.item)}::uuid,${literal(id(501))}::uuid,
        'SERVICE',${literal(start)}::timestamptz,${literal(end)}::timestamptz)
      on conflict(id) do nothing;`);
    if (entry.consent) {
      statements.push(`insert into public.client_contact_consents(id,client_id,granted,source,recorded_by)
        values(${literal(entry.consent)}::uuid,${literal(entry.client)}::uuid,true,'WRITTEN',${literal(owner.id)}::uuid)
        on conflict(id) do nothing;`);
    }
    if (entry.attempted) {
      statements.push(`insert into public.contact_attempts(client_id,kind,appointment_id,channel,result,note,request_id,recorded_by)
        values(${literal(entry.client)}::uuid,'APPOINTMENT_REMINDER',${literal(entry.appointment)}::uuid,
          'PHONE','NO_ANSWER','Intento ficticio sin respuesta.',
          ${literal(datedId('no-answer-request', tomorrow))}::uuid,${literal(owner.id)}::uuid)
        on conflict(request_id) do nothing;`);
    }
  }
  statements.push('commit;');
  sql(statements.join('\n'));

  const api = createClient(env.API_URL, env.ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await result(api.auth.signInWithPassword({ email: 'demo.fases.owner@example.test', password: 'Pandas11-Demo-2026!' }));
  const queue = await result(api.rpc('contact_queue', { p_kind: null, p_search: 'Caso', p_page: 1, p_size: 100 }));
  for (const entry of cases) {
    const visible = queue.rows.find(row => row.appointment_id === entry.appointment);
    if (visible) {
      if (entry.attempted) assert.equal(visible.attempted, true, 'El intento sin respuesta debe quedar visible');
    } else {
      const closed = sql(`select exists(select 1 from public.contact_attempts where appointment_id=${literal(entry.appointment)}::uuid
        and result in ('CONTACTED','SKIPPED'))`);
      assert.equal(closed, 't', `No aparece ${entry.last} en Por contactar`);
    }
  }
  console.log(`Seed de contactos local listo para ${today}: ${cases.length} variantes de recordatorio y seguimiento.`);
  console.log(`Pendientes visibles: ${queue.rows.filter(row => cases.some(entry => entry.appointment === row.appointment_id)).length} de ${cases.length}; los ya contactados no reaparecen.`);
  console.log('Entrar con demo.fases.owner@example.test y abrir /por-contactar. Números ficticios: no llamar ni enviar WhatsApp.');
}

main().catch(error => {
  const diagnostic = error.stderr?.toString().trim().split('\n').filter(line => /ERROR:|DETAIL:|HINT:/.test(line)).join('\n');
  console.error(`Seed de contactos interrumpido: ${diagnostic || error.message}`);
  console.error('Solo se usan fixtures locales; no se hizo reset ni se modificó una base remota.');
  process.exitCode = 1;
});
