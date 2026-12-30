/**
 * The only list of permissions. The database holds which role has which; docs/PERMISSION_MATRIX.md is generated from here.
 * "sensitive" ones also need a proof of identity from the last 10 minutes.
 */
export const PERMISSIONS = {
  'dashboard.read': { action: 'View', text: 'Dashboard numbers' },
  'catalog.read': { action: 'View', text: 'Products, variants, categories' },
  'catalog.write': { action: 'Create, update', text: 'Products, variants, categories, media' },
  'catalog.publish': { action: 'Approve', text: 'Publish and archive products' },
  'catalog.import': { action: 'Import', text: 'Products from Excel' },
  'prices.write': { action: 'Update', text: 'Selling prices' },
  'costs.read': { action: 'View', text: 'Buying price and profit' },
  'costs.write': { action: 'Update', text: 'Buying prices' },
  'inventory.read': { action: 'View', text: 'Stock and its history' },
  'inventory.adjust': { action: 'Update', text: 'Correct stock with a reason' },
  'purchases.manage': { action: 'Manage', text: 'Suppliers, purchases, goods receipt' },
  'orders.read': { action: 'View', text: 'Orders' },
  'orders.create': { action: 'Create', text: 'Record an in-store sale' },
  'orders.fulfil': { action: 'Update', text: 'Prepare and ship' },
  'orders.cancel': { action: 'Cancel', text: 'Cancel an order' },
  'orders.export': { action: 'Export', text: 'Orders to Excel', sensitive: true },
  'customers.read': { action: 'View', text: 'Customers, contact details masked' },
  'customers.pii': { action: 'View', text: 'Full phone and address' },
  'customers.manage': { action: 'Update', text: 'Block, unblock, end sessions' },
  'customers.export': { action: 'Export', text: 'Customer list', sensitive: true },
  'returns.manage': { action: 'Approve, reject', text: 'Returns and exchanges' },
  'payments.read': { action: 'View', text: 'Payments and reconciliation' },
  'refunds.request': { action: 'Create', text: 'Ask for a refund' },
  'refunds.approve': { action: 'Refund', text: 'Approve a refund asked for by someone else', sensitive: true },
  'expenses.manage': { action: 'Manage', text: 'Expenses' },
  'reports.read': { action: 'View', text: 'Sales, stock and customer reports' },
  'reports.export': { action: 'Export', text: 'Reports to Excel', sensitive: true },
  'coupons.manage': { action: 'Manage', text: 'Coupons and festivals' },
  'content.write': { action: 'Create, update', text: 'Drafts of pages and homepage' },
  'content.publish': { action: 'Approve, restore', text: 'Publish and roll back content' },
  'reviews.moderate': { action: 'Approve, reject', text: 'Reviews' },
  'messages.manage': { action: 'Manage', text: 'SMS texts and delivery log' },
  'staff.manage': { action: 'Manage', text: 'Invite, change role, suspend, reset access', sensitive: true },
  'roles.manage': { action: 'Manage', text: 'What each role may do', sensitive: true },
  'settings.write': { action: 'Update', text: 'Store settings', sensitive: true },
  'audit.read': { action: 'View', text: 'Audit trail and security events' },
} as const satisfies Record<string, { action: string; text: string; sensitive?: true }>

export type Permission = keyof typeof PERMISSIONS
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[]
export const isPermission = (v: string): v is Permission => Object.hasOwn(PERMISSIONS, v)
export const isSensitive = (p: Permission) => 'sensitive' in PERMISSIONS[p]

/** Only the owner may ever hold these: whoever has them can give themselves everything else. */
export const OWNER_ONLY: ReadonlySet<Permission> = new Set(['staff.manage', 'roles.manage'])

/** Starting rights, written once by the migration. After that the owner's changes in the database count. */
export const DEFAULT_ROLES: Record<string, Permission[]> = {
  manager: ALL_PERMISSIONS.filter((p) => !OWNER_ONLY.has(p) && !['settings.write', 'refunds.approve', 'costs.read', 'costs.write', 'customers.export', 'expenses.manage'].includes(p)),
  catalog: ['dashboard.read', 'catalog.read', 'catalog.write', 'catalog.publish', 'catalog.import', 'prices.write', 'inventory.read'],
  warehouse: ['dashboard.read', 'catalog.read', 'inventory.read', 'inventory.adjust', 'purchases.manage', 'orders.read', 'orders.create', 'orders.fulfil', 'customers.pii'],
  support: ['dashboard.read', 'catalog.read', 'inventory.read', 'orders.read', 'orders.create', 'orders.cancel', 'customers.read', 'customers.pii', 'returns.manage', 'payments.read', 'refunds.request', 'reviews.moderate'],
  finance: ['dashboard.read', 'catalog.read', 'costs.read', 'costs.write', 'orders.read', 'payments.read', 'refunds.request', 'refunds.approve', 'expenses.manage', 'purchases.manage', 'reports.read', 'reports.export', 'orders.export'],
  content: ['dashboard.read', 'catalog.read', 'content.write', 'content.publish', 'reviews.moderate', 'coupons.manage', 'messages.manage'],
  auditor: ['dashboard.read', 'catalog.read', 'inventory.read', 'orders.read', 'customers.read', 'payments.read', 'reports.read', 'audit.read'],
}
