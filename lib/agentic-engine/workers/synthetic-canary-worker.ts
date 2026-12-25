/**
 * Synthetic "Canary User" Funnel Heartbeat Worker
 *
 * Walks the full critical conversion path on both Desktop (1440x900) and Mobile (375x812):
 *   /calculator/ -> /results/ -> /get-matched/ (with is_test=true; OTP calls answered
 *   in-context with a signed token, so /api/lead's real OTP gate is still exercised)
 *
 * Verifies:
 *   1. Zero console errors or React hydration mismatches
 *   2. Zero unhandled pageerror exceptions
 *   3. Zero 5xx / failed API responses
 *   4. Actual Supabase lead persistence (dbPersisted === true, then cleaned up)
 *   5. Resend API readiness (when RESEND_API_KEY is configured)
 *
 * Alerts immediately via Resend to NOTIFICATION_EMAIL if any check fails.
 */

import { resend } from '@/lib/resend';
import { generateOtpSessionToken, getOtpSecretSource, OTP_SECRET_ENV_KEYS } from '@/lib/security/otp-tokens';

const CANARY_EMAIL = 'canary@settlementcheck.co.uk';

export interface CanaryViewportResult {
  viewport: 'desktop' | 'mobile';
  width: number;
  height: number;
  passed: boolean;
  durationMs: number;
  stepsCompleted: string[];
  failedStep?: string;
  errorMessage?: string;
  consoleErrors: string[];
  hydrationErrors: string[];
  pageErrors: string[];
  failedApiResponses: Array<{ url: string; status: number }>;
  leadApiResponse?: {
    status: number;
    success?: boolean;
    dbPersisted?: boolean;
    isTest?: boolean;
    triageId?: string;
    dbError?: string | null;
    droppedColumns?: string[];
    persistedColumns?: string[];
  };
}

export interface SyntheticCanaryReport {
  runId: string;
  timestamp: string;
  baseUrl: string;
  passed: boolean;
  resendHealthy: boolean;
  resendCheckNote: string;
  viewports: CanaryViewportResult[];
  alertSent: boolean;
}

const HYDRATION_PATTERNS = [
  /hydration/i,
  /did not match/i,
  /Minified React error #(418|423|425)/i,
  /Text content does not match server-rendered HTML/i,
];

function isHydrationMessage(text: string): boolean {
  return HYDRATION_PATTERNS.some((re) => re.test(text));
}

async function checkResendReadiness(): Promise<{ healthy: boolean; note: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || apiKey.includes('dummy')) {
    return { healthy: true, note: 'RESEND_API_KEY not configured (skipped in local/dry mode)' };
  }
  if (!resend) {
    return { healthy: false, note: 'Resend client failed to initialize despite RESEND_API_KEY' };
  }
  try {
    const domainsRes = await resend.domains.list();
    if (domainsRes.error) {
      return { healthy: false, note: `Resend API error: ${domainsRes.error.message}` };
    }
    return {
      healthy: true,
      note: `Resend API reachable (${domainsRes.data?.data?.length ?? 0} domain(s) listed)`,
    };
  } catch (err: any) {
    return { healthy: false, note: `Resend connectivity exception: ${err?.message || String(err)}` };
  }
}

async function sendCanaryAlert(report: SyntheticCanaryReport): Promise<boolean> {
  const recipient = process.env.NOTIFICATION_EMAIL;
  const apiKey = process.env.RESEND_API_KEY;
  if (!resend || !recipient || !apiKey || apiKey.includes('dummy')) {
    return false;
  }

  const failedViewports = report.viewports.filter((v) => !v.passed);
  const subject = `[URGENT] SettlementCheck Synthetic Canary FAILED (${failedViewports.map((v) => v.viewport).join(', ') || 'Resend'})`;

  const lines: string[] = [
    `SYNTHETIC CANARY FUNNEL HEARTBEAT FAILED`,
    `Run ID: ${report.runId}`,
    `Timestamp: ${report.timestamp}`,
    `Target: ${report.baseUrl}`,
    `Resend Health: ${report.resendHealthy ? 'OK' : 'FAILED'} (${report.resendCheckNote})`,
    '',
  ];

  for (const vp of report.viewports) {
    lines.push(`--- ${vp.viewport.toUpperCase()} (${vp.width}x${vp.height}) ---`);
    lines.push(`Status: ${vp.passed ? 'PASSED' : 'FAILED'} (${vp.durationMs}ms)`);
    if (vp.failedStep) lines.push(`Failed Step: ${vp.failedStep}`);
    if (vp.errorMessage) lines.push(`Error: ${vp.errorMessage}`);
    if (vp.consoleErrors.length > 0) lines.push(`Console Errors:\n  - ${vp.consoleErrors.join('\n  - ')}`);
    if (vp.hydrationErrors.length > 0) lines.push(`Hydration Errors:\n  - ${vp.hydrationErrors.join('\n  - ')}`);
    if (vp.pageErrors.length > 0) lines.push(`Page Errors:\n  - ${vp.pageErrors.join('\n  - ')}`);
    if (vp.failedApiResponses.length > 0) {
      lines.push(`Failed API Responses:\n  - ${vp.failedApiResponses.map((r) => `${r.status} ${r.url}`).join('\n  - ')}`);
    }
    if (vp.leadApiResponse) {
      lines.push(`Lead API: ${JSON.stringify(vp.leadApiResponse)}`);
    }
    lines.push('');
  }

  try {
    const recipients = recipient.split(',').map((e) => e.trim()).filter(Boolean);
    await resend.emails.send({
      from: 'SettlementCheck Canary <team@settlementcheck.co.uk>',
      to: recipients,
      subject,
      text: lines.join('\n'),
    });
    return true;
  } catch (err) {
    console.error('Failed to dispatch Canary failure alert via Resend:', err);
    return false;
  }
}

async function dismissCookieBannerIfPresent(page: any): Promise<void> {
  try {
    const rejectBtn = page.getByRole('button', { name: /Reject non-essential/i }).first();
    await rejectBtn.waitFor({ state: 'visible', timeout: 1200 });
    await rejectBtn.click();
  } catch {
    // Banner absent or already resolved on this route
  }
}

async function runViewportCanary(
  browser: any,
  baseUrl: string,
  viewport: 'desktop' | 'mobile',
  width: number,
  height: number
): Promise<CanaryViewportResult> {
  const start = Date.now();
  const stepsCompleted: string[] = [];
  const consoleErrors: string[] = [];
  const hydrationErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedApiResponses: Array<{ url: string; status: number }> = [];
  let failedStep: string | undefined;
  let errorMessage: string | undefined;
  let leadApiResponse: CanaryViewportResult['leadApiResponse'];

  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: viewport === 'mobile',
    hasTouch: viewport === 'mobile',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);

  // The intake card requires an emailed OTP before /api/lead will write a lead.
  // The canary cannot read the inbox, so it answers the two OTP calls inside its own
  // browser context only, using a genuinely signed session token. /api/lead still runs
  // its real verifyOtpSessionToken check, so this needs the same OTP_TOKEN_SECRET
  // (or fallback secret) as the target deployment. No production bypass is added.
  await page.route(/\/api\/otp\/send\/?(\?.*)?$/, (route: any) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) })
  );
  await page.route(/\/api\/otp\/verify\/?(\?.*)?$/, (route: any) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        verificationToken: generateOtpSessionToken(CANARY_EMAIL, 'employee'),
      }),
    })
  );

  page.on('console', (msg: any) => {
    const text = msg.text();
    if (msg.type() === 'error') {
      consoleErrors.push(text);
    }
    if (isHydrationMessage(text)) {
      hydrationErrors.push(text);
    }
  });

  page.on('pageerror', (err: Error) => {
    pageErrors.push(err.message || String(err));
  });

  page.on('response', (res: any) => {
    const url: string = res.url();
    const status: number = res.status();
    if (url.includes('/api/') && status >= 500) {
      failedApiResponses.push({ url, status });
    }
  });

  try {
    // ── Step 1: /calculator/ ────────────────────────────────────────────────
    failedStep = 'calculator:load';
    await page.goto(`${baseUrl}/calculator/?canary=1&v=sequential`, { waitUntil: 'domcontentloaded' });
    await dismissCookieBannerIfPresent(page);
    await page.locator('input[placeholder="42,000"]').waitFor({ state: 'visible' });
    stepsCompleted.push('calculator:load');

    // Calc Step 1: Salary
    failedStep = 'calculator:step1-salary';
    await page.locator('input[placeholder="42,000"]').fill('48000');
    await page.getByRole('button', { name: 'That is my salary' }).click();
    stepsCompleted.push('calculator:step1-salary');

    // Calc Step 2: Age
    failedStep = 'calculator:step2-age';
    await page.locator('input[placeholder="38"]').waitFor({ state: 'visible' });
    await page.locator('input[placeholder="38"]').fill('38');
    await page.getByRole('button', { name: 'That is my age' }).click();
    stepsCompleted.push('calculator:step2-age');

    // Calc Step 3: Length of service
    failedStep = 'calculator:step3-service';
    await page.getByLabel('Years of service').waitFor({ state: 'visible' });
    await page.getByLabel('Years of service').fill('6');
    await page.getByLabel('Additional months of service').fill('4');
    await page.getByRole('button', { name: 'Confirm length of service' }).click();
    stepsCompleted.push('calculator:step3-service');

    // Calc Step 4: Offer amount
    failedStep = 'calculator:step4-offer';
    await page.locator('input[placeholder="18,000"]').waitFor({ state: 'visible' });
    await page.locator('input[placeholder="18,000"]').fill('18000');
    // Step 4 advance button text varies by comparison; click the primary footer button
    await page.locator('button').filter({ hasText: /offer|continue|next|my figure/i }).last().click();
    stepsCompleted.push('calculator:step4-offer');

    // Calc Step 5: Notice pay period
    failedStep = 'calculator:step5-notice';
    const noticeChoice = page.getByRole('button', { name: '2 to 3 months', exact: true }).first();
    await noticeChoice.waitFor({ state: 'visible' });
    await noticeChoice.click();
    await page.getByRole('button', { name: 'That is my notice period' }).click();
    stepsCompleted.push('calculator:step5-notice');

    // Calc Step 6: Situation / Reason
    failedStep = 'calculator:step6-reason';
    await page.getByRole('button', { name: /Redundancy/i }).first().waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /Redundancy/i }).first().click();
    await page.getByRole('button', { name: 'That is my situation' }).click();
    stepsCompleted.push('calculator:step6-reason');

    // Calc Step 7: Discrimination -> Submit
    failedStep = 'calculator:step7-discrimination';
    await page.getByRole('button', { name: 'No', exact: true }).first().waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'No', exact: true }).first().click();
    await page.getByRole('button', { name: 'Review calculations' }).click();
    stepsCompleted.push('calculator:step7-discrimination');

    // ── Step 2: /results/ ───────────────────────────────────────────────────
    failedStep = 'results:load';
    await page.waitForURL(/\/results\//, { timeout: 20000 });
    await page.waitForLoadState('domcontentloaded');
    await dismissCookieBannerIfPresent(page);
    const resultsText = await page.locator('main, body').first().innerText();
    if (!resultsText.includes('£')) {
      throw new Error('Results page did not render statutory £ figures.');
    }
    const resultsUrl = new URL(page.url());
    const verdict = resultsUrl.searchParams.get('verdict') || 'BELOW_TYPICAL';
    stepsCompleted.push('results:load');

    // ── Step 3: /get-matched/ (3-step InlineSolicitorIntakeCard, canary=1) ──
    failedStep = 'get-matched:load';
    await page.goto(
      `${baseUrl}/get-matched/?verdict=${encodeURIComponent(verdict)}&offer=18000&salary=48000&months=76&canary=1`,
      { waitUntil: 'domcontentloaded' }
    );
    await dismissCookieBannerIfPresent(page);
    await page.locator('#sc-personal-email').waitFor({ state: 'visible' });
    stepsCompleted.push('get-matched:load');

    // Step 1 of 3: Personal email only
    failedStep = 'get-matched:step1-identity';
    await page.locator('#sc-personal-email').fill(CANARY_EMAIL);
    await page.locator('#solicitor-intake-card button[type="submit"]').click();
    stepsCompleted.push('get-matched:step1-identity');

    // Step 2 of 3: First name + phone + best time + UK GDPR consent -> Send code
    failedStep = 'get-matched:step2-consent-submit';
    await page.locator('#sc-first-name').waitFor({ state: 'visible' });
    await page.locator('#sc-first-name').fill('Canary');
    await page.locator('#sc-postcode').fill('SW1A 1AA');
    await page.locator('#sc-phone').waitFor({ state: 'visible' });
    await page.locator('#sc-phone').fill('07700900000');
    const morningBtn = page.getByRole('button', { name: 'Morning', exact: true }).first();
    if (await morningBtn.isVisible().catch(() => false)) {
      await morningBtn.click();
    }
    const consentBox = page.locator('#sc-consent');
    await consentBox.waitFor({ state: 'visible' });
    await consentBox.check();
    await page.locator('#solicitor-intake-card button[type="submit"]').click();

    // Step 3 of 3: confirm emailed code (answered by the page.route handlers above)
    failedStep = 'get-matched:step3-otp-submit';
    await page.locator('#sc-otp-code').waitFor({ state: 'visible' });

    // The card auto-submits once 6 digits are entered, so listen before filling.
    const [leadRes] = await Promise.all([
      page.waitForResponse((res: any) => res.url().includes('/api/lead') && res.request().method() === 'POST', {
        timeout: 20000,
      }),
      page.locator('#sc-otp-code').fill('000000'),
    ]);

    const leadJson = await leadRes.json().catch(() => ({}));
    leadApiResponse = {
      status: leadRes.status(),
      success: leadJson?.success,
      dbPersisted: leadJson?.dbPersisted,
      isTest: leadJson?.isTest,
      triageId: leadJson?.triageId,
      dbError: leadJson?.dbError ?? null,
      droppedColumns: Array.isArray(leadJson?.droppedColumns) ? leadJson.droppedColumns : undefined,
      persistedColumns: Array.isArray(leadJson?.persistedColumns) ? leadJson.persistedColumns : undefined,
    };

    if (leadRes.status() === 401 && leadJson?.code === 'OTP_REQUIRED') {
      // The deployment rejected the canary's self-signed token. This is a canary
      // configuration fault, not proof that real visitors cannot verify their email.
      const source = getOtpSecretSource();
      const hint = source
        ? `The canary signed its token with ${source}, which does not match the deployment's OTP signing secret. Make the GitHub secret equal the value the deployment uses (first set of ${OTP_SECRET_ENV_KEYS.join(', ')}).`
        : `The canary had none of ${OTP_SECRET_ENV_KEYS.join(', ')} in its environment, so it signed with the local dev fallback. Pass the deployment's signing secret to the workflow.`;
      throw new Error(
        `POST /api/lead/ rejected the canary OTP token (401 OTP_REQUIRED). ${hint} Response: ${JSON.stringify(leadJson)}`
      );
    }
    if (leadRes.status() !== 200 || !leadJson?.success) {
      throw new Error(`POST /api/lead/ failed with status ${leadRes.status()}: ${JSON.stringify(leadJson)}`);
    }
    if (leadJson?.dbPersisted !== true) {
      throw new Error(
        `Supabase RLS/insert failure: dbPersisted was ${String(leadJson?.dbPersisted)} (triageId=${leadJson?.triageId}, dbError=${leadJson?.dbError ?? 'none'})`
      );
    }
    if (leadJson?.isTest !== true) {
      throw new Error(`Canary safety check failed: expected isTest=true, got ${String(leadJson?.isTest)}`);
    }

    // Wait for success screen
    await page.getByText(/Request received|matching you/i).first().waitFor({ state: 'visible', timeout: 10000 });
    stepsCompleted.push('get-matched:step2-consent-submit');

    // Verify zero console, hydration, page, or 5xx errors
    if (hydrationErrors.length > 0) {
      failedStep = 'assertions:hydration';
      throw new Error(`Detected ${hydrationErrors.length} hydration error(s): ${hydrationErrors[0]}`);
    }
    if (consoleErrors.length > 0) {
      failedStep = 'assertions:console';
      throw new Error(`Detected ${consoleErrors.length} console error(s): ${consoleErrors[0]}`);
    }
    if (pageErrors.length > 0) {
      failedStep = 'assertions:pageerror';
      throw new Error(`Detected ${pageErrors.length} pageerror(s): ${pageErrors[0]}`);
    }
    if (failedApiResponses.length > 0) {
      failedStep = 'assertions:api-5xx';
      throw new Error(`Detected ${failedApiResponses.length} 5xx API response(s): ${failedApiResponses[0].status} ${failedApiResponses[0].url}`);
    }

    return {
      viewport,
      width,
      height,
      passed: true,
      durationMs: Date.now() - start,
      stepsCompleted,
      consoleErrors,
      hydrationErrors,
      pageErrors,
      failedApiResponses,
      leadApiResponse,
    };
  } catch (err: any) {
    errorMessage = err?.message || String(err);
    return {
      viewport,
      width,
      height,
      passed: false,
      durationMs: Date.now() - start,
      stepsCompleted,
      failedStep,
      errorMessage,
      consoleErrors,
      hydrationErrors,
      pageErrors,
      failedApiResponses,
      leadApiResponse,
    };
  } finally {
    await context.close();
  }
}

export class SyntheticCanaryWorker {
  public static async execute(options?: { baseUrl?: string }): Promise<SyntheticCanaryReport> {
    const runId = `canary_${Date.now()}`;
    const timestamp = new Date().toISOString();
    const baseUrl = (options?.baseUrl || process.env.CANARY_BASE_URL || 'https://settlementcheck.co.uk').replace(/\/+$/, '');

    const resendCheck = await checkResendReadiness();

    // Dynamic import avoids bundling/typecheck coupling when Playwright is installed in CI/dev only
    const pwModuleName = 'playwright';
    const pw = await import(pwModuleName);
    const browser = await pw.chromium.launch({ headless: true });

    const viewports: CanaryViewportResult[] = [];
    try {
      viewports.push(await runViewportCanary(browser, baseUrl, 'desktop', 1440, 900));
      viewports.push(await runViewportCanary(browser, baseUrl, 'mobile', 375, 812));
    } finally {
      await browser.close();
    }

    const passed = resendCheck.healthy && viewports.every((v) => v.passed);

    const report: SyntheticCanaryReport = {
      runId,
      timestamp,
      baseUrl,
      passed,
      resendHealthy: resendCheck.healthy,
      resendCheckNote: resendCheck.note,
      viewports,
      alertSent: false,
    };

    if (!passed) {
      report.alertSent = await sendCanaryAlert(report);
    }

    return report;
  }
}
