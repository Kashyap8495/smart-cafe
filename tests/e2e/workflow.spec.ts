import { expect, test } from '@playwright/test';
import { fixtures, PHONE, staffPage, watch } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any -- API fixtures */
test('a guest orders, the kitchen cooks, staff serve, collect cash and free the table', async ({ browser }) => {
  const { table, menu } = await fixtures();
  const problems: string[] = [];
  const plain = menu.items.find((i: any) => i.available && !i.variants.length && !i.addonGroups.length);
  const sized = menu.items.find((i: any) => i.available && i.variants.length && i.addonGroups.every((g: any) => g.minSelect === 0));

  const guestContext = await browser.newContext(PHONE);
  const guest = await guestContext.newPage();
  watch(guest, problems);
  await guest.goto(`/menu/table/${table.qrToken}`);
  await expect(guest.getByText(table.name).first()).toBeVisible();
  expect(await guest.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await test.step('add a plain item and a sized item to the cart', async () => {
    await guest.getByRole('button', { name: 'Search the menu' }).first().click();
    await guest.getByRole('searchbox', { name: 'Search the menu' }).or(guest.getByRole('combobox', { name: 'Search the menu' })).fill(plain.name);
    await guest.getByRole('button', { name: `Add ${plain.name}`, exact: true }).first().click();
    await guest.getByRole('searchbox', { name: 'Search the menu' }).or(guest.getByRole('combobox', { name: 'Search the menu' })).fill(sized.name);
    await guest.getByRole('button', { name: `View ${sized.name}`, exact: true }).first().click();
    await guest.getByRole('dialog').getByRole('button', { name: /^Add to cart/ }).click();
  });

  const orderNumber = await test.step('place the order with name and mobile', async () => {
    await guest.getByRole('button', { name: /View Cart/ }).click();
    await guest.getByRole('button', { name: /^Place order/ }).click();
    await guest.getByLabel('Name').fill('Asha Patel');
    await guest.getByLabel('Mobile number').fill('9876501234');
    // A double tap must not create a second order.
    await guest.getByRole('button', { name: 'Place order', exact: true }).dblclick();
    const done = guest.getByRole('dialog').filter({ hasText: 'Order placed!' });
    const number = /#(\d+)/.exec(await done.innerText())![1];
    await done.getByRole('button', { name: 'Track my order' }).click();
    await expect(guest.getByRole('heading', { name: /Order #/ })).toHaveCount(1);
    return number;
  });

  await test.step('kitchen accepts, prepares and finishes the order', async () => {
    const kitchen = await staffPage(browser, 'kitchen', problems);
    await expect(kitchen).toHaveURL(/kitchen/);
    const ticket = kitchen.locator(`[data-order="${orderNumber}"]`);
    await expect(ticket).toContainText(table.name);
    await expect(ticket).not.toContainText('₹');
    for (const action of ['Accept', 'Start preparing', 'Mark ready']) await ticket.getByRole('button', { name: action, exact: true }).click();
    await expect(kitchen.getByRole('region', { name: 'Ready' }).locator(`[data-order="${orderNumber}"]`)).toBeVisible();
    await kitchen.goto('/admin');
    await expect(kitchen).toHaveURL(/kitchen/);
    await kitchen.context().close();
  });

  await expect(guest.getByText('Ready').first()).toBeVisible();
  const staff = await staffPage(browser, 'staff', problems, PHONE);

  await test.step('staff serves the food', async () => {
    const tabs = staff.getByRole('navigation', { name: 'Staff sections' });
    await tabs.getByRole('button', { name: /Orders/ }).click();
    const card = staff.getByRole('listitem').filter({ hasText: `${table.name} · #${orderNumber}` }).first();
    await card.getByRole('button', { name: /Serve all ready/ }).click();
    await expect(staff.getByText(`${table.name} · #${orderNumber}`)).toHaveCount(0);
  });

  await test.step('guest asks for the bill and chooses cash', async () => {
    await guest.getByRole('navigation', { name: 'Table' }).getByRole('button', { name: 'Bill' }).click();
    await guest.getByRole('button', { name: 'Request final bill' }).click();
    await guest.getByRole('button', { name: 'Pay cash at table' }).click();
    await expect(guest.getByText(/Please pay .* in cash/)).toBeVisible();
    await expect(guest.getByRole('button', { name: /Confirm cash/ })).toHaveCount(0);
  });

  await test.step('staff confirms the cash', async () => {
    await staff.getByRole('navigation', { name: 'Staff sections' }).getByRole('button', { name: /Cash/ }).click();
    const card = staff.locator('main > ul > li').filter({ hasText: table.name });
    await card.getByRole('button', { name: 'Confirm cash received' }).click();
    await expect(staff.locator('main > ul > li').filter({ hasText: table.name })).toHaveCount(0);
  });

  await test.step('guest sees the paid bill and invoice', async () => {
    await expect(guest.getByText('Paid in full. Thank you!')).toBeVisible();
    await guest.getByRole('link', { name: /View invoice/ }).click();
    await expect(guest.getByText(/Total payable/)).toBeVisible();
    await expect(guest.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', /wa\.me/);
    await guest.goBack();
  });

  await test.step('staff cleans and frees the table', async () => {
    await staff.getByRole('navigation', { name: 'Staff sections' }).getByRole('button', { name: /Tables/ }).click();
    await staff.getByRole('button', { name: new RegExp(table.name) }).click();
    await staff.getByRole('button', { name: /start cleaning/ }).click();
    await staff.getByRole('button', { name: /Cleaning done/ }).click();
    await expect(staff.getByText('No guests at this table')).toBeVisible();
    await staff.context().close();
  });

  await test.step('guest leaves feedback', async () => {
    await guest.getByRole('button', { name: 'Overall: 5 stars' }).click();
    await guest.getByRole('button', { name: 'Send feedback' }).click();
    await expect(guest.getByText('Thank you for your feedback!')).toBeVisible();
  });

  await guestContext.close();
  expect(problems).toEqual([]);
});

test('an unknown QR code is refused politely', async ({ page }) => {
  await page.goto('/menu/table/this-token-does-not-exist');
  await expect(page.getByRole('heading', { name: 'We could not open your table' })).toBeVisible();
});
