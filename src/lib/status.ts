export const ITEM_STATUSES = ['placed', 'accepted', 'preparing', 'ready', 'served', 'completed', 'rejected', 'cancelled'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];
export type OrderStatus = ItemStatus | 'partially_ready' | 'partially_cancelled';
export type SessionStatus = 'active' | 'checkout_requested' | 'payment_pending' | 'paid' | 'cleaning' | 'closed';

const ITEM_TRANSITIONS: Record<ItemStatus, ItemStatus[]> = {
  placed: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['served', 'cancelled'],
  served: ['completed'],
  completed: [],
  rejected: [],
  cancelled: [],
};

export const canTransitionItem = (from: ItemStatus, to: ItemStatus) => ITEM_TRANSITIONS[from].includes(to);

const SESSION_TRANSITIONS: Record<SessionStatus, SessionStatus[]> = {
  active: ['checkout_requested', 'payment_pending', 'closed'],
  checkout_requested: ['active', 'payment_pending'],
  payment_pending: ['active', 'paid'],
  paid: ['cleaning'],
  cleaning: ['closed'],
  closed: [],
};

export const canTransitionSession = (from: SessionStatus, to: SessionStatus) => SESSION_TRANSITIONS[from].includes(to);

export const isDead = (s: ItemStatus) => s === 'cancelled' || s === 'rejected';

export function deriveOrderStatus(items: ItemStatus[]): OrderStatus {
  const live = items.filter((s) => !isDead(s));
  if (live.length === 0) return items.every((s) => s === 'rejected') ? 'rejected' : 'cancelled';
  const all = (...set: ItemStatus[]) => live.every((s) => set.includes(s));
  if (all('completed')) return live.length < items.length ? 'partially_cancelled' : 'completed';
  if (all('served', 'completed')) return 'served';
  if (all('ready', 'served', 'completed')) return 'ready';
  if (live.some((s) => s === 'ready' || s === 'served' || s === 'completed')) return 'partially_ready';
  if (live.some((s) => s === 'preparing')) return 'preparing';
  if (all('accepted')) return 'accepted';
  return 'placed';
}

export const STATUS_LABEL: Record<string, string> = {
  placed: 'Placed',
  accepted: 'Accepted',
  preparing: 'Preparing',
  partially_ready: 'Partially ready',
  ready: 'Ready',
  served: 'Served',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  partially_cancelled: 'Partially cancelled',
  active: 'Active',
  checkout_requested: 'Checkout requested',
  payment_pending: 'Payment pending',
  paid: 'Paid',
  cleaning: 'Cleaning',
  closed: 'Closed',
  available: 'Available',
  occupied: 'Occupied',
  maintenance: 'Maintenance',
  pending: 'Pending',
  processing: 'Processing',
  successful: 'Successful',
  failed: 'Failed',
  refunded: 'Refunded',
  partially_refunded: 'Partially refunded',
  partially_paid: 'Partially paid',
  open: 'Unpaid',
  void: 'Void',
  acknowledged: 'Acknowledged',
  in_progress: 'In progress',
};

export const REQUEST_LABEL: Record<string, string> = {
  call_staff: 'Call staff',
  water: 'Drinking water',
  tissue: 'Tissue paper',
  cutlery: 'Cutlery',
  cleaning: 'Table cleaning',
  bill: 'Final bill',
  cash_payment: 'Cash payment',
  other: 'Other assistance',
};
