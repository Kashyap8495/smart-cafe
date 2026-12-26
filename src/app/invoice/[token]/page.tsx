import { Logo } from '@/components/shared/logo';
import { notFound } from 'next/navigation';
import { env } from '@/config/env';
import { formatMoney } from '@/lib/money';
import { AppError } from '@/lib/errors';
import { getInvoice } from '@/modules/invoices/service';
import { InvoiceActions } from './actions';

export const metadata = { title: 'Invoice', robots: { index: false }, referrer: 'no-referrer' as const };
export const dynamic = 'force-dynamic';

/** Reachable only with the unguessable share token printed on the bill. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invoice = await getInvoice({ shareToken: token }).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const money = (n: number) => formatMoney(n, invoice.currency);
  const when = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: invoice.timezone }).format(invoice.finalizedAt ?? invoice.createdAt);
  const row = (label: string, value: string, strong?: boolean) => (
    <div key={label} className={`flex justify-between ${strong ? 'text-lg font-bold' : ''}`}><dt>{label}</dt><dd className="tabular-nums">{value}</dd></div>
  );

  return (
    <main className="mx-auto max-w-2xl p-3 py-6 print:max-w-none print:p-0">
      <InvoiceActions
        pdf={`/api/v1/public/invoices/${token}/pdf`}
        shareText={`${invoice.cafe.name} invoice ${invoice.invoiceNumber}: ${money(invoice.total)} ${env().NEXT_PUBLIC_APP_URL.replace(/\/$/, '')}/invoice/${token}`}
      />
      <article className="rounded-2xl border bg-white p-5 text-sm text-neutral-900 print:border-0">
        <header className="border-b pb-3 text-center">
          <Logo variant="full" size={96} alt="" className="mx-auto mb-2" />
          <h1 className="font-display text-2xl font-semibold">{invoice.cafe.name}</h1>
          <p>{invoice.cafe.address}</p>
          <p>{[invoice.cafe.phone, invoice.cafe.email].filter(Boolean).join(' · ')}</p>
          {invoice.cafe.gstin && <p>GSTIN: {invoice.cafe.gstin}</p>}
        </header>
        <div className="flex flex-wrap justify-between gap-2 py-3">
          <p><strong>{invoice.status === 'void' ? 'VOID · ' : ''}Invoice {invoice.invoiceNumber}</strong><br />{when}</p>
          <p className="text-right">{invoice.tableLabel}<br />Orders {invoice.orderRefs.map((n) => `#${n}`).join(', ')}{invoice.customerName && <><br />{invoice.customerName}</>}</p>
        </div>
        <table className="w-full border-y">
          <thead><tr className="border-b text-left"><th className="py-1">Item</th><th className="py-1 text-right">Qty</th><th className="py-1 text-right">Rate</th><th className="py-1 text-right">Amount</th></tr></thead>
          <tbody>
            {invoice.items.map((i) => (
              <tr key={i.id} className="align-top">
                <td className="py-1">{i.name}{i.variantName ? ` (${i.variantName})` : ''}{i.addons && <span className="block text-xs text-neutral-600">+ {i.addons}</span>}{i.isComplimentary && <span className="block text-xs">Complimentary</span>}</td>
                <td className="py-1 text-right">{i.quantity}</td>
                <td className="py-1 text-right">{money(i.unitPrice)}</td>
                <td className="py-1 text-right">{money(i.lineSubtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="ml-auto mt-3 max-w-72 space-y-1">
          {row('Subtotal', money(invoice.subtotal))}
          {invoice.discountLines.map((d) => row(d.label, `− ${money(d.amount)}`))}
          {row(`CGST${invoice.taxInclusive ? ' (included)' : ''}`, money(invoice.cgst))}
          {row(`SGST${invoice.taxInclusive ? ' (included)' : ''}`, money(invoice.sgst))}
          {invoice.rounding !== 0 && row('Rounding', money(invoice.rounding))}
          {row('Total payable', money(invoice.total), true)}
          {row('Paid', money(invoice.amountPaid))}
          {row('Balance', money(invoice.remaining))}
          {invoice.amountRefunded > 0 && row('Refunded', money(invoice.amountRefunded))}
        </dl>
        <ul className="mt-3 border-t pt-2">
          {invoice.payments.map((p) => <li key={p.id}>Paid by {p.method}{p.isSimulated ? ' (SIMULATED, no real money)' : ''}: {money(p.amount)}</li>)}
        </ul>
        <p className="mt-4 text-center text-neutral-600">Thank you for visiting.</p>
      </article>
    </main>
  );
}
