import { expect, test } from '@playwright/test';
import { fixtures, staffPage } from './helpers';

const SCREENS: [path: string, heading: string][] = [
  ['/admin', 'Dashboard'],
  ['/admin/orders', 'Orders'],
  ['/admin/tables', 'Tables & QR codes'],
  ['/admin/menu', 'Menu items'],
  ['/admin/categories', 'Categories & add-ons'],
  ['/admin/billing', 'Billing & payments'],
  ['/admin/inventory', 'Inventory'],
  ['/admin/expenses', 'Expenses'],
  ['/admin/customers', 'Customers'],
  ['/admin/offers', 'Offers & coupons'],
  ['/admin/feedback', 'Feedback'],
  ['/admin/reports', 'Reports'],
  ['/admin/staff', 'Staff'],
  ['/admin/activity', 'Activity log'],
  ['/admin/settings', 'Settings'],
];

test('every owner screen loads its data without errors', async ({ browser }) => {
  await fixtures();
  const problems: string[] = [];
  const page = await staffPage(browser, 'owner', problems);
  for (const [path, heading] of SCREENS) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible();
      await expect(page.getByLabel('Loading')).toHaveCount(0);
      await expect(page.getByText('Could not load this')).toHaveCount(0);
    });
  }
  expect(problems).toEqual([]);
});

test('the owner can create a menu item and see it on the guest menu', async ({ browser }) => {
  const { owner } = await fixtures();
  const problems: string[] = [];
  const page = await staffPage(browser, 'owner', problems);
  const name = `E2E Lemonade ${Date.now()}`;
  await page.goto('/admin/menu');
  await page.getByRole('button', { name: 'Add item' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Name *').fill(name);
  await form.getByLabel('Category *').selectOption({ index: 1 });
  await form.getByLabel('Base price (₹) *').fill('99.50');
  await form.getByRole('button', { name: 'Create item' }).click();
  await expect(page.getByText('Item saved')).toBeVisible();
  const menu = await owner.ok<{ items: { name: string; price: number }[] }>('GET', '/public/menu');
  expect(menu.items.find((i) => i.name === name)?.price).toBe(9950);
  // Leave the shared menu as it was.
  const found = await owner.ok<{ rows: { id: string }[] }>('GET', `/admin/menu-items?q=${encodeURIComponent(name)}`);
  await owner.ok('DELETE', `/admin/menu-items/${found.rows[0].id}`);
  expect(problems).toEqual([]);
});
