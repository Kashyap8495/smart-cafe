import { expect, type Browser, type Page } from '@playwright/test';
import { Client } from '../helpers/client';
import { TEST_PASSWORD } from '../helpers/server';

export const APP = 'http://localhost:3101';
export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/* eslint-disable @typescript-eslint/no-explicit-any -- API fixtures */
export async function fixtures() {
  const owner = new Client(APP);
  await owner.ok('POST', '/auth/login', { email: 'owner@dailybrew.example', password: TEST_PASSWORD });
  await owner.ok('PATCH', '/settings', {
    hours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, opensAt: '00:00', closesAt: '23:59', isClosed: false })),
    holidays: [],
    requireSessionActivation: false,
    minOrderAmount: 0,
  });
  const { rows } = await owner.ok<any>('GET', '/admin/r/tables?pageSize=500');
  const number = Math.max(...rows.map((t: any) => t.number)) + 1;
  const name = `E2E table ${number}`;
  const { id } = await owner.ok<any>('POST', '/admin/r/tables', { number, name, capacity: 2 });
  const table = (await owner.ok<any>('GET', '/admin/r/tables?pageSize=500')).rows.find((t: any) => t.id === id);
  const menu = await owner.ok<any>('GET', '/public/menu');
  return { owner, table: table as { id: string; name: string; qrToken: string }, menu };
}

/** Fails the test on uncaught browser errors and server errors. */
export function watch(page: Page, problems: string[]) {
  page.on('pageerror', (e) => problems.push(`${page.url()}: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`);
  });
}

export async function staffPage(browser: Browser, role: string, problems: string[], options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  watch(page, problems);
  await page.goto('/auth/login');
  await page.getByLabel('Email').fill(`${role}@dailybrew.example`);
  await page.getByLabel('Password').fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/auth\/login/);
  return page;
}
