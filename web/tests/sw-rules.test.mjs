// Checks what the built service worker (dist/sw.js) caches: public data only, never admin data.
// Run: npm test  (builds first)
import fs from 'node:fs'; import vm from 'node:vm';
const src = fs.readFileSync(process.argv[2], 'utf8');
const handlers = {};
const self = { addEventListener: (t, f) => (handlers[t] = f), location: { origin: 'https://sinergy.app' }, clients: { claim() {} } };
vm.runInNewContext(src, { self, caches: { match: async () => null, open: async () => ({}) }, fetch: () => Promise.reject(new Error('offline')), URL, atob, setTimeout, console, Promise, JSON });
const jwt = (role) => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.sig';
const SB = 'https://syqefedzojrjngrrhynp.supabase.co';
function handled(url, { method = 'GET', auth, mode = 'cors' } = {}) {
  let used = false;
  handlers.fetch({ request: { url, method, mode, headers: new Map(auth ? [['authorization', 'Bearer ' + auth]] : []) }, respondWith: () => (used = true), waitUntil() {} });
  return used;
}
let pass = 0, fail = 0;
const t = (name, got, want) => { const ok = got === want; ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', name); };
t('anon read of public view is cached', handled(SB + '/rest/v1/public_project_summary?select=*', { auth: jwt('anon') }), true);
t('publishable-key read of public view is cached', handled(SB + '/rest/v1/public_transactions?select=*', { auth: 'sb_publishable_abc' }), true);
t('anon read of settings is cached', handled(SB + '/rest/v1/settings?select=*', { auth: jwt('anon') }), true);
t('signed-in admin read of public view is NOT cached', handled(SB + '/rest/v1/public_project_summary?select=*', { auth: jwt('authenticated') }), false);
t('admin table (transactions) is NOT cached even for anon', handled(SB + '/rest/v1/transactions?select=*', { auth: jwt('anon') }), false);
t('complaints table is NOT cached', handled(SB + '/rest/v1/complaints?select=*', { auth: jwt('authenticated') }), false);
t('RPC (POST) is NOT cached', handled(SB + '/rest/v1/rpc/submit_complaint', { method: 'POST', auth: jwt('anon') }), false);
t('RPC via GET is NOT cached', handled(SB + '/rest/v1/rpc/complaint_status?p_ref=X', { auth: jwt('anon') }), false);
t('auth endpoint is NOT cached', handled(SB + '/auth/v1/user', { auth: jwt('authenticated') }), false);
t('signed private file link is NOT cached', handled(SB + '/storage/v1/object/sign/bukti/x.pdf?token=abc'), false);
t('public image is cached', handled(SB + '/storage/v1/object/public/awam/qr.png'), true);
t('malformed token is NOT cached', handled(SB + '/rest/v1/public_documents', { auth: 'eyJnotajwt' }), false);
t('own built files are served from cache', handled('https://sinergy.app/assets/index-abc.js'), true);
t('page navigation handled (offline shell)', handled('https://sinergy.app/', { mode: 'navigate' }), true);
t('other sites are left alone', handled('https://graph.facebook.com/x'), false);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
