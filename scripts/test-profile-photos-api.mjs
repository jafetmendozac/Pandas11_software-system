import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const env = JSON.parse(execFileSync('supabase', ['status', '--output', 'json'], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
}));
assert.equal(env.API_URL, 'http://127.0.0.1:55321');

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, options);
const anonymous = createClient(env.API_URL, env.ANON_KEY, options);
const users = [];
const pathFor = id => `${id}/avatar`;
const bucket = client => client.storage.from('profile-photos');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lN8AAAAASUVORK5CYII=', 'base64');
const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAABD/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/EH//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/EH//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/EH//2Q==', 'base64');

async function success(request) {
  const { data, error } = await request;
  assert.ifError(error);
  return data;
}

async function reject(request) {
  const { error } = await request;
  assert.ok(error);
}

async function createAccount() {
  const email = `profile-photo-${randomUUID()}@example.test`;
  const password = `${randomUUID()}-Aa1!`;
  const { user } = await success(admin.auth.admin.createUser({ email, password, email_confirm: true }));
  users.push(user.id);
  const client = createClient(env.API_URL, env.ANON_KEY, options);
  await success(client.auth.signInWithPassword({ email, password }));
  return client;
}

try {
  const owner = await createAccount();
  const other = await createAccount();
  const path = pathFor(users[0]);
  const download = () => bucket(owner).download(path, {}, { cache: 'no-store' });
  const upload = { upsert: true, contentType: 'image/png', cacheControl: '0' };

  await success(bucket(owner).upload(path, png, upload));
  assert.deepEqual(Buffer.from(await (await success(download())).arrayBuffer()), png);
  await reject(bucket(other).download(path));
  await reject(bucket(anonymous).download(path));
  await reject(bucket(other).upload(path, png, upload));
  await reject(bucket(owner).upload(`${users[0]}/extra`, png, upload));
  await reject(bucket(owner).upload(path, Buffer.alloc(5 * 1024 * 1024 + 1), upload));
  await reject(bucket(owner).upload(path, Buffer.from('no imagen'), { ...upload, contentType: 'text/plain' }));
  await bucket(other).remove([path]);
  assert.deepEqual(Buffer.from(await (await success(download())).arrayBuffer()), png);

  await success(bucket(owner).upload(path, jpeg, { ...upload, contentType: 'image/jpeg' }));
  assert.deepEqual(Buffer.from(await (await success(download())).arrayBuffer()), jpeg);
  await success(bucket(owner).remove([path]));
  await reject(download());

  console.log('Foto de perfil API local: alta, lectura, reemplazo, eliminación y aislamiento correctos.');
} finally {
  for (const id of users) {
    await success(bucket(admin).remove([pathFor(id)]));
    await success(admin.auth.admin.deleteUser(id));
  }
}
