import ExcelJS from 'exceljs';
import { z } from 'zod';
import { sql } from '@/database';
import { forbidden, notFound } from '@/lib/errors';
import { fromPaise } from '@/lib/money';
import { addDays, localParts } from '@/lib/time';
import { getCafe } from '@/modules/cafe/service';
import { stockAlerts } from '@/modules/inventory/service';
import { renderPdf } from '@/modules/invoices/pdf';
import { flagDelayedOrders } from '@/modules/orders/service';
import { audit } from '@/server/audit';
import { can } from '@/server/auth';
import { route } from '@/server/router';
import { COLLECTED, LEDGER, range, REPORTS, type ColumnType } from './definitions';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const period = z.object({ from: day.optional(), to: day.optional() });

async function context(cafeId: string, query: { from?: string; to?: string }, defaultDays = 0) {
  const cafe = await getCafe();
  const today = localParts(new Date(), cafe.settings.timezone).date;
  const to = query.to ?? today;
  return { cafe, today, params: { cafeId, tz: cafe.settings.timezone, to, from: query.from ?? addDays(to, -defaultDays) } };
}

export async function runReport(key: string, params: Record<string, string>) {
  const def = Object.hasOwn(REPORTS, key) ? REPORTS[key] : undefined;
  if (!def) throw notFound('Report');
  const rows = await sql(def.query, params);
  const summary = (def.totals ?? []).map((k) => {
    const [, label, type] = def.columns.find((c) => c[0] === k)!;
    return { key: k, label, type: type ?? 'text', value: rows.reduce((n, r) => n + Number(r[k] ?? 0), 0) };
  });
  return { key, title: def.title, description: def.description, columns: def.columns.map(([k, label, type]) => ({ key: k, label, type: type ?? 'text' })), rows, summary, chart: def.chart ?? null };
}

function display(value: unknown, type: ColumnType, tz: string): string {
  if (value === null || value === undefined) return '';
  if (type === 'money') return (Number(value) < 0 ? '-' : '') + fromPaise(Math.abs(Number(value)));
  if (type === 'datetime') return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: tz }).format(new Date(value as string));
  return String(value);
}

/** Spreadsheet programs execute cells that start with these characters. */
const neutralize = (s: string) => (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s);

async function exportReport(report: Awaited<ReturnType<typeof runReport>>, format: 'csv' | 'xlsx' | 'pdf', tz: string, subtitle: string) {
  const name = `${report.key}-${subtitle.replace(/\s+/g, '')}`;
  const headers = (type: string, ext: string) => ({ 'content-type': type, 'content-disposition': `attachment; filename="${name}.${ext}"`, 'cache-control': 'no-store' });
  const cells = report.rows.map((r) => report.columns.map((c) => display(r[c.key], c.type, tz)));

  if (format === 'csv') {
    const esc = (s: string) => `"${neutralize(s).replace(/"/g, '""')}"`;
    const csv = [report.columns.map((c) => c.label), ...cells].map((row) => row.map(esc).join(',')).join('\r\n');
    return new Response(`﻿${csv}`, { headers: headers('text/csv; charset=utf-8', 'csv') });
  }
  if (format === 'xlsx') {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet(report.title.slice(0, 31));
    sheet.columns = report.columns.map((c) => ({ header: c.label, key: c.key, width: Math.max(14, c.label.length + 4), style: c.type === 'money' ? { numFmt: '#,##0.00' } : {} }));
    for (const r of report.rows) {
      sheet.addRow(
        Object.fromEntries(
          report.columns.map((c) => {
            const v = r[c.key];
            if (v === null || v === undefined) return [c.key, ''];
            if (c.type === 'money') return [c.key, Number(v) / 100];
            if (c.type === 'number') return [c.key, Number(v)];
            return [c.key, neutralize(display(v, c.type, tz))];
          }),
        ),
      );
    }
    sheet.getRow(1).font = { bold: true };
    return new Response(new Uint8Array(await book.xlsx.writeBuffer()), { headers: headers('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx') });
  }
  const bytes = await renderPdf({
    title: report.title,
    subtitle,
    landscape: report.columns.length > 5,
    table: { columns: report.columns.map((c) => ({ label: c.label, width: c.type === 'text' ? 120 : 75, align: c.type === 'money' || c.type === 'number' ? 'right' : undefined })), rows: cells },
    totals: report.summary.map((s) => [`Total ${s.label.toLowerCase()}`, s.type === 'money' ? `Rs. ${display(s.value, 'money', tz)}` : String(s.value)]),
  });
  return new Response(new Uint8Array(bytes), { headers: headers('application/pdf', 'pdf') });
}

export const reportRoutes = [
  route('GET', '/reports', { summary: 'Available reports', auth: 'staff', permission: 'reports.view' }, async () =>
    Object.entries(REPORTS).map(([key, r]) => ({ key, title: r.title, group: r.group, description: r.description })),
  ),

  route('GET', '/reports/:key', { summary: 'Run a report', auth: 'staff', permission: 'reports.view', query: period }, async ({ user, params, query }) => {
    if (params.key === 'customers' && !can(user, 'customers.view')) throw forbidden();
    const { params: p } = await context(user.cafeId, query, 29);
    return { ...(await runReport(params.key, p)), from: p.from, to: p.to };
  }),

  route('GET', '/reports/:key/export', { summary: 'Export a report as CSV, Excel or PDF', auth: 'staff', permission: 'reports.view', query: period.extend({ format: z.enum(['csv', 'xlsx', 'pdf']) }) }, async ({ user, params, query }) => {
    if (params.key === 'customers' && !can(user, 'customers.export')) throw forbidden('Only authorised users can export customer data');
    const { params: p } = await context(user.cafeId, query, 29);
    await audit(user, 'report.export', 'report', null, { key: params.key, format: query.format, from: p.from, to: p.to });
    return exportReport(await runReport(params.key, p), query.format, p.tz, `${p.from} to ${p.to}`);
  }),

  route('GET', '/dashboard', { summary: 'Business dashboard', auth: 'staff', permission: 'dashboard.view', query: period }, async ({ user, query }) => {
    const { cafe, params } = await context(user.cafeId, query);
    await flagDelayedOrders(cafe);
    const money = can(user, 'reports.view');
    const one = async <T extends object>(q: string) => (await sql<T>(q, params))[0];
    // Charts cover at least a week so a single-day selection still shows a trend.
    const chartParams = { ...params, from: params.from > addDays(params.to, -6) ? addDays(params.to, -6) : params.from };

    const [collections, orders, tables, pending, prep, spend, cogs, daily, monthly, hourly, methods, items, categories, statuses, recent, kitchen, activeTables, requests, feedback, simulated] = await Promise.all([
      one<{ net: number; online: number; cash: number; tax: number; bills: number; billTotal: number }>(
        `SELECT COALESCE(SUM(x.amount), 0)::bigint AS net,
           COALESCE(SUM(x.amount) FILTER (WHERE x.provider = 'razorpay'), 0)::bigint AS online,
           COALESCE(SUM(x.amount) FILTER (WHERE x.provider = 'cash'), 0)::bigint AS cash,
           COALESCE(SUM(ROUND(x.amount::numeric * i.tax_total / NULLIF(i.total, 0))), 0)::bigint AS tax,
           COUNT(DISTINCT x.invoice_id)::int AS bills, COALESCE(SUM(x.collected), 0)::bigint AS "billTotal"
         FROM (${LEDGER}) x JOIN invoices i ON i.id = x.invoice_id`,
      ),
      one<{ total: number; active: number; completed: number; cancelled: number; average: number }>(
        `SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE status IN ('placed','accepted','preparing','partially_ready','ready'))::int AS active,
           COUNT(*) FILTER (WHERE status IN ('served','completed','partially_cancelled'))::int AS completed,
           COUNT(*) FILTER (WHERE status IN ('cancelled','rejected'))::int AS cancelled,
           COALESCE(ROUND(AVG(total) FILTER (WHERE status NOT IN ('cancelled','rejected'))), 0)::bigint AS average
         FROM orders WHERE cafe_id = :cafeId AND ${range('created_at')}`,
      ),
      one<{ occupied: number; available: number }>(
        `SELECT COUNT(*) FILTER (WHERE status IN ('occupied','payment_pending'))::int AS occupied,
           COUNT(*) FILTER (WHERE status = 'available' AND is_active)::int AS available FROM cafe_tables WHERE cafe_id = :cafeId`,
      ),
      one<{ count: number; amount: number }>(
        `SELECT COUNT(*)::int AS count, COALESCE(SUM(total - amount_paid), 0)::bigint AS amount FROM invoices WHERE cafe_id = :cafeId AND status IN ('open','partially_paid')`,
      ),
      one<{ minutes: number }>(
        `SELECT COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (ready_at - accepted_at)) / 60)), 0)::int AS minutes FROM orders
         WHERE cafe_id = :cafeId AND ready_at IS NOT NULL AND accepted_at IS NOT NULL AND ${range('created_at')}`,
      ),
      one<{ total: number; operating: number }>(
        `SELECT COALESCE(SUM(e.amount), 0)::bigint AS total, COALESCE(SUM(e.amount) FILTER (WHERE NOT c.is_cogs), 0)::bigint AS operating
         FROM expenses e JOIN expense_categories c ON c.id = e.category_id WHERE e.cafe_id = :cafeId AND e.status = 'active' AND e.spent_on BETWEEN :from AND :to`,
      ),
      one<{ cost: number }>(`SELECT COALESCE(SUM(value), 0)::bigint AS cost FROM inventory_movements WHERE cafe_id = :cafeId AND type IN ('consumption','wastage','expired') AND ${range('created_at')}`),
      sql(
        `WITH days AS (SELECT CAST(generate_series(CAST(:from AS date), CAST(:to AS date), interval '1 day') AS date) AS day),
         sales AS (SELECT CAST(at AT TIME ZONE :tz AS date) AS day, SUM(amount) AS revenue FROM (${LEDGER}) x GROUP BY 1),
         spend AS (SELECT spent_on AS day, SUM(amount) AS expenses FROM expenses WHERE cafe_id = :cafeId AND status = 'active' GROUP BY 1)
         SELECT d.day, COALESCE(s.revenue, 0)::bigint AS revenue, COALESCE(e.expenses, 0)::bigint AS expenses
         FROM days d LEFT JOIN sales s USING (day) LEFT JOIN spend e USING (day) ORDER BY d.day`,
        chartParams,
      ),
      sql(
        `SELECT to_char(date_trunc('month', p.paid_at AT TIME ZONE :tz), 'YYYY-MM') AS month, SUM(p.amount - p.amount_refunded)::bigint AS revenue
         FROM payments p WHERE p.cafe_id = :cafeId AND ${COLLECTED} AND p.paid_at > now() - interval '6 months' GROUP BY 1 ORDER BY 1`,
        params,
      ),
      sql(`SELECT EXTRACT(HOUR FROM created_at AT TIME ZONE :tz)::int AS hour, COUNT(*)::int AS orders FROM orders WHERE cafe_id = :cafeId AND ${range('created_at')} GROUP BY 1 ORDER BY 1`, chartParams),
      sql(`SELECT method, SUM(amount)::bigint AS amount FROM (${LEDGER}) x GROUP BY 1 HAVING SUM(amount) > 0 ORDER BY 2 DESC`, chartParams),
      sql(
        `SELECT i.name, SUM(i.quantity)::int AS quantity FROM order_items i JOIN orders o ON o.id = i.order_id
         WHERE o.cafe_id = :cafeId AND i.status NOT IN ('cancelled','rejected') AND ${range('o.created_at')} GROUP BY 1 ORDER BY 2 DESC LIMIT 6`,
        chartParams,
      ),
      sql(
        `SELECT i.category_name AS name, SUM(i.line_total)::bigint AS value FROM order_items i JOIN orders o ON o.id = i.order_id
         WHERE o.cafe_id = :cafeId AND i.status NOT IN ('cancelled','rejected') AND ${range('o.created_at')} GROUP BY 1 ORDER BY 2 DESC`,
        chartParams,
      ),
      sql(`SELECT status, COUNT(*)::int AS count FROM orders WHERE cafe_id = :cafeId AND ${range('created_at')} GROUP BY 1 ORDER BY 2 DESC`, chartParams),
      sql(
        `SELECT o.id, o.order_number AS "orderNumber", o.status, o.total, o.created_at AS "createdAt", t.name AS "tableName"
         FROM orders o JOIN cafe_tables t ON t.id = o.table_id WHERE o.cafe_id = :cafeId ORDER BY o.created_at DESC LIMIT 7`,
        params,
      ),
      sql(`SELECT status, COUNT(*)::int AS count FROM order_items i WHERE status IN ('placed','accepted','preparing','ready') AND EXISTS (SELECT 1 FROM orders o WHERE o.id = i.order_id AND o.cafe_id = :cafeId) GROUP BY 1`, params),
      sql(`SELECT id, name, status, capacity FROM cafe_tables WHERE cafe_id = :cafeId AND is_active ORDER BY number`, params),
      sql(
        `SELECT r.id, r.type, r.status, r.created_at AS "createdAt", t.name AS "tableName" FROM service_requests r JOIN cafe_tables t ON t.id = r.table_id
         WHERE r.cafe_id = :cafeId AND r.status IN ('pending','acknowledged','in_progress') ORDER BY r.created_at LIMIT 6`,
        params,
      ),
      can(user, 'feedback.view') ? sql(`SELECT id, overall, comment, created_at AS "createdAt" FROM customer_feedback WHERE cafe_id = :cafeId ORDER BY created_at DESC LIMIT 4`, params) : [],
      one<{ amount: number; count: number }>(
        `SELECT COALESCE(SUM(amount), 0)::bigint AS amount, COUNT(*)::int AS count FROM payments WHERE cafe_id = :cafeId AND is_simulated AND status IN ('successful','partially_refunded','refunded') AND ${range('paid_at')}`,
      ),
    ]);

    return {
      from: params.from,
      to: params.to,
      metrics: {
        revenue: money ? collections.net : null,
        online: money ? collections.online : null,
        cash: money ? collections.cash : null,
        expenses: money ? spend.total : null,
        profit: money ? collections.net - collections.tax - cogs.cost - spend.operating : null,
        orders: orders.total,
        activeOrders: orders.active,
        completedOrders: orders.completed,
        cancelledOrders: orders.cancelled,
        occupiedTables: tables.occupied,
        availableTables: tables.available,
        pendingPayments: pending.count,
        pendingAmount: pending.amount,
        averageOrder: orders.average,
        averageBill: collections.bills ? Math.round(collections.billTotal / collections.bills) : 0,
        prepMinutes: prep.minutes,
        simulated: simulated.count ? simulated.amount : 0,
      },
      charts: { daily: money ? daily : [], monthly: money ? monthly : [], hourly, methods: money ? methods : [], items, categories: money ? categories : [], statuses },
      recent,
      kitchen,
      tables: activeTables,
      requests,
      feedback,
      lowStock: can(user, 'inventory.manage') ? (await stockAlerts(user.cafeId)).slice(0, 6) : [],
    };
  }),
];
