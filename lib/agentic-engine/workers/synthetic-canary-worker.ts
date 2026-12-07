/**
 * Synthetic "Canary User" Funnel Heartbeat Worker
 *
 * Walks the full critical conversion path on both Desktop (1440x900) and Mobile (375x812):
 *   /calculator/ -> /results/ -> /get-matched/ (with is_test=true, no OTP)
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

    // Calc Step 5: Notice pay included?
    failedStep = 'calculator:step5-notice';
    await page.getByRole('button', { name: 'No', exact: true }).first().waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'No', exact: true }).first().click();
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
    const resultsText = await page.locator('main, body').first().innerText();
    if (!resultsText.includes('£')) {
      throw new Error('Results page did not render statutory £ figures.');
    }
    const resultsUrl = new URL(page.url());
    const verdict = resultsUrl.searchParams.get('verdict') || 'BELOW_TYPICAL';
    stepsCompleted.push('results:load');

    // ── Step 3: /get-matched/ (no OTP, with canary=1 test flag) ────────────
    failedStep = 'get-matched:load';
    await page.goto(
      `${baseUrl}/get-matched/?verdict=${encodeURIComponent(verdict)}&offer=18000&salary=48000&months=76&canary=1`,
      { waitUntil: 'domcontentloaded' }
    );
    await page.locator('input[placeholder="Alex"]').waitFor({ state: 'visible' });
    stepsCompleted.push('get-matched:load');

    // Slide: firstName
    failedStep = 'get-matched:firstName';
    await page.locator('input[placeholder="Alex"]').fill('Canary');
    await page.getByRole('button', { name: /^OK/ }).click();
    stepsCompleted.push('get-matched:firstName');

    // Slide: email
    failedStep = 'get-matched:email';
    await page.locator('input[placeholder="alex@example.com"]').waitFor({ state: 'visible' });
    await page.locator('input[placeholder="alex@example.com"]').fill('canary@settlementcheck.co.uk');
    await page.getByRole('button', { name: /^OK/ }).click();
    stepsCompleted.push('get-matched:email');

    // Slide: postcode
    failedStep = 'get-matched:postcode';
    const postcodeInput = page.locator('input[type="text"]').first();
    await postcodeInput.waitFor({ state: 'visible' });
    await postcodeInput.fill('SW1A 1AA');
    const okBtn = page.getByRole('button', { name: /^OK/ });
    await okBtn.waitFor({ state: 'visible' });
    await page.waitForFunction(
      () => {
        const btns = Array.from(document.querySelectorAll('button'));
        const ok = btns.find((b) => b.textContent?.trim().startsWith('OK'));
        return Boolean(ok && !ok.disabled);
      },
      { timeout: 10000 }
    );
    await okBtn.click();
    stepsCompleted.push('get-matched:postcode');

    // Slide: phone
    failedStep = 'get-matched:phone';
    await page.locator('input[placeholder="07700 900 000"]').waitFor({ state: 'visible' });
    await page.locator('input[placeholder="07700 900 000"]').fill('07700900000');
    await page.getByRole('button', { name: /^OK/ }).click();
    stepsCompleted.push('get-matched:phone');

    // Slide: contactTime
    failedStep = 'get-matched:contactTime';
    await page.getByRole('button', { name: /Morning/i }).first().waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /Morning/i }).first().click();
    stepsCompleted.push('get-matched:contactTime');

    // Slide: consent & submit
    failedStep = 'get-matched:consent-submit';
    const checkboxes = page.locator('input[type="checkbox"]');
    await checkboxes.nth(0).waitFor({ state: 'visible' });
    await checkboxes.nth(0).check();
    await checkboxes.nth(1).check();

    const [leadRes] = await Promise.all([
      page.waitForResponse((res: any) => res.url().includes('/api/lead') && res.request().method() === 'POST', {
        timeout: 20000,
      }),
      page.getByRole('button', { name: /Connect with specialist solicitor/i }).click(),
    ]);

    const leadJson = await leadRes.json().catch(() => ({}));
    leadApiResponse = {
      status: leadRes.status(),
      success: leadJson?.success,
      dbPersisted: leadJson?.dbPersisted,
      isTest: leadJson?.isTest,
      triageId: leadJson?.triageId,
    };

    if (leadRes.status() !== 200 || !leadJson?.success) {
      throw new Error(`POST /api/lead/ failed with status ${leadRes.status()}: ${JSON.stringify(leadJson)}`);
    }
    if (leadJson?.dbPersisted !== true) {
      throw new Error(`Supabase RLS/insert failure: dbPersisted was ${String(leadJson?.dbPersisted)} (triageId=${leadJson?.triageId})`);
    }
    if (leadJson?.isTest !== true) {
      throw new Error(`Canary safety check failed: expected isTest=true, got ${String(leadJson?.isTest)}`);
    }

    // Wait for success screen
    await page.getByText(/received your details|matching you/i).first().waitFor({ state: 'visible', timeout: 10000 });
    stepsCompleted.push('get-matched:consent-submit');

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
