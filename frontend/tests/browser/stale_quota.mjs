// Built UI over a genuine stored snapshot; no intercepted or fabricated responses.
import { chromium } from '@playwright/test';
let browser, stage = 'input', passed = false, checked = 0;
const requireValue = value => { if (!value) throw new Error(); };
try {
  const origin = process.argv[2];
  requireValue(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
  let input = ''; for await (const part of process.stdin) input += part;
  const packet = JSON.parse(input); input = '';
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage(); page.setDefaultTimeout(60000);
  stage = 'login';
  await page.goto(origin + '/login');
  await page.getByLabel('Administrator password').fill(packet.credential); packet.credential = '';
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  stage = 'login_complete';
  await page.getByRole('region', { name: 'Overview filters', exact: true }).waitFor();
  stage = 'overview_navigation';
  await page.goto(origin + '/?provider_key=claude');
  stage = 'quota_loaded';
  await page.locator('section[aria-labelledby="overview-accounts-title"] tr[data-account-id]').first().waitFor();
  await page.locator('section[aria-labelledby="overview-accounts-title"][aria-busy="false"]').waitFor();
  stage = 'quota_rows';
  const rows = page.locator('section[aria-labelledby="overview-accounts-title"] tr[data-account-id]');
  for (const row of await rows.all()) {
    const id = await row.getAttribute('data-account-id');
    const response = await page.request.get(`${origin}/api/v1/accounts/${id}/capacity/v2`, {headers: {Origin:origin}});
    stage = 'capacity_http_' + response.status();
    requireValue(response.ok()); const quota = await response.json();
    const windows = quota.items.flatMap(x => x.windows);
    const stale = windows.filter(w => w.freshness === 'stale');
    if (!stale.length) continue;
    stage = 'stale_never_current';
    for (const window of stale) {
      const cell = row.locator(`[data-window-id="${window.window_id}"]`);
      requireValue(await cell.getByRole('meter').count() === 0);
      requireValue(await cell.locator('strong').innerText() === 'Unavailable');
      requireValue((await cell.innerText()).includes('Last known:'));
      checked++;
    }
    stage = 'observation_date_visible';
    const observed = windows.map(x => x.collected_at).sort()[0];
    const time = row.locator('td[data-label="Updated"] time');
    requireValue(await time.getAttribute('datetime') === observed);
    requireValue((await time.innerText()).includes(String(new Date(observed).getFullYear())));
  }
  requireValue(checked > 0); passed = true;
} catch (error) { console.log(`STALE QUOTA BROWSER: FAILED ${stage}_${error?.name === 'TimeoutError' ? 'timeout' : 'assertion'}`); }
finally { await browser?.close(); }
if (passed) console.log(`STALE QUOTA BROWSER: PASSED windows=${checked}`);
process.exit(passed ? 0 : 1);
