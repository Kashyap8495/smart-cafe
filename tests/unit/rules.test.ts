import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { effectivePermissions } from '@/constants/permissions';
import { canTransitionItem, canTransitionSession, deriveOrderStatus } from '@/lib/status';
import { verifySignature } from '@/modules/payments/service';

describe('status transitions', () => {
  it('follows the kitchen flow and blocks shortcuts', () => {
    expect(canTransitionItem('placed', 'accepted')).toBe(true);
    expect(canTransitionItem('placed', 'ready')).toBe(false);
    expect(canTransitionItem('served', 'cancelled')).toBe(false);
  });
  it('cannot free a table that has not been paid and cleaned', () => {
    expect(canTransitionSession('payment_pending', 'closed')).toBe(false);
    expect(canTransitionSession('paid', 'closed')).toBe(false);
    expect(canTransitionSession('cleaning', 'closed')).toBe(true);
  });
  it('derives the order status from its items', () => {
    expect(deriveOrderStatus(['ready', 'preparing'])).toBe('partially_ready');
    expect(deriveOrderStatus(['completed', 'cancelled'])).toBe('partially_cancelled');
    expect(deriveOrderStatus(['rejected', 'rejected'])).toBe('rejected');
    expect(deriveOrderStatus(['cancelled', 'ready'])).toBe('ready');
  });
});

describe('permissions', () => {
  it('keeps money away from the kitchen even if granted', () => {
    expect(effectivePermissions('kitchen', [{ key: 'reports.view', granted: true }])).toEqual(['kitchen.view', 'kitchen.operate']);
  });
  it('never lets a manager gain staff management', () => {
    expect(effectivePermissions('manager', [{ key: 'staff.manage', granted: true }])).not.toContain('staff.manage');
  });
  it('honours revocation', () => {
    expect(effectivePermissions('staff', [{ key: 'payments.collect', granted: false }])).not.toContain('payments.collect');
  });
});

describe('payment signatures', () => {
  const good = createHmac('sha256', 'secret').update('body').digest('hex');
  it('accepts only the exact HMAC', () => {
    expect(verifySignature('body', good, 'secret')).toBe(true);
    expect(verifySignature('body2', good, 'secret')).toBe(false);
    expect(verifySignature('body', 'short', 'secret')).toBe(false);
  });
});
