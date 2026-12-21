// SINERGY PIBG - tests for the aduan-alert Edge Function logic, with a fake fetch.
// Needs Node 22.18+ / 23.6+ (runs the .ts file directly by stripping types).
// Run from the supabase/tests folder:  npm run test:alerts

import { formatDeadline, readEnv, runAlerts, safeEqual, sendTest, templateParams } from '../functions/aduan-alert/core.ts';

let pass = 0, fail = 0;
async function ok(name, fn) {
  try { const r = await fn(); if (r === false) throw new Error('assertion false'); pass++; console.log('  ok  ', name); }
  catch (e) { fail++; console.log('  FAIL', name, '->', e.message); }
}
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };

const baseEnv = {
  SUPABASE_URL: 'https://abc.supabase.co/', SUPABASE_SERVICE_ROLE_KEY: 'eyJservice',
  WHATSAPP_TOKEN: 'EAAtoken', WHATSAPP_PHONE_NUMBER_ID: '1234567890', ADMIN_URL: 'https://pibg.example/#admin/aduan',
};
const alerts = [
  { alert_id: 'a1', complaint_id: 'c1', ref_code: 'ADN-AAAAAA', category: 'keselamatan', priority: null, kind: 'segera',
    due_at: '2026-12-21T07:15:00Z', phones: ['60123456789', '60198765432'] },
  { alert_id: 'a2', complaint_id: 'c2', ref_code: 'ADN-BBBBBB', category: 'asrama', priority: 'merah', kind: 'lewat',
    due_at: null, phones: ['60175550000'] },
];

// Fake Supabase + Graph API. failTo: numbers the Graph API rejects.
function fakeFetch({ failTo = [] } = {}) {
  const calls = [];
  const f = async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url, headers: init.headers, body });
    if (url.endsWith('/rpc/claim_aduan_alerts')) return new Response(JSON.stringify(alerts), { status: 200 });
    if (url.endsWith('/rpc/finish_aduan_alert')) return new Response(null, { status: 204 });
    if (url.startsWith('https://graph.facebook.com/')) {
      if (failTo.includes(body.to)) return new Response(JSON.stringify({ error: { code: 131026, message: `Message undeliverable to ${body.to}` } }), { status: 400 });
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.x' }] }), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  };
  f.calls = calls;
  return f;
}

console.log('# aduan-alert core');
await ok('deadline shown in Malaysia time', () => eq(formatDeadline('2026-12-21T07:15:00Z'), '21/12/2026, 3:15 PTG'));
await ok('morning deadline uses PG', () => eq(formatDeadline('2026-12-21T01:05:00Z'), '21/12/2026, 9:05 PG'));
await ok('missing deadline', () => eq(formatDeadline(null), 'belum ditetapkan'));
await ok('template has 5 params and nothing from the complaint text', () => {
  const env = readEnv((k) => baseEnv[k]);
  eq(templateParams(alerts[0], env), ['ADN-AAAAAA', 'SEGERA, belum disaring', 'Keselamatan', '21/12/2026, 3:15 PTG', 'https://pibg.example/#admin/aduan']);
});
await ok('safeEqual', () => safeEqual('Bearer abc', 'Bearer abc') && !safeEqual('Bearer abd', 'Bearer abc') && !safeEqual('', 'x'));
await ok('readEnv requires Supabase settings', () => {
  try { readEnv(() => undefined); } catch { return true; }
  return false;
});

await ok('sends one template per recipient and records results', async () => {
  const f = fakeFetch();
  const r = await runAlerts(f, readEnv((k) => baseEnv[k]));
  eq(r, { claimed: 2, sent: 3, failed: 0, dryRun: false });
  const graph = f.calls.filter((c) => c.url.includes('graph.facebook.com'));
  eq(graph.length, 3);
  eq(graph[0].url, 'https://graph.facebook.com/v23.0/1234567890/messages');
  eq(graph[0].headers.Authorization, 'Bearer EAAtoken');
  eq(graph[0].body.type, 'template');
  eq(graph[0].body.template.name, 'aduan_makluman');
  eq(graph[0].body.template.language.code, 'ms');
  const finish = f.calls.filter((c) => c.url.endsWith('/finish_aduan_alert')).map((c) => c.body);
  eq(finish, [
    { p_alert_id: 'a1', p_sent: 2, p_failed: 0, p_error: null, p_dry_run: false },
    { p_alert_id: 'a2', p_sent: 1, p_failed: 0, p_error: null, p_dry_run: false },
  ]);
  eq(f.calls[0].url, 'https://abc.supabase.co/rest/v1/rpc/claim_aduan_alerts');
  eq(f.calls[0].headers.apikey, 'eyJservice');
});

await ok('a failed recipient is counted; error never contains the number', async () => {
  const f = fakeFetch({ failTo: ['60198765432'] });
  const r = await runAlerts(f, readEnv((k) => baseEnv[k]));
  eq(r.failed, 1);
  const fin = f.calls.find((c) => c.url.endsWith('/finish_aduan_alert')).body;
  eq([fin.p_sent, fin.p_failed], [1, 1]);
  if (!fin.p_error.includes('131026') || fin.p_error.includes('60198765432')) throw new Error(fin.p_error);
});

await ok('no token -> dry run: nothing sent, alerts logged as test', async () => {
  const f = fakeFetch();
  const r = await runAlerts(f, readEnv((k) => (k === 'WHATSAPP_TOKEN' ? undefined : baseEnv[k])));
  eq(r.dryRun, true);
  eq(f.calls.filter((c) => c.url.includes('graph.facebook.com')).length, 0);
  eq(f.calls.filter((c) => c.url.endsWith('/finish_aduan_alert')).every((c) => c.body.p_dry_run), true);
});

await ok('new sb_secret_ key is not sent as a Bearer token', async () => {
  const f = fakeFetch();
  await runAlerts(f, readEnv((k) => (k === 'SUPABASE_SERVICE_ROLE_KEY' ? 'sb_secret_xyz' : baseEnv[k])));
  eq([f.calls[0].headers.apikey, f.calls[0].headers.Authorization], ['sb_secret_xyz', undefined]);
});

await ok('test message: normalises 0... number, uses sample ref', async () => {
  const f = fakeFetch();
  eq(await sendTest(f, readEnv((k) => baseEnv[k]), '012-345 6789'), null);
  eq(f.calls[0].body.to, '60123456789');
  eq(f.calls[0].body.template.components[0].parameters[0].text, 'ADN-UJIAN');
  eq(await sendTest(f, readEnv((k) => baseEnv[k]), '123'), 'Nombor ujian tidak sah');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
