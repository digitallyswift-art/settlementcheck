/**
 * Cockpit access and paused-message rules. Runs in `npm run test:evals`. No network or database.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { canCallCockpitApi, canOpenCockpitPage, resolveCockpitRole } from '@/lib/security/cockpit-access';
import { COCKPIT_BUCKETS, bucketHrefFor } from '@/lib/cockpit/segments/registry';
import { claimHandshakes, emitHandshake } from '@/lib/cockpit/handshakes';
import { isHandshakeRetired } from '@/lib/cockpit/handshakes/contracts';

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean) {
  if (ok) passed += 1;
  else {
    failed += 1;
    console.error(`  FAIL  ${name}`);
  }
}

function files(dir: string, name: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(full, name);
    return entry.name === name ? [full] : [];
  });
}

async function main() {
  // Roles
  const lists = { adminEmails: 'owner@example.com', viewerEmails: '"Friend@Example.com", other@example.com' };
  const role = (email: string, emailVerified = true) => resolveCockpitRole({ email, emailVerified, ...lists });
  check('owner is admin', role('Owner@example.com') === 'admin');
  check('invited friend is viewer, whatever the capitals', role('friend@example.com') === 'viewer');
  check('unverified invited address gets nothing', role('friend@example.com', false) === null);
  check('unverified owner address gets nothing', role('owner@example.com', false) === null);
  check('stranger gets nothing', role('stranger@example.com') === null);
  check('no viewers unless listed', resolveCockpitRole({ email: 'friend@example.com', emailVerified: true }) === null);
  check(
    'someone on both lists is admin',
    resolveCockpitRole({ email: 'a@b.c', emailVerified: true, adminEmails: 'a@b.c', viewerEmails: 'a@b.c' }) === 'admin',
  );

  // Pages
  for (const page of ['/cockpit/', '/cockpit', '/cockpit/seo/', '/cockpit/map/', '/cockpit/leads/workflow/']) {
    check(`viewer opens ${page}`, canOpenCockpitPage('viewer', page));
  }
  for (const page of [
    '/cockpit/leads/', '/cockpit/leads/unmatched/', '/cockpit/leads/1b2c/', '/cockpit/crm/', '/cockpit/crm/firms/1/',
    '/cockpit/firms/', '/cockpit/outreach/', '/cockpit/outreach/prospects/1/', '/cockpit/something-new/', '/cockpit/seoleads/',
  ]) {
    check(`viewer is kept out of ${page}`, !canOpenCockpitPage('viewer', page));
  }
  check('signed-out visitor opens nothing', !canOpenCockpitPage(null, '/cockpit/'));
  for (const bucket of COCKPIT_BUCKETS) {
    check(`viewer's ${bucket.id} link leads somewhere allowed`, canOpenCockpitPage('viewer', bucketHrefFor(bucket, 'viewer')));
  }

  // Every endpoint on disk: viewers never write, and never reach records
  const apiRoot = 'app/api/cockpit';
  const pageGuard = /verifyAdminRequest\(|verifyCockpitReader\(/;
  for (const file of files(apiRoot, 'route.ts')) {
    const src = readFileSync(file, 'utf8');
    const url = `/${path.dirname(file).split(path.sep).join('/').replace(/^app\//, '')}/`.replace(/\[\w+\]/g, 'abc-1');
    const handlers = src.split(/export async function (?=(?:GET|POST|PATCH|PUT|DELETE)\()/).slice(1);
    check(`${url} exports a handler`, handlers.length > 0);
    for (const handler of handlers) {
      const method = handler.slice(0, handler.indexOf('('));
      check(`${method} ${url} checks access itself`, pageGuard.test(handler));
      const viewerMay = canCallCockpitApi('viewer', method, url);
      if (method !== 'GET') check(`viewer cannot ${method} ${url}`, !viewerMay && !handler.includes('verifyCockpitReader('));
      if (/\/(leads|firms|outreach)\//.test(url)) check(`viewer cannot read ${url}`, !viewerMay);
      check(`${method} ${url}: route and policy agree`, viewerMay === handler.includes('verifyCockpitReader('));
    }
  }
  check('viewer cannot force a recalculation', !canCallCockpitApi('viewer', 'GET', '/api/cockpit/conversion-packages/', new URLSearchParams('refresh=true')));
  check('viewer cannot approve SEO changes', !canCallCockpitApi('viewer', 'POST', '/api/portal/seo-actions/'));

  // A page that reads the database on the server must check access itself
  for (const file of files('app/cockpit', 'page.tsx')) {
    const src = readFileSync(file, 'utf8');
    if (src.includes("from '@/lib/supabase'")) check(`${file} calls requireAdminPage`, src.includes('await requireAdminPage()'));
  }

  // Viewer responses leave out anything drawn from one person
  const source = (route: string) => readFileSync(`app/api/cockpit/${route}/route.ts`, 'utf8');
  check('monitor does not read enquiries for viewers', /role !== 'admin' \? null : supabase\s*\.from\('leads'\)/.test(source('monitor')));
  const packages = source('conversion-packages');
  check('viewers stop before packages are generated or counted', packages.indexOf("if (role !== 'admin')") > 0 && packages.indexOf("if (role !== 'admin')") < packages.indexOf('ga4OpportunityWorker.execute'));
  check('job reads save nothing for viewers', ['jobs', 'jobs/[id]', 'workflow-map'].every((r) => source(r).includes("readOnly = role !== 'admin'")));

  // Browser policy: sign-in hosts allowed in the cockpit only
  const nextConfig = (await import('../../next.config.js')).default as { headers: () => Promise<any[]> };
  const rules = await nextConfig.headers();
  const csp = (source: string) =>
    rules.find((r) => r.source === source)?.headers.find((h: any) => h.key === 'Content-Security-Policy')?.value ?? '';
  check('cockpit allows the Google sign-in script', /script-src[^;]*https:\/\/apis\.google\.com/.test(csp('/cockpit/:path*')));
  check('cockpit allows the Firebase sign-in frame', /frame-src[^;]*firebaseapp\.com/.test(csp('/cockpit/:path*')));
  check('public pages do not', !csp('/:path*').includes('apis.google.com'));
  check('cockpit rule comes after the general one', rules.findIndex((r) => r.source === '/cockpit/:path*') > rules.findIndex((r) => r.source === '/:path*'));

  // Paused messages: neither call may reach the database, which is not configured here
  check('new-enquiry messages are retired', isHandshakeRetired('leads.verified') && isHandshakeRetired('leads.supply_gap'));
  check('SEO, content and in-flight matters still flow', !isHandshakeRetired('seo.gap_topic') && !isHandshakeRetired('content.published') && !isHandshakeRetired('crm.claim_outcome'));
  const sent = await emitHandshake({ kind: 'leads.verified', payload: { leadId: 'x', postcodeArea: '', caseType: 'other' }, idempotencyKey: 'eval' });
  check('a retired message is never written', sent.ok && sent.retired === true && sent.row === null);
  const claim = await claimHandshakes({ toSegment: 'crm', kinds: ['leads.verified'], maxBatch: 5 });
  check('a retired message is never processed', claim.claimed.length === 0);

  // The real middleware, with Google's token check stubbed
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY = 'eval-key';
  process.env.ADMIN_EMAILS = lists.adminEmails;
  process.env.COCKPIT_VIEWER_EMAILS = 'friend@example.com';
  const realFetch = globalThis.fetch;
  const accounts: Record<string, { email: string; emailVerified: boolean }> = {
    'owner.t.k': { email: 'owner@example.com', emailVerified: true },
    'friend.t.k': { email: 'friend@example.com', emailVerified: true },
    'unverified.t.k': { email: 'friend@example.com', emailVerified: false },
    'stranger.t.k': { email: 'stranger@example.com', emailVerified: true },
  };
  globalThis.fetch = (async (url: any, init?: any) => {
    const account = String(url).includes('accounts:lookup') ? accounts[JSON.parse(init.body).idToken] : null;
    return new Response(JSON.stringify(account ? { users: [{ localId: 'u1', ...account }] } : {}), { status: account ? 200 : 400 });
  }) as typeof fetch;
  const warn = console.warn;
  console.warn = () => {};
  const visit = async (url: string, token?: string, method = 'GET') => {
    const headers = new Headers(token ? { cookie: `sc_cockpit_auth=${token}` } : {});
    const res = await middleware(new NextRequest(`https://settlementcheck.co.uk${url}`, { method, headers }));
    const rewrite = res.headers.get('x-middleware-rewrite');
    return rewrite ? new URL(rewrite).pathname : res.status;
  };
  const leadsPage = '/cockpit/leads/unmatched/';
  check('signed out: enquiries page is swapped for sign-in', (await visit(leadsPage)) === '/cockpit/sign-in/');
  check('stranger: swapped for sign-in', (await visit(leadsPage, 'stranger.t.k')) === '/cockpit/sign-in/');
  check('unverified: swapped for sign-in', (await visit('/cockpit/', 'unverified.t.k')) === '/cockpit/sign-in/');
  check('forged token: swapped for sign-in', (await visit(leadsPage, 'forged.t.k')) === '/cockpit/sign-in/');
  check('viewer: enquiries page is swapped for the notice', (await visit(leadsPage, 'friend.t.k')) === '/cockpit/restricted/');
  check('viewer: opens the inbox', (await visit('/cockpit/', 'friend.t.k')) === 200);
  check('owner: opens enquiries', (await visit(leadsPage, 'owner.t.k')) === 200);
  check('signed out: API says 401', (await visit('/api/cockpit/overview/')) === 401);
  check('stranger: API says 403', (await visit('/api/cockpit/me/', 'stranger.t.k')) === 403);
  check('viewer: reads the overview', (await visit('/api/cockpit/overview/', 'friend.t.k')) === 200);
  check('viewer: leads API says 403', (await visit('/api/cockpit/leads/', 'friend.t.k')) === 403);
  check('viewer: POST says 403', (await visit('/api/cockpit/handshakes/', 'friend.t.k', 'POST')) === 403);
  check('owner: POST passes', (await visit('/api/cockpit/handshakes/', 'owner.t.k', 'POST')) === 200);
  const read = async (get: (req: NextRequest) => Promise<Response>, url: string, token: string) => {
    const headers = new Headers({ cookie: `sc_cockpit_auth=${token}` });
    return get(new NextRequest(`https://settlementcheck.co.uk${url}`, { headers }));
  };
  const me = await import('@/app/api/cockpit/me/route');
  check('route itself refuses a stranger', (await read(me.GET, '/api/cockpit/me/', 'stranger.t.k')).status === 403);
  check('route itself tells a friend they are a viewer', (await (await read(me.GET, '/api/cockpit/me/', 'friend.t.k')).json()).role === 'viewer');

  // A disabled account with a correctly signed, unexpired token must still be refused
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const nowS = Math.floor(Date.now() / 1000);
  const project = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'eval-project');
  const unsigned = `${encode({ alg: 'RS256', kid: 'k1' })}.${encode({
    sub: 'u1', aud: project, iss: `https://securetoken.google.com/${project}`, iat: nowS, exp: nowS + 600,
    email: 'owner@example.com', email_verified: true,
  })}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(unsigned));
  const signedToken = `${unsigned}.${Buffer.from(signature).toString('base64url')}`;
  const lookupSays = (message: string) => {
    globalThis.fetch = (async (url: any) =>
      String(url).includes('accounts:lookup')
        ? new Response(JSON.stringify({ error: { message } }), { status: 400 })
        : new Response(JSON.stringify({ keys: [jwk] }))) as typeof fetch;
  };
  lookupSays('API_KEY_HTTP_REFERRER_BLOCKED');
  check('signature check covers a blocked lookup', (await visit('/cockpit/', signedToken)) === 200);
  lookupSays('USER_DISABLED');
  check('disabled account is refused at once', (await visit('/cockpit/', signedToken)) === '/cockpit/sign-in/');
  globalThis.fetch = realFetch;
  console.warn = warn;

  console.log(`Cockpit access evals: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

void main();
