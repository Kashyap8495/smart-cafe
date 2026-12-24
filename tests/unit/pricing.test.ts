import { describe, expect, it } from 'vitest';
import { computeBill, type OfferRule, type PriceLine } from '@/lib/pricing';
import { unitPriceOf } from '@/modules/menu/service';
import { describeLine } from '@/components/customer/cart-store';
import type { MenuItem } from '@/modules/menu/service';

const line = (over: Partial<PriceLine> = {}): PriceLine => ({ key: 'a', menuItemId: 'm1', categoryId: 'c1', unitPrice: 10000, quantity: 1, taxRateBps: 500, ...over });
const offer = (over: Partial<OfferRule>): OfferRule => ({
  id: 'o', name: 'Offer', type: 'percentage', valueType: 'percentage', value: 1000, couponCode: null,
  startsAt: new Date(0), endsAt: new Date('2100-01-01'), happyFrom: null, happyTo: null, minOrderAmount: 0,
  maxDiscount: null, usageLimit: null, usedCount: 0, itemIds: [], categoryIds: [], stackable: false, isActive: true, ...over,
});
const base = { taxInclusive: false, rounding: 'none' as const };

describe('item prices', () => {
  const item = {
    price: 20000, discountPrice: 18000, available: true,
    variants: [{ id: 'v', name: 'Large', price: 30000, isAvailable: true }],
    addonGroups: [{ addons: [{ id: 'x', price: 3000, isAvailable: true }] }],
  } as unknown as MenuItem;
  it('uses the variant price and carries the item discount over', () => expect(unitPriceOf(item, { price: 30000 })).toBe(28000));
  it('adds add-on prices', () => {
    const d = describeLine(item, { key: '', menuItemId: 'm', variantId: 'v', addonIds: ['x'], instructions: '', quantity: 1 });
    expect(d.unit).toBe(31000);
    expect(d.missing).toBe(false);
  });
  it('flags an add-on that no longer exists', () => {
    expect(describeLine(item, { key: '', menuItemId: 'm', variantId: 'v', addonIds: ['gone'], instructions: '', quantity: 1 }).missing).toBe(true);
  });
});

describe('tax and rounding', () => {
  it('adds GST on top and splits it into CGST and SGST', () => {
    const b = computeBill({ ...base, lines: [line({ quantity: 2 })] });
    expect([b.subtotal, b.cgst, b.sgst, b.total]).toEqual([20000, 500, 500, 21000]);
  });
  it('extracts included GST without changing the price', () => {
    const b = computeBill({ ...base, taxInclusive: true, lines: [line({ unitPrice: 10500 })] });
    expect(b.total).toBe(10500);
    expect(b.taxTotal).toBe(500);
  });
  it('rounds the payable amount to the nearest rupee and records the difference', () => {
    const b = computeBill({ ...base, rounding: 'nearest_rupee', lines: [line({ unitPrice: 9999 })] });
    expect(b.total % 100).toBe(0);
    expect(b.taxableTotal + b.taxTotal + b.rounding).toBe(b.total);
  });
});

describe('discounts and offers', () => {
  it('applies a manual percentage discount before tax', () => {
    const b = computeBill({ ...base, lines: [line()], manualDiscounts: [{ id: 'd', type: 'percentage', value: 1000, reason: 'Regular' }] });
    expect([b.discountTotal, b.total]).toEqual([1000, 9450]);
  });
  it('never discounts below zero', () => {
    const b = computeBill({ ...base, lines: [line()], manualDiscounts: [{ id: 'd', type: 'fixed', value: 999999, reason: 'x' }] });
    expect(b.total).toBe(0);
  });
  it('only applies a coupon offer when the code is entered', () => {
    const offers = [offer({ couponCode: 'SAVE' })];
    expect(computeBill({ ...base, lines: [line()], offers }).discountTotal).toBe(0);
    expect(computeBill({ ...base, lines: [line()], offers, couponCode: 'SAVE' }).discountTotal).toBe(1000);
  });
  it('honours minimum bill and maximum discount', () => {
    expect(computeBill({ ...base, lines: [line()], offers: [offer({ minOrderAmount: 20000 })] }).discountTotal).toBe(0);
    expect(computeBill({ ...base, lines: [line({ quantity: 10 })], offers: [offer({ maxDiscount: 2500 })] }).discountTotal).toBe(2500);
  });
  it('gives the cheaper unit free on buy one get one', () => {
    const b = computeBill({ ...base, lines: [line({ quantity: 3 })], offers: [offer({ type: 'bogo', itemIds: ['m1'] })] });
    expect(b.discountTotal).toBe(10000);
  });
  it('takes the best of non-stacking offers', () => {
    const b = computeBill({ ...base, lines: [line()], offers: [offer({ id: '1', value: 1000 }), offer({ id: '2', value: 2000 })] });
    expect(b.discountTotal).toBe(2000);
  });
  it('charges nothing for complimentary items', () => expect(computeBill({ ...base, lines: [line({ complimentary: true })] }).total).toBe(0));
  it('ignores expired and used-up offers', () => {
    const offers = [offer({ endsAt: new Date(1) }), offer({ usageLimit: 1, usedCount: 1 })];
    expect(computeBill({ ...base, lines: [line()], offers }).discountTotal).toBe(0);
  });
});
