/**
 * Every report is a column list and one query. Revenue always means money actually received: successful,
 * non-simulated payments, with refunds subtracted on the day they were processed.
 */
export type ColumnType = 'text' | 'money' | 'number' | 'date' | 'datetime';

export interface ReportDefinition {
  title: string;
  group: 'Sales' | 'Payments' | 'Operations' | 'Inventory' | 'Finance';
  description: string;
  columns: [key: string, label: string, type?: ColumnType][];
  query: string;
  /** Column keys to total in the summary cards. */
  totals?: string[];
  chart?: { x: string; y: string; kind: 'bar' | 'line' };
}

/** Index-friendly day range in the cafe timezone. */
export const range = (column: string) =>
  `${column} >= (CAST(:from AS date)::timestamp AT TIME ZONE :tz) AND ${column} < ((CAST(:to AS date) + 1)::timestamp AT TIME ZONE :tz)`;
const local = (column: string) => `(${column} AT TIME ZONE :tz)`;

export const COLLECTED = `p.status IN ('successful','partially_refunded','refunded') AND NOT p.is_simulated`;

/** One row per money movement: collections are positive, refunds negative. */
export const LEDGER = `
  SELECT p.paid_at AS at, p.amount, p.amount AS collected, 0::bigint AS refunded, p.invoice_id, p.method, p.provider
  FROM payments p WHERE p.cafe_id = :cafeId AND ${COLLECTED} AND ${range('p.paid_at')}
  UNION ALL
  SELECT r.processed_at, -r.amount, 0, r.amount, p.invoice_id, p.method, p.provider
  FROM refunds r JOIN payments p ON p.id = r.payment_id
  WHERE r.cafe_id = :cafeId AND r.status = 'successful' AND NOT p.is_simulated AND ${range('r.processed_at')}`;

const salesBy = (bucket: string, title: string, description: string): ReportDefinition => ({
  title,
  group: 'Sales',
  description,
  columns: [['period', 'Period', 'date'], ['invoices', 'Bills', 'number'], ['collected', 'Collected', 'money'], ['refunded', 'Refunded', 'money'], ['net', 'Net sales', 'money']],
  query: `SELECT CAST(date_trunc('${bucket}', ${local('at')}) AS date) AS period, COUNT(DISTINCT invoice_id)::int AS invoices,
      SUM(collected)::bigint AS collected, SUM(refunded)::bigint AS refunded, SUM(amount)::bigint AS net
    FROM (${LEDGER}) x GROUP BY 1 ORDER BY 1 DESC`,
  totals: ['invoices', 'collected', 'refunded', 'net'],
  chart: { x: 'period', y: 'net', kind: 'bar' },
});

const paymentList = (title: string, description: string, condition: string, dateColumn = 'p.paid_at'): ReportDefinition => ({
  title,
  group: 'Payments',
  description,
  columns: [['at', 'Date', 'datetime'], ['invoice', 'Invoice'], ['table', 'Table'], ['method', 'Method'], ['status', 'Status'], ['amount', 'Amount', 'money'], ['refunded', 'Refunded', 'money'], ['by', 'Confirmed by']],
  query: `SELECT ${dateColumn} AS at, i.invoice_number AS invoice, i.table_label AS table, p.method, p.status,
      p.amount, p.amount_refunded AS refunded, COALESCE(u.name, CASE p.provider WHEN 'razorpay' THEN 'Razorpay' ELSE '' END) AS by
    FROM payments p JOIN invoices i ON i.id = p.invoice_id LEFT JOIN users u ON u.id = p.confirmed_by
    WHERE p.cafe_id = :cafeId AND NOT p.is_simulated AND ${condition} AND ${range(dateColumn)} ORDER BY 1 DESC`,
  totals: ['amount', 'refunded'],
});

const soldItems = `order_items i JOIN orders o ON o.id = i.order_id JOIN table_sessions s ON s.id = o.table_session_id
  WHERE o.cafe_id = :cafeId AND i.status NOT IN ('cancelled','rejected') AND s.status IN ('paid','cleaning','closed') AND ${range('o.created_at')}`;

export const REPORTS: Record<string, ReportDefinition> = {
  'daily-sales': salesBy('day', 'Daily sales', 'Money received per day'),
  'weekly-sales': salesBy('week', 'Weekly sales', 'Money received per week (starting Monday)'),
  'monthly-sales': salesBy('month', 'Monthly sales', 'Money received per month'),
  'sales-range': {
    title: 'Sales by bill',
    group: 'Sales',
    description: 'Every paid bill in the selected date range',
    columns: [['at', 'Paid', 'datetime'], ['invoice', 'Invoice'], ['table', 'Table'], ['subtotal', 'Subtotal', 'money'], ['discount', 'Discount', 'money'], ['tax', 'Tax', 'money'], ['total', 'Total', 'money']],
    query: `SELECT finalized_at AS at, invoice_number AS invoice, table_label AS table, subtotal, discount_total AS discount, tax_total AS tax, total
      FROM invoices WHERE cafe_id = :cafeId AND status IN ('paid','partially_refunded','refunded') AND ${range('finalized_at')} ORDER BY 1 DESC`,
    totals: ['subtotal', 'discount', 'tax', 'total'],
  },
  'payment-collection': {
    title: 'Payment collection',
    group: 'Payments',
    description: 'Net collections by payment method',
    columns: [['method', 'Method'], ['transactions', 'Transactions', 'number'], ['collected', 'Collected', 'money'], ['refunded', 'Refunded', 'money'], ['net', 'Net', 'money']],
    query: `SELECT method, COUNT(*) FILTER (WHERE collected > 0)::int AS transactions, SUM(collected)::bigint AS collected,
        SUM(refunded)::bigint AS refunded, SUM(amount)::bigint AS net FROM (${LEDGER}) x GROUP BY 1 ORDER BY net DESC`,
    totals: ['transactions', 'collected', 'refunded', 'net'],
    chart: { x: 'method', y: 'net', kind: 'bar' },
  },
  'cash-payments': paymentList('Cash payments', 'Cash confirmed by staff', `p.provider = 'cash' AND ${COLLECTED}`),
  'online-payments': paymentList('Online payments', 'Verified online payments', `p.provider = 'razorpay' AND ${COLLECTED}`),
  'pending-payments': {
    title: 'Pending payments',
    group: 'Payments',
    description: 'Bills issued but not fully paid',
    columns: [['at', 'Issued', 'datetime'], ['invoice', 'Invoice'], ['table', 'Table'], ['total', 'Total', 'money'], ['paid', 'Paid', 'money'], ['due', 'Due', 'money']],
    query: `SELECT created_at AS at, invoice_number AS invoice, table_label AS table, total, amount_paid AS paid, total - amount_paid AS due
      FROM invoices WHERE cafe_id = :cafeId AND status IN ('open','partially_paid') AND ${range('created_at')} ORDER BY 1 DESC`,
    totals: ['total', 'paid', 'due'],
  },
  refunds: {
    title: 'Refunds',
    group: 'Payments',
    description: 'Refunds and their reasons',
    columns: [['at', 'Date', 'datetime'], ['invoice', 'Invoice'], ['amount', 'Amount', 'money'], ['status', 'Status'], ['reason', 'Reason'], ['by', 'Initiated by']],
    query: `SELECT r.created_at AS at, i.invoice_number AS invoice, r.amount, r.status, r.reason, u.name AS by
      FROM refunds r JOIN payments p ON p.id = r.payment_id JOIN invoices i ON i.id = p.invoice_id JOIN users u ON u.id = r.created_by
      WHERE r.cafe_id = :cafeId AND ${range('r.created_at')} ORDER BY 1 DESC`,
    totals: ['amount'],
  },
  'item-sales': {
    title: 'Food item sales',
    group: 'Sales',
    description: 'Quantities sold on paid bills (value before discounts and tax)',
    columns: [['item', 'Item'], ['category', 'Category'], ['quantity', 'Quantity', 'number'], ['value', 'Value', 'money']],
    query: `SELECT i.name AS item, i.category_name AS category, SUM(i.quantity)::int AS quantity,
        COALESCE(SUM(i.line_total) FILTER (WHERE NOT i.is_complimentary), 0)::bigint AS value FROM ${soldItems} GROUP BY 1, 2 ORDER BY quantity DESC`,
    totals: ['quantity', 'value'],
    chart: { x: 'item', y: 'quantity', kind: 'bar' },
  },
  'category-sales': {
    title: 'Category sales',
    group: 'Sales',
    description: 'Sales grouped by menu category',
    columns: [['category', 'Category'], ['quantity', 'Quantity', 'number'], ['value', 'Value', 'money']],
    query: `SELECT i.category_name AS category, SUM(i.quantity)::int AS quantity,
        COALESCE(SUM(i.line_total) FILTER (WHERE NOT i.is_complimentary), 0)::bigint AS value FROM ${soldItems} GROUP BY 1 ORDER BY value DESC`,
    totals: ['quantity', 'value'],
    chart: { x: 'category', y: 'value', kind: 'bar' },
  },
  'table-performance': {
    title: 'Table performance',
    group: 'Operations',
    description: 'Visits, revenue and average stay per table',
    columns: [['table', 'Table'], ['visits', 'Visits', 'number'], ['revenue', 'Billed', 'money'], ['average', 'Average bill', 'money'], ['minutes', 'Avg minutes', 'number']],
    query: `SELECT t.name AS table, COUNT(i.id)::int AS visits, COALESCE(SUM(i.total), 0)::bigint AS revenue,
        COALESCE(ROUND(AVG(i.total)), 0)::bigint AS average, COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (s.closed_at - s.opened_at)) / 60)), 0)::int AS minutes
      FROM cafe_tables t JOIN table_sessions s ON s.table_id = t.id JOIN invoices i ON i.table_session_id = s.id AND i.status IN ('paid','partially_refunded','refunded')
      WHERE t.cafe_id = :cafeId AND ${range('i.finalized_at')} GROUP BY t.id, t.name, t.number ORDER BY revenue DESC`,
    totals: ['visits', 'revenue'],
    chart: { x: 'table', y: 'revenue', kind: 'bar' },
  },
  customers: {
    title: 'Customers',
    group: 'Operations',
    description: 'Visits and spend by mobile number',
    columns: [['name', 'Name'], ['mobile', 'Mobile'], ['visits', 'Visits', 'number'], ['orders', 'Orders', 'number'], ['spent', 'Spent', 'money'], ['last', 'Last visit', 'datetime']],
    query: `SELECT c.name, c.mobile, COUNT(DISTINCT o.table_session_id)::int AS visits, COUNT(*)::int AS orders,
        COALESCE(SUM(o.total) FILTER (WHERE s.status IN ('paid','cleaning','closed')), 0)::bigint AS spent, MAX(o.created_at) AS last
      FROM customers c JOIN orders o ON o.customer_id = c.id JOIN table_sessions s ON s.id = o.table_session_id
      WHERE c.cafe_id = :cafeId AND o.status NOT IN ('cancelled','rejected') AND ${range('o.created_at')} GROUP BY c.id ORDER BY spent DESC`,
    totals: ['visits', 'orders', 'spent'],
  },
  'kitchen-preparation': {
    title: 'Kitchen preparation',
    group: 'Operations',
    description: 'Time from acceptance to ready, by item',
    columns: [['item', 'Item'], ['section', 'Section'], ['prepared', 'Prepared', 'number'], ['average', 'Avg minutes', 'number'], ['longest', 'Longest minutes', 'number']],
    query: `SELECT i.name AS item, COALESCE(k.name, '-') AS section, SUM(i.quantity)::int AS prepared,
        ROUND(AVG(EXTRACT(EPOCH FROM (i.ready_at - o.accepted_at)) / 60))::int AS average,
        ROUND(MAX(EXTRACT(EPOCH FROM (i.ready_at - o.accepted_at)) / 60))::int AS longest
      FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN kitchen_sections k ON k.id = i.kitchen_section_id
      WHERE o.cafe_id = :cafeId AND i.ready_at IS NOT NULL AND o.accepted_at IS NOT NULL AND ${range('o.created_at')} GROUP BY 1, 2 ORDER BY average DESC`,
    totals: ['prepared'],
  },
  'staff-performance': {
    title: 'Staff performance',
    group: 'Operations',
    description: 'Service actions per team member',
    columns: [['staff', 'Name'], ['role', 'Role'], ['served', 'Items served', 'number'], ['requests', 'Requests done', 'number'], ['orders', 'Manual orders', 'number'], ['cash', 'Cash confirmed', 'money']],
    query: `SELECT u.name AS staff, r.name AS role,
        (SELECT COALESCE(SUM(quantity), 0)::int FROM order_items i WHERE i.served_by = u.id AND ${range('i.served_at')}) AS served,
        (SELECT COUNT(*)::int FROM service_requests q WHERE q.completed_by = u.id AND ${range('q.completed_at')}) AS requests,
        (SELECT COUNT(*)::int FROM orders o WHERE o.created_by = u.id AND ${range('o.created_at')}) AS orders,
        (SELECT COALESCE(SUM(amount), 0)::bigint FROM payments p WHERE p.confirmed_by = u.id AND ${COLLECTED} AND ${range('p.paid_at')}) AS cash
      FROM users u JOIN roles r ON r.id = u.role_id WHERE u.cafe_id = :cafeId AND u.deleted_at IS NULL ORDER BY served DESC, u.name`,
    totals: ['served', 'requests', 'orders', 'cash'],
  },
  discounts: {
    title: 'Discounts',
    group: 'Sales',
    description: 'Discounts given on paid bills',
    columns: [['discount', 'Discount'], ['bills', 'Bills', 'number'], ['amount', 'Amount', 'money']],
    query: `SELECT d->>'label' AS discount, COUNT(*)::int AS bills, SUM((d->>'amount')::bigint)::bigint AS amount
      FROM invoices i CROSS JOIN LATERAL jsonb_array_elements(i.discount_lines) d
      WHERE i.cafe_id = :cafeId AND i.status IN ('paid','partially_refunded','refunded') AND ${range('i.finalized_at')} GROUP BY 1 ORDER BY amount DESC`,
    totals: ['bills', 'amount'],
  },
  cancellations: {
    title: 'Cancellations',
    group: 'Operations',
    description: 'Cancelled and rejected items with reasons',
    columns: [['at', 'Ordered', 'datetime'], ['order', 'Order', 'number'], ['table', 'Table'], ['item', 'Item'], ['quantity', 'Qty', 'number'], ['status', 'Status'], ['value', 'Value', 'money'], ['reason', 'Reason']],
    query: `SELECT o.created_at AS at, o.order_number AS order, t.name AS table, i.name AS item, i.quantity, i.status, i.line_total AS value, i.cancel_reason AS reason
      FROM order_items i JOIN orders o ON o.id = i.order_id JOIN cafe_tables t ON t.id = o.table_id
      WHERE o.cafe_id = :cafeId AND i.status IN ('cancelled','rejected') AND ${range('o.created_at')} ORDER BY 1 DESC`,
    totals: ['quantity', 'value'],
  },
  inventory: {
    title: 'Inventory',
    group: 'Inventory',
    description: 'Current stock and movement in the date range',
    columns: [['ingredient', 'Ingredient'], ['unit', 'Unit'], ['onHand', 'On hand', 'number'], ['reserved', 'Reserved', 'number'], ['purchased', 'Purchased', 'number'], ['used', 'Used', 'number'], ['wasted', 'Wasted', 'number'], ['value', 'Stock value', 'money']],
    query: `SELECT g.name AS ingredient, g.unit, g.quantity_on_hand AS "onHand", g.quantity_reserved AS reserved,
        COALESCE(SUM(m.quantity) FILTER (WHERE m.type = 'purchase'), 0) AS purchased,
        COALESCE(-SUM(m.quantity) FILTER (WHERE m.type = 'consumption'), 0) AS used,
        COALESCE(-SUM(m.quantity) FILTER (WHERE m.type IN ('wastage','expired')), 0) AS wasted,
        ROUND(GREATEST(g.quantity_on_hand, 0) * g.cost_per_unit)::bigint AS value
      FROM ingredients g LEFT JOIN inventory_movements m ON m.ingredient_id = g.id AND ${range('m.created_at')}
      WHERE g.cafe_id = :cafeId GROUP BY g.id ORDER BY g.name`,
    totals: ['value'],
  },
  wastage: {
    title: 'Wastage',
    group: 'Inventory',
    description: 'Wasted and expired stock',
    columns: [['at', 'Date', 'datetime'], ['ingredient', 'Ingredient'], ['quantity', 'Quantity', 'number'], ['unit', 'Unit'], ['cost', 'Cost', 'money'], ['reason', 'Reason'], ['by', 'Recorded by']],
    query: `SELECT w.created_at AS at, g.name AS ingredient, w.quantity, g.unit, w.cost, w.reason, u.name AS by
      FROM wastage_records w JOIN ingredients g ON g.id = w.ingredient_id LEFT JOIN users u ON u.id = w.user_id
      WHERE w.cafe_id = :cafeId AND ${range('w.created_at')} ORDER BY 1 DESC`,
    totals: ['cost'],
  },
  expenses: {
    title: 'Expenses',
    group: 'Finance',
    description: 'Recorded expenses by category',
    columns: [['category', 'Category'], ['entries', 'Entries', 'number'], ['amount', 'Amount', 'money']],
    query: `SELECT c.name AS category, COUNT(*)::int AS entries, SUM(e.amount)::bigint AS amount
      FROM expenses e JOIN expense_categories c ON c.id = e.category_id
      WHERE e.cafe_id = :cafeId AND e.status = 'active' AND e.spent_on BETWEEN :from AND :to GROUP BY 1 ORDER BY amount DESC`,
    totals: ['entries', 'amount'],
    chart: { x: 'category', y: 'amount', kind: 'bar' },
  },
  'profit-loss': {
    title: 'Estimated profit and loss',
    group: 'Finance',
    description:
      'Operating profit = sales excluding tax, minus ingredients actually used or wasted, minus non-ingredient expenses. Cash flow = money received minus all expenses and stock purchases. Ingredient purchases are never counted twice.',
    columns: [['line', 'Line'], ['profit', 'Estimated profit', 'money'], ['cash', 'Cash flow', 'money']],
    query: `WITH sales AS (
        SELECT COALESCE(SUM(x.amount), 0)::bigint AS net,
               COALESCE(SUM(ROUND(x.amount::numeric * i.tax_total / NULLIF(i.total, 0))), 0)::bigint AS tax
        FROM (${LEDGER}) x JOIN invoices i ON i.id = x.invoice_id),
      stock AS (SELECT COALESCE(SUM(CASE WHEN type = 'consumption' THEN value ELSE 0 END), 0)::bigint AS used,
               COALESCE(SUM(CASE WHEN type IN ('wastage','expired') THEN value ELSE 0 END), 0)::bigint AS wasted
        FROM inventory_movements WHERE cafe_id = :cafeId AND ${range('created_at')}),
      spend AS (SELECT COALESCE(SUM(e.amount) FILTER (WHERE NOT c.is_cogs), 0)::bigint AS operating,
               COALESCE(SUM(e.amount), 0)::bigint AS all_paid
        FROM expenses e JOIN expense_categories c ON c.id = e.category_id
        WHERE e.cafe_id = :cafeId AND e.status = 'active' AND e.spent_on BETWEEN :from AND :to),
      buys AS (SELECT COALESCE(SUM(total_cost), 0)::bigint AS total FROM stock_purchases WHERE cafe_id = :cafeId AND purchased_on BETWEEN :from AND :to)
      SELECT v.line, v.profit, v.cash FROM sales, stock, spend, buys, LATERAL (VALUES
        ('Money received (after refunds)', sales.net, sales.net),
        ('Less GST included in receipts', -sales.tax, 0),
        ('Ingredients used', -stock.used, 0),
        ('Wastage and expiry', -stock.wasted, 0),
        ('Operating expenses', -spend.operating, 0),
        ('All expenses paid', 0, -spend.all_paid),
        ('Stock purchases', 0, -buys.total),
        ('Result', sales.net - sales.tax - stock.used - stock.wasted - spend.operating, sales.net - spend.all_paid - buys.total)
      ) v(line, profit, cash)`,
  },
  'gst-summary': {
    title: 'GST summary',
    group: 'Finance',
    description: 'Tax on paid bills by rate. Refunds are not netted here; adjust them with your accountant.',
    columns: [['rate', 'GST rate %', 'number'], ['taxable', 'Taxable value', 'money'], ['cgst', 'CGST', 'money'], ['sgst', 'SGST', 'money'], ['tax', 'Total tax', 'money']],
    query: `SELECT l.tax_rate_bps / 100.0 AS rate, SUM(l.line_total - l.tax_amount)::bigint AS taxable,
        SUM(FLOOR(l.tax_amount / 2.0))::bigint AS cgst, SUM(l.tax_amount - FLOOR(l.tax_amount / 2.0))::bigint AS sgst, SUM(l.tax_amount)::bigint AS tax
      FROM invoice_items l JOIN invoices i ON i.id = l.invoice_id
      WHERE i.cafe_id = :cafeId AND i.status IN ('paid','partially_refunded','refunded') AND ${range('i.finalized_at')} GROUP BY 1 ORDER BY 1`,
    totals: ['taxable', 'cgst', 'sgst', 'tax'],
  },
};
