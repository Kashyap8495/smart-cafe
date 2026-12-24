/** Table QR codes (preview, PNG, printable PDF, regeneration) and the payment provider webhook. */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import { env } from '@/config/env';
import { db, tx } from '@/database';
import { notFound } from '@/lib/errors';
import { getCafe } from '@/modules/cafe/service';
import { pdfSafe } from '@/modules/invoices/pdf';
import { handleWebhook } from '@/modules/payments/service';
import { audit } from '@/server/audit';
import { randomToken, sha256 } from '@/server/auth';
import { ALL_INTERNAL, publish } from '@/server/events';
import { route } from '@/server/router';
import { revokeGuests } from './sessions';

const menuUrl = (token: string) => `${env().NEXT_PUBLIC_APP_URL.replace(/\/$/, '')}/menu/table/${token}`;
const png = (token: string) => QRCode.toBuffer(menuUrl(token), { width: 1024, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#263A29', light: '#FFFFFF' } });

async function tableOf(cafeId: string, id: string) {
  const table = await db().CafeTables.findOne({ where: { id, cafeId } });
  if (!table) throw notFound('Table');
  return table;
}

/** One A6 table tent card per table. */
async function cards(tables: { name: string; qrToken: string }[]) {
  const cafe = await getCafe();
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const [width, height] = [298, 420];
  for (const table of tables) {
    const page = pdf.addPage([width, height]);
    const center = (text: string, y: number, size: number, f = font, color = rgb(0.14, 0.14, 0.14)) => {
      const safe = pdfSafe(text);
      page.drawText(safe, { x: (width - f.widthOfTextAtSize(safe, size)) / 2, y, size, font: f, color });
    };
    center(cafe.name, height - 46, 17, bold, rgb(0.15, 0.23, 0.16));
    center('Scan to view the menu and order', height - 66, 10);
    page.drawImage(await pdf.embedPng(await png(table.qrToken)), { x: 39, y: 100, width: 220, height: 220 });
    center(table.name, 64, 26, bold, rgb(0.42, 0.26, 0.15));
    center('No app needed. Pay at your table.', 38, 9);
  }
  return new Uint8Array(await pdf.save());
}

const file = (data: Uint8Array, type: string, name: string, disposition = 'attachment') =>
  new Response(data as Uint8Array<ArrayBuffer>, { headers: { 'content-type': type, 'content-disposition': `${disposition}; filename="${name}"`, 'cache-control': 'private, no-store' } });

export const tableRoutes = [
  route('GET', '/tables/:id/qr', { summary: 'QR code image for a table', auth: 'staff', permission: 'tables.manage' }, async ({ user, params }) => {
    const table = await tableOf(user.cafeId, params.id);
    return file(new Uint8Array(await png(table.qrToken)), 'image/png', `table-${table.number}-qr.png`, 'inline');
  }),
  route('GET', '/tables/:id/qr-pdf', { summary: 'Printable QR card for a table', auth: 'staff', permission: 'tables.manage' }, async ({ user, params }) => {
    const table = await tableOf(user.cafeId, params.id);
    return file(await cards([table]), 'application/pdf', `table-${table.number}-qr.pdf`);
  }),
  route('GET', '/table-qr-sheet', { summary: 'Printable QR cards for every active table', auth: 'staff', permission: 'tables.manage' }, async ({ user }) => {
    const tables = await db().CafeTables.findAll({ where: { cafeId: user.cafeId, isActive: true }, order: [['number', 'ASC']] });
    return file(await cards(tables), 'application/pdf', 'table-qr-codes.pdf');
  }),
  route('POST', '/tables/:id/regenerate-qr', { summary: 'Replace a table QR code; old codes and guest sessions stop working', auth: 'staff', permission: 'tables.manage' }, async ({ user, params }) => {
    await tx(async (t) => {
      const table = await db().CafeTables.findOne({ where: { id: params.id, cafeId: user.cafeId }, transaction: t, lock: t.LOCK.UPDATE });
      if (!table) throw notFound('Table');
      await table.update({ qrToken: randomToken(18) }, { transaction: t });
      await revokeGuests(table.id, t);
      await audit(user, 'table.regenerate_qr', 'table', table.id, {}, t);
    });
    await publish(ALL_INTERNAL, 'table:updated', { tableId: params.id });
  }),

  // Authenticated by the HMAC signature over the raw body, not by cookies or origin.
  route('POST', '/payments/webhook', { summary: 'Razorpay webhook (signed)', auth: 'public', external: true }, ({ req }) =>
    req.text().then((raw) => handleWebhook(raw, req.headers.get('x-razorpay-signature') ?? '', req.headers.get('x-razorpay-event-id') ?? sha256(raw))),
  ),
];
