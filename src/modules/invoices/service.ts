import { db } from '@/database';
import { notFound } from '@/lib/errors';
import { fromPaise } from '@/lib/money';
import { getCafe } from '@/modules/cafe/service';
import { renderPdf } from './pdf';

export async function getInvoice(where: { id: string; cafeId: string } | { shareToken: string }) {
  const invoice = await db().Invoices.findOne({ where });
  if (!invoice) throw notFound('Invoice');
  const [items, payments, orders, cafe] = await Promise.all([
    db().InvoiceItems.findAll({ where: { invoiceId: invoice.id }, order: [['orderNumber', 'ASC'], ['createdAt', 'ASC']] }),
    db().Payments.findAll({ where: { invoiceId: invoice.id, status: ['successful', 'partially_refunded', 'refunded'] }, order: [['paidAt', 'ASC']] }),
    db().Orders.findAll({ where: { tableSessionId: invoice.tableSessionId }, attributes: ['orderNumber'], order: [['orderNumber', 'ASC']] }),
    getCafe(),
  ]);
  const snapshot = invoice.cafeSnapshot as { name: string; address: string; phone: string; email: string; gstin: string };
  return {
    ...invoice.get({ plain: true }),
    cafe: snapshot,
    currency: cafe.settings.currency,
    logoUrl: cafe.settings.logoUrl,
    timezone: cafe.settings.timezone,
    orderRefs: orders.map((o) => o.orderNumber),
    remaining: Math.max(0, invoice.total - invoice.amountPaid),
    discountLines: invoice.discountLines as { label: string; amount: number }[],
    items: items.map((i) => i.get({ plain: true })),
    payments: payments.map((p) => ({ id: p.id, method: p.method, amount: p.amount, amountRefunded: p.amountRefunded, paidAt: p.paidAt, isSimulated: p.isSimulated, changeDue: p.changeDue })),
  };
}

export type InvoiceView = Awaited<ReturnType<typeof getInvoice>>;

export async function invoicePdf(invoice: InvoiceView) {
  const money = (n: number) => `Rs. ${fromPaise(n)}`;
  const when = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: invoice.timezone }).format(invoice.finalizedAt ?? invoice.createdAt);
  return renderPdf({
    title: invoice.cafe.name,
    subtitle: [invoice.cafe.address, invoice.cafe.phone, invoice.cafe.email].filter(Boolean).join('  |  '),
    headerLines: [
      ...(invoice.cafe.gstin ? [`GSTIN: ${invoice.cafe.gstin}`] : []),
      `${invoice.status === 'void' ? 'VOID ' : ''}Tax Invoice ${invoice.invoiceNumber}    Date: ${when}`,
      `Table: ${invoice.tableLabel}    Orders: ${invoice.orderRefs.map((n) => `#${n}`).join(', ')}`,
      ...(invoice.customerName ? [`Customer: ${invoice.customerName}${invoice.customerMobile ? ` (${invoice.customerMobile})` : ''}`] : []),
    ],
    table: {
      columns: [{ label: 'Item', width: 260 }, { label: 'Qty', width: 40, align: 'right' }, { label: 'Rate', width: 80, align: 'right' }, { label: 'Amount', width: 90, align: 'right' }],
      rows: invoice.items.map((i) => [
        `${i.name}${i.variantName ? ` (${i.variantName})` : ''}${i.addons ? ` + ${i.addons}` : ''}${i.isComplimentary ? ' [complimentary]' : ''}`,
        String(i.quantity),
        fromPaise(i.unitPrice),
        fromPaise(i.lineSubtotal),
      ]),
    },
    totals: [
      ['Subtotal', money(invoice.subtotal)],
      ...invoice.discountLines.map((d): [string, string] => [d.label, `- ${money(d.amount)}`]),
      [`CGST${invoice.taxInclusive ? ' (included)' : ''}`, money(invoice.cgst)],
      [`SGST${invoice.taxInclusive ? ' (included)' : ''}`, money(invoice.sgst)],
      ...(invoice.rounding ? [['Rounding', money(invoice.rounding)] as [string, string]] : []),
      ['Total payable', money(invoice.total), true],
      ['Amount paid', money(invoice.amountPaid)],
      ['Balance', money(invoice.remaining)],
      ...invoice.payments.map((p): [string, string] => [`Paid by ${p.method}${p.isSimulated ? ' (SIMULATED)' : ''}`, money(p.amount)]),
      ...(invoice.amountRefunded ? [['Refunded', money(invoice.amountRefunded)] as [string, string]] : []),
    ],
    footer: ['Thank you for visiting. This is a computer generated invoice.'],
  });
}
