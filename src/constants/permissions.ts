export const PERMISSIONS = {
  'dashboard.view': 'View the business dashboard',
  'menu.manage': 'Manage menu, categories and add-ons',
  'tables.manage': 'Create and configure tables and QR codes',
  'tables.service': 'Serve tables, deliver food and clean tables',
  'orders.manage': 'View and modify all orders',
  'orders.create': 'Create manual orders',
  'orders.cancel': 'Cancel orders and items',
  'discounts.apply': 'Apply discounts and complimentary items',
  'kitchen.view': 'View the kitchen display',
  'kitchen.operate': 'Update food preparation status',
  'billing.manage': 'Manage bills and invoices',
  'payments.collect': 'Collect and confirm payments',
  'payments.refund': 'Initiate refunds',
  'inventory.manage': 'Manage inventory, recipes and suppliers',
  'expenses.manage': 'Manage expenses',
  'customers.view': 'View customer records',
  'customers.export': 'Export customer data',
  'offers.manage': 'Manage offers and coupons',
  'feedback.view': 'View customer feedback',
  'requests.manage': 'Handle customer service requests',
  'reports.view': 'View and export reports',
  'staff.manage': 'Manage staff accounts and permissions',
  'settings.manage': 'Change cafe settings',
  'audit.view': 'View activity logs',
} as const;

export type Permission = keyof typeof PERMISSIONS;
export type RoleKey = 'owner' | 'manager' | 'kitchen' | 'staff';

const ALL = Object.keys(PERMISSIONS) as Permission[];

export const ROLE_DEFAULTS: Record<RoleKey, Permission[]> = {
  owner: ALL,
  manager: [
    'dashboard.view', 'menu.manage', 'tables.manage', 'tables.service', 'orders.manage', 'orders.create',
    'orders.cancel', 'discounts.apply', 'kitchen.view', 'kitchen.operate', 'billing.manage', 'payments.collect',
    'inventory.manage', 'expenses.manage', 'requests.manage', 'reports.view', 'feedback.view',
  ],
  kitchen: ['kitchen.view', 'kitchen.operate'],
  staff: ['tables.service', 'orders.create', 'requests.manage', 'payments.collect'],
};

/** What the owner may grant each role. staff.manage is never grantable (no privilege escalation). */
export const GRANTABLE: Record<RoleKey, Permission[]> = {
  owner: [],
  manager: ALL.filter((p) => p !== 'staff.manage'),
  kitchen: ['kitchen.view', 'kitchen.operate'],
  staff: ['tables.service', 'orders.create', 'requests.manage', 'payments.collect', 'orders.cancel', 'discounts.apply', 'billing.manage', 'kitchen.view'],
};

export function effectivePermissions(role: RoleKey, overrides: { key: string; granted: boolean }[]): Permission[] {
  if (role === 'owner') return ALL;
  const set = new Set<Permission>(ROLE_DEFAULTS[role]);
  for (const o of overrides) {
    const key = o.key as Permission;
    if (!o.granted) set.delete(key);
    else if (GRANTABLE[role].includes(key)) set.add(key);
  }
  return [...set];
}

/** Permissions that open a page under /admin. */
const ADMIN_AREA: Permission[] = [
  'dashboard.view', 'menu.manage', 'tables.manage', 'orders.manage', 'billing.manage', 'inventory.manage', 'expenses.manage',
  'customers.view', 'offers.manage', 'feedback.view', 'reports.view', 'staff.manage', 'audit.view', 'settings.manage',
];
export const hasAdminAccess = (permissions: Permission[]) => permissions.some((p) => ADMIN_AREA.includes(p));

export const HOME_PATH: Record<RoleKey, string> = { owner: '/admin', manager: '/admin', kitchen: '/kitchen', staff: '/staff' };
