import { expect, test } from '@playwright/test';
import { createValidPngPayload } from './fixtures/media.js';
import { apiBaseUrl, apexUrl, tenantHeaders, tenantPathUrl, tenantUrl } from './fixtures/urls.js';

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'tushar7323@gmail.com';
const ADMIN_PASS = process.env.SEED_ADMIN_PASSWORD || 'Tushar@123';

test.describe('ShaadiLink Multi-Tenant Wedding Platform E2E', () => {
  test('1. Multi-tenancy, Admin tenant provisioning, subscription plans & feature toggles', async ({ page, browser }) => {
    // 1. Platform landing page
    await page.goto(apexUrl('/'));
    await expect(page.getByText('Bespoke Digital Wedding Invitations.')).toBeVisible();

    // 2. Admin Login
    await page.goto(apexUrl('/admin'));
    await page.getByPlaceholder('tushar7323@gmail.com').fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(ADMIN_PASS);
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page.getByText('ShaadiLink Admin Console')).toBeVisible();

    // 3. Create new couple wedding site on Normal Site (1 Month Max) plan
    const slug = `riya-kabir-${Date.now().toString().slice(-4)}`;
    await page.getByRole('button', { name: /New Wedding Site/i }).click();
    await page.getByPlaceholder('riya-kabir', { exact: true }).fill(slug);
    await page.getByPlaceholder('Riya & Kabir — Shubh Vivah').fill('Riya & Kabir — Royal Wedding');
    await page.locator('select').first().selectOption('plan_normal');
    await page.getByPlaceholder('Kabir Malhotra').fill('Kabir Malhotra');
    await page.getByPlaceholder('Riya Kapoor').fill('Riya Kapoor');
    await page.getByPlaceholder('groom@riya-kabir.in').fill(`groom@${slug}.in`);
    await page.getByPlaceholder('bride@riya-kabir.in').fill(`bride@${slug}.in`);
    await page.getByRole('button', { name: 'Create Wedding Site' }).click();

    await expect(page.getByText(`Created wedding site ${slug}.wedding.com`)).toBeVisible();

    // Verify Admin stays on same tab after refresh & deleted template link is blocked
    await page.getByRole('button', { name: /Templates \(/i }).click();
    await expect(page.getByText('Manage Wedding Templates')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Manage Wedding Templates')).toBeVisible();

    const tplCard = page.locator('.rounded-xl', { hasText: 'beach-coastal' }).first();
    await tplCard.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText(/Template "beach-coastal" is now DELETED/i)).toBeVisible();

    const delCtx = await browser.newContext();
    const delPage = await delCtx.newPage();
    await delPage.goto(tenantPathUrl('annu-aman', '/?theme=beach-coastal'));
    await expect(delPage.getByText('This Template Is No Longer Available')).toBeVisible();
    await delCtx.close();

    await page.getByRole('button', { name: /Wedding Sites/i }).click();

    // 4. Verify subdomain routing resolves the new couple site
    const tenantCtx = await browser.newContext();
    const tenantPage = await tenantCtx.newPage();
    await tenantPage.goto(tenantUrl(slug, '/'));
    await expect(tenantPage.getByText('Kabir Malhotra')).toBeVisible();
    await expect(tenantPage.getByText('Riya Kapoor')).toBeVisible();

    // 5. Verify plan-excluded feature (visitor_gallery is false in Essential) is inaccessible
    const vgRes = await tenantPage.request.get(`${apiBaseUrl()}/api/gallery/visitor`, {
      headers: tenantHeaders(slug),
    });
    expect(vgRes.status()).toBe(403);
    const vgJson = await vgRes.json();
    expect(vgJson.error).toBe('FEATURE_EXCLUDED_BY_PLAN');

    await tenantCtx.close();
  });

  test('2. Invitation Card, Haldi/Mehendi toggles, Family Details, Maps & Live Updates SSE', async ({ browser }) => {
    // Guest browser context viewing public card
    const guestCtx = await browser.newContext();
    const guestPage = await guestCtx.newPage();
    await guestPage.goto(tenantPathUrl('annu-aman', '/'));

    // Verify couple, events, maps & family details
    await expect(guestPage.getByText('Aman Verma').first()).toBeVisible();
    await expect(guestPage.getByText('Ananya (Annu) Sharma').first()).toBeVisible();
    await expect(guestPage.getByText('Haldi Ceremony')).toBeVisible();
    await expect(guestPage.getByText('Mehendi & Henna Afternoon')).toBeVisible();
    await expect(guestPage.getByText('Rajesh Verma')).toBeVisible();
    await expect(guestPage.getByText('Mahesh Sharma')).toBeVisible();
    await expect(guestPage.getByRole('link', { name: /Open Map Location/i }).first()).toBeVisible();

    // Log in as seeded guest Vikram Singh so live updates SSE connects
    await guestPage.getByPlaceholder('Full Name (e.g. Vikram Singh)').fill('Vikram Singh');
    await guestPage.getByPlaceholder('Phone Number (e.g. 9876543210)').fill('9876543210');
    await guestPage.getByRole('button', { name: /Verify & Enter/i }).click();
    await expect(guestPage.getByText('Welcome, Vikram Singh')).toBeVisible();
    await expect(guestPage.getByText('Live Connected')).toBeVisible();

    // Couple browser context: log in as Bride
    const coupleCtx = await browser.newContext();
    const couplePage = await coupleCtx.newPage();
    await couplePage.goto(tenantPathUrl('annu-aman', '/couple/login'));
    await couplePage.getByPlaceholder(/groom@/i).fill('bride@annu-aman.in');
    await couplePage.locator('input[type="password"]').fill('Couple@1234');
    await couplePage.getByRole('button', { name: /Sign In to Couple Studio/i }).click();
    await expect(couplePage.getByText('BRIDE VIEW')).toBeVisible();

    // Toggle Haldi Ceremony hidden
    await couplePage.getByRole('button', { name: /Events & Festivals/i }).click();
    await couplePage.getByRole('button', { name: 'Shared' }).first().click();
    await expect(couplePage.getByText('Haldi Ceremony visibility updated')).toBeVisible();

    // Guest reloads and confirms Haldi is hidden while Main Wedding remains visible
    await guestPage.reload();
    await expect(guestPage.getByText('Shubh Vivah (Baraat & Pheras)')).toBeVisible();
    await expect(guestPage.getByText('Haldi Ceremony')).not.toBeVisible();

    // Couple restores Haldi visibility
    await couplePage.getByRole('button', { name: 'Hidden' }).first().click();

    // Couple publishes a Live Baraat Update
    await couplePage.getByRole('button', { name: /Live Updates/i }).click();
    await couplePage.getByPlaceholder('Baraat has started from Gate 2!').fill('Baraat Arrived at Palace Gate!');
    await couplePage.getByPlaceholder('Join the dhol & dancing near the royal porch.').fill('Dhol & welcome tilak starting now.');
    await couplePage.getByRole('button', { name: /Broadcast Live Update/i }).click();
    await expect(couplePage.getByText('Live update published to all connected guests!')).toBeVisible();

    // Connected guest sees live notification toast & feed update
    await expect(guestPage.getByText('Baraat Arrived at Palace Gate!').first()).toBeVisible({ timeout: 10000 });

    await coupleCtx.close();
    await guestCtx.close();
  });

  test('3. Guest Name+Phone Gating, Unmatched Access Request & Approval Queue, Dual Galleries', async ({ browser }) => {
    const visitorCtx = await browser.newContext();
    const visitorPage = await visitorCtx.newPage();
    await visitorPage.goto(tenantPathUrl('annu-aman', '/'));

    // Unauthenticated guest is blocked from gated backend endpoints
    const unauthGallery = await visitorPage.request.get(apexUrl('/api/t/annu-aman/gallery/main'));
    expect(unauthGallery.status()).toBe(401);

    // Unmatched visitor tries to log in -> gets rejected & submits access request
    const uniquePhone = `9988${Date.now().toString().slice(-6)}`;
    await visitorPage.getByPlaceholder('Full Name (e.g. Vikram Singh)').fill('Neha Gupta');
    await visitorPage.getByPlaceholder('Phone Number (e.g. 9876543210)').fill(uniquePhone);
    await visitorPage.getByRole('button', { name: /Verify & Enter/i }).click();
    await expect(visitorPage.getByText(/not found on the guest list/i)).toBeVisible();

    await visitorPage.getByPlaceholder('Short note (e.g. College friend)').fill('College friend of Ananya');
    await visitorPage.getByRole('button', { name: /Send Access Request to Couple/i }).click();
    await expect(visitorPage.getByText(/Access request submitted/i)).toBeVisible();

    // Groom logs in, uploads a Main Gallery photo, and approves Neha Gupta's access request
    const groomCtx = await browser.newContext();
    const groomPage = await groomCtx.newPage();
    await groomPage.goto(tenantPathUrl('annu-aman', '/couple/login'));
    await groomPage.getByPlaceholder(/groom@/i).fill('groom@annu-aman.in');
    await groomPage.locator('input[type="password"]').fill('Couple@1234');
    await groomPage.getByRole('button', { name: /Sign In to Couple Studio/i }).click();

    // Upload official photo to MAIN_GALLERY
    const png = createValidPngPayload('official-wedding.png');
    await groomPage.getByRole('button', { name: /Photos & Galleries/i }).click();
    await groomPage.locator('select').first().selectOption('MAIN_GALLERY');
    await groomPage.getByPlaceholder('Jaipur palace shoot').fill('Royal Mandapam Shot');
    await groomPage.locator('input[type="file"]').setInputFiles({
      name: png.name,
      mimeType: png.mimeType,
      buffer: png.buffer,
    });
    await groomPage.getByRole('button', { name: 'Upload Photo' }).click();
    await expect(groomPage.getByText('Photo uploaded')).toBeVisible();

    // Approve Neha Gupta
    await groomPage.getByRole('button', { name: /Guests & Requests/i }).click();
    const reqRow = groomPage.locator('div', { hasText: 'Neha Gupta' }).filter({ hasText: 'Approve' }).first();
    await reqRow.getByRole('button', { name: 'Approve' }).click();
    await expect(groomPage.getByText('Access request approved')).toBeVisible();

    // Now Neha Gupta logs in successfully and views Main Gallery + uploads to Visitor Gallery
    await visitorPage.getByRole('button', { name: /Verify & Enter/i }).click();
    await expect(visitorPage.getByText('Welcome, Neha Gupta')).toBeVisible();
    await expect(visitorPage.getByText('Royal Mandapam Shot')).toBeVisible();

    // Upload to Visitor Gallery -> sent for couple approval first
    const vPng = createValidPngPayload('visitor-snap.png');
    await visitorPage.locator('#galleries input[type="file"]').setInputFiles({
      name: vPng.name,
      mimeType: vPng.mimeType,
      buffer: vPng.buffer,
    });
    await visitorPage.getByPlaceholder('Caption (e.g. Baraat dance floor!)').fill('Dance floor candid!');
    await visitorPage.getByRole('button', { name: /Upload to Visitor Gallery/i }).click();
    await expect(visitorPage.getByText(/sent for couple approval/i)).toBeVisible();
    await expect(visitorPage.getByText(/Awaiting Couple Approval/i)).toBeVisible();
    await expect(visitorPage.getByText('Shared by Neha Gupta')).not.toBeVisible();

    // Couple approves the uploaded guest photo in Photos & Galleries
    await groomPage.getByRole('button', { name: /Photos & Galleries/i }).click();
    await expect(groomPage.getByText('Pending Guest Photo Approvals (1)')).toBeVisible();
    await groomPage.getByRole('button', { name: /Approve Photo/i }).click();
    await expect(groomPage.getByText('Photo approved and added to gallery!')).toBeVisible();

    // Now the approved photo appears in the public Visitor Photo Gallery
    await visitorPage.reload();
    await expect(visitorPage.getByText('Dance floor candid!')).toBeVisible();
    await expect(visitorPage.getByText('Shared by Neha Gupta')).toBeVisible();

    // Couple chooses to show Official Wedding Gallery without guest login -> unauthenticated visitor sees it
    const mainGalRow = groomPage.locator('.rounded-xl', { hasText: 'Official Wedding Gallery' }).first();
    await mainGalRow.getByRole('button', { name: 'Show Without Login' }).click();
    await expect(groomPage.getByText(/Updated gating for mainGallery/i)).toBeVisible();

    const anonCtx = await browser.newContext();
    const anonPage = await anonCtx.newPage();
    await anonPage.goto(tenantPathUrl('annu-aman', '/'));
    await expect(anonPage.getByText('Royal Mandapam Shot')).toBeVisible();

    // Switch back to Require Login -> anon visitor sees lock again
    await mainGalRow.getByRole('button', { name: 'Require Login' }).click();
    await expect(groomPage.getByText(/Updated gating for mainGallery/i)).toBeVisible();
    await anonPage.reload();
    await expect(anonPage.getByText('Royal Mandapam Shot')).not.toBeVisible();

    await anonCtx.close();
    await groomCtx.close();
    await visitorCtx.close();
  });

  test('4. RSVP Plate Count, QR Entrance Pass Generation & Gate Scanner Check-In', async ({ browser }) => {
    const guestCtx = await browser.newContext();
    const guestPage = await guestCtx.newPage();
    await guestPage.goto(tenantPathUrl('annu-aman', '/'));

    // Guest Priya Nair (maxPartySize 2) logs in
    await guestPage.getByPlaceholder('Full Name (e.g. Vikram Singh)').fill('Priya Nair');
    await guestPage.getByPlaceholder('Phone Number (e.g. 9876543210)').fill('9123456789');
    await guestPage.getByRole('button', { name: /Verify & Enter/i }).click();
    await expect(guestPage.getByText('Welcome, Priya Nair')).toBeVisible();

    // Submit RSVP for 2 attending members
    await guestPage.locator('#rsvp input[type="number"]').fill('2');
    await guestPage.getByPlaceholder('Member 1 Name').fill('Priya Nair');
    await guestPage.getByPlaceholder('Member 2 Name').fill('Arjun Nair');
    await guestPage.getByRole('button', { name: /Confirm RSVP & Generate Passes/i }).click();

    await expect(guestPage.getByText(/RSVP confirmed for 2 guest\(s\)/i)).toBeVisible();
    await expect(guestPage.getByText('Your Entrance Passes (2)')).toBeVisible();
    await expect(guestPage.getByText('Arjun Nair')).toBeVisible();

    // Grab pass code for Member #1
    const firstPassCode = await guestPage.locator('#rsvp .font-mono.text-xs').first().innerText();
    expect(firstPassCode).toMatch(/^SL-/);

    // Scanner logs in and checks in Pass #1
    const scannerCtx = await browser.newContext();
    const scannerPage = await scannerCtx.newPage();
    await scannerPage.goto(tenantPathUrl('annu-aman', '/scanner'));
    await scannerPage.getByPlaceholder(/scanner@/i).fill('scanner@annu-aman.in');
    await scannerPage.locator('input[type="password"]').fill('Scanner@1234');
    await scannerPage.getByRole('button', { name: /Sign In to Scanner/i }).click();
    await expect(scannerPage.getByText('Active Gatekeeper:')).toBeVisible();

    // First scan -> CHECKED_IN + live stats update
    await expect(scannerPage.getByText('Expected Plates')).toBeVisible();
    await scannerPage.getByPlaceholder('Paste QR token or pass code').fill(firstPassCode);
    await scannerPage.getByRole('button', { name: /Verify & Check In Guest/i }).click();
    await expect(scannerPage.getByText('CHECKED_IN')).toBeVisible();
    await expect(scannerPage.getByText('Welcome, Priya Nair!')).toBeVisible();
    await expect(scannerPage.getByText('Recent Check-Ins')).toBeVisible();

    // Re-scan same pass -> ALREADY_CHECKED_IN
    await scannerPage.getByPlaceholder('Paste QR token or pass code').fill(firstPassCode);
    await scannerPage.getByRole('button', { name: /Verify & Check In Guest/i }).click();
    await expect(scannerPage.getByText('ALREADY_CHECKED_IN')).toBeVisible();

    // Scan invalid code -> INVALID_PASS
    await scannerPage.getByPlaceholder('Paste QR token or pass code').fill('SL-INVALID-9999');
    await scannerPage.getByRole('button', { name: /Verify & Check In Guest/i }).click();
    await expect(scannerPage.getByText('INVALID_PASS')).toBeVisible();

    await scannerCtx.close();
    await guestCtx.close();
  });

  test('5. Guest CSV Upload, Guest Referral Login, Provenance Tracking & Revocation', async ({ browser }) => {
    const groomCtx = await browser.newContext();
    const groomPage = await groomCtx.newPage();
    await groomPage.goto(tenantPathUrl('annu-aman', '/couple/login'));
    await groomPage.getByPlaceholder(/groom@/i).fill('groom@annu-aman.in');
    await groomPage.locator('input[type="password"]').fill('Couple@1234');
    await groomPage.getByRole('button', { name: 'Sign In to Couple Studio' }).click();
    await expect(groomPage.getByText(/GROOM VIEW/i)).toBeVisible();

    // 1. Couple uploads CSV guest list
    await groomPage.getByRole('button', { name: /Guests & Requests/i }).click();
    const csvBuffer = Buffer.from('Name,Phone,Side,MaxParty\nRohan Mehta,9876500011,GROOM,3\n', 'utf8');
    await groomPage.locator('input[type="file"][accept*=".csv"]').setInputFiles({
      name: 'guests.csv',
      mimeType: 'text/csv',
      buffer: csvBuffer,
    });
    await expect(groomPage.getByText(/Imported 1 guests/i)).toBeVisible();
    await expect(groomPage.getByText('Rohan Mehta')).toBeVisible();
    await expect(groomPage.getByText('Couple Guest List', { exact: true }).first()).toBeVisible();

    // 2. Uploaded guest logs in and adds a referral guest
    const guestCtx = await browser.newContext();
    const guestPage = await guestCtx.newPage();
    await guestPage.goto(tenantPathUrl('annu-aman', '/'));
    await guestPage.getByPlaceholder('Full Name (e.g. Vikram Singh)').fill('Rohan Mehta');
    await guestPage.getByPlaceholder('Phone Number (e.g. 9876543210)').fill('9876500011');
    await guestPage.getByRole('button', { name: /Verify & Enter/i }).click();
    await expect(guestPage.getByText('Welcome, Rohan Mehta')).toBeVisible();

    await guestPage.getByPlaceholder(/Suresh Sharma/i).fill('Suresh Sharma');
    await guestPage.getByPlaceholder(/9876500099/i).fill('9876500099');
    await guestPage.getByRole('button', { name: /Add Referral Guest Login/i }).click();
    await expect(guestPage.getByText(/Suresh Sharma has been added via your referral/i)).toBeVisible();

    // 3. Referred guest logs in cleanly
    const refCtx = await browser.newContext();
    const refPage = await refCtx.newPage();
    await refPage.goto(tenantPathUrl('annu-aman', '/'));
    await refPage.getByPlaceholder('Full Name (e.g. Vikram Singh)').fill('Suresh Sharma');
    await refPage.getByPlaceholder('Phone Number (e.g. 9876543210)').fill('9876500099');
    await refPage.getByRole('button', { name: /Verify & Enter/i }).click();
    await expect(refPage.getByText('Welcome, Suresh Sharma')).toBeVisible();

    // 4. Couple refreshes Studio -> stays on Guests & Requests tab and sees "Who Referred Whom"
    await groomPage.reload();
    await expect(groomPage.getByText(/Referrer: Rohan Mehta/i)).toBeVisible();
    await expect(groomPage.getByText(/Referred by Rohan Mehta/i).first()).toBeVisible();

    const sureshRow = groomPage.locator('tr', { hasText: 'Suresh Sharma' });
    await sureshRow.getByRole('button', { name: 'Revoke' }).click();
    await expect(groomPage.getByText(/Revoked access for Suresh Sharma/i)).toBeVisible();

    // 5. Revoked guest loses active session & cannot log back in
    await refPage.reload();
    await expect(refPage.getByText('Welcome, Suresh Sharma')).not.toBeVisible();
    await refPage.getByPlaceholder('Full Name (e.g. Vikram Singh)').fill('Suresh Sharma');
    await refPage.getByPlaceholder('Phone Number (e.g. 9876543210)').fill('9876500099');
    await refPage.getByRole('button', { name: /Verify & Enter/i }).click();
    await expect(refPage.getByText(/revoked by the couple/i)).toBeVisible();

    await groomCtx.close();
    await guestCtx.close();
    await refCtx.close();
  });
});
