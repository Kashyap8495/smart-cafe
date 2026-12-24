/**
 * Demo data for "The Daily Brew Cafe". Safe to run repeatedly: it does nothing if the demo cafe exists.
 * Historical figures are produced by the same pricing function the live system uses, so totals reconcile.
 */
import { randomUUID } from 'node:crypto';
import { config } from 'dotenv';

config({ quiet: true });

async function main() {
  const bcrypt = (await import('bcryptjs')).default;
  const { db, sequelize, sql, tx } = await import('@/database');
  const { PERMISSIONS, ROLE_DEFAULTS } = await import('@/constants/permissions');
  const { computeBill } = await import('@/lib/pricing');
  const { addDays, localParts } = await import('@/lib/time');
  const { env } = await import('@/config/env');
  const { CATEGORIES, INGREDIENTS, SUPPLIERS, ADDON_GROUPS } = await import('./menu-data');
  const { randomToken } = await import('@/server/auth');
  const m = db();

  if (env().isProduction && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
    throw new Error('Refusing to seed demo data into production. Set SEED_ALLOW_PRODUCTION=true to override.');
  }
  if (await m.Cafes.findOne({ where: { slug: 'the-daily-brew' } })) {
    console.log('Demo data already present; nothing to do.');
    return sequelize().close();
  }
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 8) throw new Error('Set SEED_PASSWORD (at least 8 characters) in .env');

  const TZ = 'Asia/Kolkata';
  const today = localParts(new Date(), TZ).date;
  const at = (date: string, minutes: number) => new Date(new Date(`${date}T00:00:00+05:30`).getTime() + minutes * 60_000);
  let state = 20260214;
  const rnd = () => ((state = (state * 48271) % 2147483647) / 2147483647);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T>(list: T[]) => list[Math.floor(rnd() * list.length)];
  const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const cafe = await m.Cafes.create({ name: 'The Daily Brew Café', slug: 'the-daily-brew', isDemo: true });
  const cafeId = cafe.id;
  await m.CafeSettings.create({
    cafeId,
    tagline: 'Good Food. Great Coffee. Better Moments.',
    description: 'A neighbourhood café in Surat serving carefully brewed coffee, hand-stretched pizza and comfort food made to order.',
    welcomeMessage: 'Pull up a chair. Your coffee is a few taps away.',
    logoUrl: '/demo/logo.svg',
    coverUrl: '/demo/cover.webp',
    address: '12 Riverside Arcade, Adajan (demo address)',
    city: 'Surat',
    state: 'Gujarat',
    phone: '+91 00000 00000 (demo)',
    email: 'hello@dailybrew.example',
    supportInfo: 'Need help with an order? Tap Call Staff or speak to anyone at the counter.',
    social: { Instagram: '@thedailybrew.demo', Facebook: 'The Daily Brew (demo)' },
    gstin: '24AAAAA0000A1Z5 (demo)',
    invoicePrefix: 'DBC',
    bannerText: 'Happy hour: 15% off cold coffee, 3 to 6 PM',
    defaultPrepMinutes: 12,
  });
  for (let day = 0; day < 7; day++) await m.BusinessHours.create({ cafeId, dayOfWeek: day, opensAt: '10:00', closesAt: '23:00' });

  const permissionRows = await m.Permissions.bulkCreate(Object.entries(PERMISSIONS).map(([key, description]) => ({ key, description })), { returning: true });
  const roles = await m.Roles.bulkCreate([{ key: 'owner', name: 'Owner' }, { key: 'manager', name: 'Manager' }, { key: 'kitchen', name: 'Kitchen' }, { key: 'staff', name: 'Staff' }], { returning: true });
  for (const role of roles) {
    await m.RolePermissions.bulkCreate(ROLE_DEFAULTS[role.key as keyof typeof ROLE_DEFAULTS].map((k) => ({ roleId: role.id, permissionId: permissionRows.find((p) => p.key === k)!.id })));
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const user = (role: string, name: string, email: string) =>
    m.Users.create({ cafeId, roleId: roles.find((r) => r.key === role)!.id, name, email, passwordHash, mobile: '', joiningDate: addDays(today, -200) });
  const owner = await user('owner', 'Aarav Mehta (demo)', 'owner@dailybrew.example');
  await user('manager', 'Isha Desai (demo)', 'manager@dailybrew.example');
  const chef = await user('kitchen', 'Kabir Shah (demo)', 'kitchen@dailybrew.example');
  const staff = await user('staff', 'Riya Patel (demo)', 'staff@dailybrew.example');
  const staff2 = await user('staff', 'Dev Joshi (demo)', 'staff2@dailybrew.example');

  const sections = new Map<string, string>();
  for (const [i, name] of ['Coffee and beverages', 'Pizza', 'Snacks', 'Main kitchen', 'Desserts'].entries()) {
    sections.set(name, (await m.KitchenSections.create({ cafeId, name, sortOrder: i })).id);
  }
  for (const id of sections.values()) await m.UserKitchenSections.create({ userId: chef.id, kitchenSectionId: id });

  const suppliers: Awaited<ReturnType<typeof m.Suppliers.create>>[] = [];
  for (const s of SUPPLIERS) suppliers.push(await m.Suppliers.create({ cafeId, ...s, phone: 'demo', address: 'Surat (demo)' }));
  const allergens = new Map<string, string>();
  for (const name of ['Dairy', 'Gluten', 'Nuts', 'Soy', 'Eggs']) allergens.set(name, (await m.Allergens.create({ cafeId, name })).id);

  const ingredients = new Map<string, { id: string; cost: number }>();
  let n = 0;
  for (const [name, [unit, cost, , supplier, category]] of Object.entries(INGREDIENTS)) {
    const row = await m.Ingredients.create({ cafeId, name, sku: `ING-${String(++n).padStart(3, '0')}`, unit, costPerUnit: cost, supplierId: suppliers[supplier].id, category, minStock: unit === 'piece' ? 20 : 1000 });
    ingredients.set(name, { id: row.id, cost });
  }
  const recipeOf = (text: string) =>
    text.split(',').map((part) => {
      const [name, quantity] = part.split(':');
      const ing = ingredients.get(name);
      if (!ing) throw new Error(`Unknown ingredient in recipe: ${name}`);
      return { name, ...ing, quantity: Number(quantity) };
    });

  const groups = new Map<string, { id: string; addons: { id: string; name: string; price: number }[] }>();
  for (const g of ADDON_GROUPS) {
    const group = await m.AddonGroups.create({ cafeId, name: g.name, selection: g.selection, minSelect: g.min, maxSelect: g.max });
    const addons = [];
    for (const [i, [name, price, recipe]] of g.addons.entries()) {
      const addon = await m.Addons.create({ addonGroupId: group.id, name, price: price * 100, sortOrder: i });
      addons.push({ id: addon.id, name, price: price * 100 });
      if (recipe) for (const r of recipeOf(recipe)) await m.RecipeItems.create({ addonId: addon.id, ingredientId: r.id, quantity: r.quantity });
    }
    groups.set(g.name, { id: group.id, addons });
  }

  interface Sellable {
    id: string;
    name: string;
    categoryId: string;
    category: string;
    sectionId: string;
    price: number;
    image: string;
    prep: number;
    cogs: { ingredientId: string; quantity: number; cost: number }[];
    weight: number;
  }
  const menu: Sellable[] = [];
  const itemByName = new Map<string, string>();
  const categoryByName = new Map<string, string>();
  for (const [ci, c] of CATEGORIES.entries()) {
    const category = await m.Categories.create({ cafeId, name: c.name, slug: slugify(c.name), description: c.description, sortOrder: ci, kitchenSectionId: sections.get(c.section)!, imageUrl: `/demo/menu/${slugify(c.items[0].name)}-1.webp` });
    categoryByName.set(c.name, category.id);
    for (const [ii, item] of c.items.entries()) {
      const flags = new Set(item.flags ?? []);
      const slug = slugify(item.name);
      const row = await m.MenuItems.create({
        cafeId,
        categoryId: category.id,
        name: item.name,
        slug,
        shortDescription: item.short,
        description: item.description,
        basePrice: item.price * 100,
        discountPrice: item.discount ? item.discount * 100 : null,
        foodType: flags.has('egg') ? 'egg' : 'veg',
        prepMinutes: c.prep,
        servingSize: c.variants ? '' : c.serving,
        spicyLevel: flags.has('spicy') ? 2 : 0,
        availabilityStatus: flags.has('out') ? 'out_of_stock' : flags.has('unavailable') ? 'unavailable' : 'available',
        isBestseller: flags.has('best'),
        isChefSpecial: flags.has('chef'),
        isFeatured: flags.has('featured'),
        isRecommended: flags.has('rec'),
        isCombo: flags.has('combo'),
        sortOrder: ii,
      });
      itemByName.set(item.name, row.id);
      await m.MenuItemImages.bulkCreate(
        [1, 2, 3].map((v) => ({ menuItemId: row.id, url: `/demo/menu/${slug}-${v}.webp`, alt: `${item.name} (demo illustration ${v})`, sortOrder: v - 1, isCover: v === 1, isPlaceholder: true })),
      );
      const recipe = recipeOf(item.recipe);
      await m.MenuItemIngredients.bulkCreate(recipe.filter((r) => r.name !== 'Filtered water').map((r, i) => ({ menuItemId: row.id, ingredientId: r.id, name: r.name, sortOrder: i })));
      const found = new Set(recipe.map((r) => INGREDIENTS[r.name][2]).filter(Boolean) as string[]);
      await m.MenuItemAllergens.bulkCreate([...found].map((a) => ({ menuItemId: row.id, allergenId: allergens.get(a)! })));
      await m.RecipeItems.bulkCreate(recipe.map((r) => ({ menuItemId: row.id, ingredientId: r.id, quantity: r.quantity })));
      for (const [vi, [name, extra, scale, serving]] of (c.variants ?? []).entries()) {
        const variant = await m.MenuItemVariants.create({ menuItemId: row.id, name, price: (item.price + extra) * 100, servingSize: serving, isDefault: vi === 0, sortOrder: vi, prepMinutes: c.prep + vi * 2 });
        if (scale !== 1) await m.RecipeItems.bulkCreate(recipe.map((r) => ({ menuItemId: row.id, variantId: variant.id, ingredientId: r.id, quantity: Math.round(r.quantity * scale * 1000) / 1000 })));
      }
      for (const [gi, g] of (c.addons ?? []).entries()) await m.MenuItemAddonGroups.create({ menuItemId: row.id, addonGroupId: groups.get(g)!.id, sortOrder: gi });
      if (!flags.has('out') && !flags.has('unavailable')) {
        menu.push({
          id: row.id, name: item.name, categoryId: category.id, category: c.name, sectionId: sections.get(c.section)!,
          price: (item.discount ?? item.price) * 100, image: `/demo/menu/${slug}-1.webp`, prep: c.prep,
          cogs: recipe.map((r) => ({ ingredientId: r.id, quantity: r.quantity, cost: r.cost })),
          weight: flags.has('best') ? 4 : 1,
        });
      }
    }
  }
  const weighted = menu.flatMap((x) => Array<Sellable>(x.weight).fill(x));

  const tables: Awaited<ReturnType<typeof m.CafeTables.create>>[] = [];
  const capacities = [2, 2, 4, 4, 6, 2, 4, 4, 2, 6, 4, 2, 8, 4, 2];
  for (const [i, capacity] of capacities.entries()) {
    tables.push(await m.CafeTables.create({ cafeId, number: i + 1, name: `Table ${String(i + 1).padStart(2, '0')}`, capacity, qrToken: randomToken(18) }));
  }
  for (const [i, table] of tables.entries()) await m.TableAssignments.create({ tableId: table.id, userId: i < 8 ? staff.id : staff2.id });

  const first = ['Aanya', 'Vivaan', 'Diya', 'Arjun', 'Meera', 'Rohan', 'Kiara', 'Aditya', 'Sara', 'Neil'];
  const last = ['Shah', 'Patel', 'Mehta', 'Desai'];
  const customers = await m.Customers.bulkCreate(
    Array.from({ length: 40 }, (_, i) => ({ cafeId, name: `${first[i % 10]} ${last[Math.floor(i / 10)]} (demo)`, mobile: `90000${String(10000 + i).slice(-5)}`, marketingConsent: i % 3 === 0, createdAt: at(addDays(today, -35), 700) })),
    { returning: true },
  );

  const year = 365 * 86_400_000;
  const offer = (values: Record<string, unknown>) =>
    m.Offers.create({ cafeId, startsAt: new Date(Date.now() - year / 10), endsAt: new Date(Date.now() + year), valueType: 'percentage', ...values } as never);
  await offer({ name: 'Cold coffee happy hour', description: '15% off cold coffee from 3 to 6 PM', type: 'happy_hour', value: 1500, happyFrom: '15:00', happyTo: '18:00', categoryIds: [categoryByName.get('Cold Coffee')!], stackable: true });
  await offer({ name: 'Welcome 10', description: 'Use WELCOME10 for 10% off bills above ₹300 (max ₹100)', type: 'percentage', value: 1000, couponCode: 'WELCOME10', minOrderAmount: 30000, maxDiscount: 10000 });
  await offer({ name: 'Flat ₹100 off', description: 'Use FLAT100 on bills above ₹999', type: 'fixed', valueType: 'fixed', value: 10000, couponCode: 'FLAT100', minOrderAmount: 99900 });
  await offer({ name: 'Sweet tooth BOGO', description: 'Buy one Chocolate Sandwich, get one free', type: 'bogo', itemIds: [itemByName.get('Chocolate Sandwich')!], stackable: true });

  // ---- 35 days of history ----
  console.log('Generating history...');
  const rows: Record<string, Record<string, unknown>[]> = { sessions: [], orders: [], items: [], invoices: [], invoiceItems: [], payments: [], allocations: [], movements: [], guests: [], feedback: [], orderHistory: [] };
  const consumed = new Map<string, number>();
  let orderNumber = 1001;
  let invoiceNumber = 1;
  const nowMs = Date.now();
  for (let back = 34; back >= 0; back--) {
    const date = addDays(today, -back);
    const weekend = [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
    for (let v = 0, visits = int(6, 9) + (weekend ? 4 : 0); v < visits; v++) {
      const start = 610 + int(0, 690);
      const opened = at(date, start);
      if (opened.getTime() > nowMs - 3 * 3600_000) continue;
      const table = tables[(v + back) % tables.length];
      const customer = pick(customers);
      const sessionId = randomUUID();
      const guestId = randomUUID();
      const lines: { id: string; number: number; item: Sellable; quantity: number; at: Date }[] = [];
      let minute = start;
      for (let o = 0, count = rnd() < 0.25 ? 2 : 1; o < count; o++) {
        const orderId = randomUUID();
        const number = orderNumber++;
        const created = at(date, minute);
        const chosen = Array.from({ length: int(1, 3) }, () => ({ id: randomUUID(), number, item: pick(weighted), quantity: rnd() < 0.2 ? 2 : 1, at: created }));
        const bill = computeBill({ lines: chosen.map((c) => ({ key: c.id, menuItemId: c.item.id, categoryId: c.item.categoryId, unitPrice: c.item.price, quantity: c.quantity, taxRateBps: 500 })), taxInclusive: false, rounding: 'none' });
        const prep = Math.max(...chosen.map((c) => c.item.prep)) + int(-2, 4);
        const ready = at(date, minute + 2 + prep);
        const served = at(date, minute + 4 + prep);
        rows.orders.push({ id: orderId, cafeId, orderNumber: number, tableId: table.id, tableSessionId: sessionId, customerSessionId: guestId, customerId: customer.id, source: 'qr', status: 'completed', subtotal: bill.subtotal, taxTotal: bill.taxTotal, total: bill.total, estimatedMinutes: prep, idempotencyKey: randomUUID(), acceptedAt: at(date, minute + 2), preparingAt: at(date, minute + 3), readyAt: ready, servedAt: served, completedAt: at(date, minute + 45), delayedNotifiedAt: created, createdAt: created });
        rows.orderHistory.push({ orderId, toStatus: 'placed', createdAt: created }, { orderId, fromStatus: 'served', toStatus: 'completed', createdAt: at(date, minute + 45) });
        for (const c of chosen) {
          rows.items.push({ id: c.id, orderId, menuItemId: c.item.id, categoryId: c.item.categoryId, kitchenSectionId: c.item.sectionId, name: c.item.name, categoryName: c.item.category, imageUrl: c.item.image, unitPrice: c.item.price, quantity: c.quantity, lineTotal: c.item.price * c.quantity, taxRateBps: 500, status: 'completed', stockState: 'consumed', preparingAt: at(date, minute + 3), readyAt: ready, servedAt: served, servedBy: table.number <= 8 ? staff.id : staff2.id, createdAt: created });
          for (const g of c.item.cogs) {
            const quantity = g.quantity * c.quantity;
            consumed.set(g.ingredientId, (consumed.get(g.ingredientId) ?? 0) + quantity);
            rows.movements.push({ cafeId, ingredientId: g.ingredientId, type: 'consumption', quantity: -quantity, value: Math.round(quantity * g.cost), orderItemId: c.id, createdAt: created });
          }
          lines.push(c);
        }
        minute += int(15, 30);
      }
      const paidAt = at(date, minute + 25);
      const bill = computeBill({ lines: lines.map((c) => ({ key: c.id, menuItemId: c.item.id, categoryId: c.item.categoryId, unitPrice: c.item.price, quantity: c.quantity, taxRateBps: 500, orderedAt: c.at })), taxInclusive: false, rounding: 'nearest_rupee' });
      const invoiceId = randomUUID();
      const paymentId = randomUUID();
      const online = rnd() < 0.55;
      rows.sessions.push({ id: sessionId, cafeId, tableId: table.id, status: 'closed', openedAt: opened, closedAt: at(date, minute + 35), createdAt: opened });
      rows.guests.push({ id: guestId, cafeId, tableId: table.id, tableSessionId: sessionId, customerId: customer.id, customerName: customer.name, tokenHash: randomToken(32), expiresAt: paidAt, revokedAt: paidAt, createdAt: opened });
      rows.invoices.push({ id: invoiceId, cafeId, tableSessionId: sessionId, invoiceNumber: `DBC-${String(invoiceNumber++).padStart(6, '0')}`, status: 'paid', subtotal: bill.subtotal, discountTotal: 0, taxableTotal: bill.taxableTotal, cgst: bill.cgst, sgst: bill.sgst, taxTotal: bill.taxTotal, rounding: bill.rounding, total: bill.total, amountPaid: bill.total, taxInclusive: false, tableLabel: table.name, customerName: customer.name, customerMobile: customer.mobile, cafeSnapshot: { name: cafe.name, address: '12 Riverside Arcade, Adajan (demo address), Surat, Gujarat', phone: '+91 00000 00000 (demo)', email: 'hello@dailybrew.example', gstin: '24AAAAA0000A1Z5 (demo)' }, discountLines: [], shareToken: randomToken(24), billVersion: 1, finalizedAt: paidAt, createdAt: paidAt });
      for (const [i, c] of lines.entries()) {
        const l = bill.lines[i];
        rows.invoiceItems.push({ invoiceId, orderItemId: c.id, orderNumber: c.number, name: c.item.name, quantity: c.quantity, unitPrice: c.item.price, lineSubtotal: l.subtotal, discount: l.discount, taxRateBps: 500, taxAmount: l.tax, lineTotal: l.total, createdAt: paidAt });
      }
      rows.payments.push({ id: paymentId, cafeId, invoiceId, tableSessionId: sessionId, provider: online ? 'razorpay' : 'cash', method: online ? pick(['upi', 'upi', 'card', 'netbanking']) : 'cash', status: 'successful', amount: bill.total, amountReceived: bill.total, changeDue: 0, providerPaymentId: online ? `demo_pay_${paymentId}` : null, confirmedBy: online ? null : staff.id, paidAt, createdAt: paidAt });
      rows.allocations.push({ paymentId, invoiceId, amount: bill.total, createdAt: paidAt });
      if (rows.feedback.length < 45 && rnd() < 0.3) {
        const overall = pick([5, 5, 5, 4, 4, 3, 2]);
        const comments: Record<number, string[]> = { 5: ['Loved the coffee and the quick service.', 'Ordering from the table was so easy.', 'The pizza was fantastic.'], 4: ['Good food, slightly long wait.', 'Nice ambience and tasty snacks.'], 3: ['Food was okay, table needed wiping.'], 2: ['Order took longer than expected.'] };
        rows.feedback.push({ cafeId, tableSessionId: sessionId, customerSessionId: guestId, customerId: customer.id, overall, food: overall, service: Math.max(1, overall - int(0, 1)), cleanliness: Math.min(5, overall + int(0, 1)), comment: pick(comments[overall]), createdAt: at(date, minute + 30) });
      }
    }
  }
  await tx(async (t) => {
    const insert = async (model: unknown, data: Record<string, unknown>[]) => {
      for (let i = 0; i < data.length; i += 500) await (model as { bulkCreate: (r: unknown[], o: object) => Promise<unknown> }).bulkCreate(data.slice(i, i + 500), { transaction: t });
    };
    await insert(m.TableSessions, rows.sessions);
    await insert(m.CustomerSessions, rows.guests);
    await insert(m.Orders, rows.orders);
    await insert(m.OrderItems, rows.items);
    await insert(m.OrderStatusHistory, rows.orderHistory);
    await insert(m.Invoices, rows.invoices);
    await insert(m.InvoiceItems, rows.invoiceItems);
    await insert(m.Payments, rows.payments);
    await insert(m.PaymentAllocations, rows.allocations);
    await insert(m.CustomerFeedback, rows.feedback);
    await sql(`INSERT INTO order_counters (cafe_id, next_value) VALUES (:cafeId, :v) RETURNING id`, { cafeId, v: orderNumber }, t);
    await sql(`INSERT INTO invoice_counters (cafe_id, next_value) VALUES (:cafeId, :v) RETURNING id`, { cafeId, v: invoiceNumber }, t);

    // Opening purchase = what history consumed plus today's stock, so the movement ledger reconciles exactly.
    const low = new Set(['Nutella', 'Fresh basil']);
    for (const [si, supplier] of suppliers.entries()) {
      const lines = Object.entries(INGREDIENTS)
        .filter(([, v]) => v[3] === si)
        .map(([name, [unit, cost]]) => {
          const ing = ingredients.get(name)!;
          const target = low.has(name) ? 300 : unit === 'piece' ? 150 : 9000;
          return { ing, onHand: target, quantity: target + (consumed.get(ing.id) ?? 0), cost, perishable: ['Dairy', 'Produce'].includes(INGREDIENTS[name][4]) };
        });
      const purchasedOn = addDays(today, -35);
      const purchase = await m.StockPurchases.create({ cafeId, supplierId: supplier.id, reference: `DEMO-PO-${si + 1}`, purchasedOn, totalCost: lines.reduce((s, l) => s + Math.round(l.quantity * l.cost), 0), createdBy: owner.id }, { transaction: t });
      for (const l of lines) {
        const expiryDate = l.perishable ? addDays(today, int(10, 40)) : null;
        const item = await m.StockPurchaseItems.create({ purchaseId: purchase.id, ingredientId: l.ing.id, quantity: l.quantity, totalCost: Math.round(l.quantity * l.cost), expiryDate }, { transaction: t });
        await m.StockBatches.create({ ingredientId: l.ing.id, purchaseItemId: item.id, quantityRemaining: l.onHand, expiryDate, costPerUnit: l.cost }, { transaction: t });
        await m.InventoryMovements.create({ cafeId, ingredientId: l.ing.id, type: 'purchase', quantity: l.quantity, value: Math.round(l.quantity * l.cost), note: purchase.reference, userId: owner.id, createdAt: at(purchasedOn, 540) } as never, { transaction: t });
        await m.Ingredients.update({ quantityOnHand: l.onHand }, { where: { id: l.ing.id }, transaction: t });
      }
    }
    await insert(m.InventoryMovements, rows.movements);
  });

  const expenseCategories = new Map<string, string>();
  for (const name of ['Rent', 'Electricity', 'Water', 'Staff salary', 'Raw materials', 'Maintenance', 'Marketing', 'Internet', 'Cleaning', 'Other']) {
    expenseCategories.set(name, (await m.ExpenseCategories.create({ cafeId, name, isCogs: name === 'Raw materials' })).id);
  }
  const expense = (category: string, title: string, rupees: number, back: number, method = 'bank_transfer') =>
    m.Expenses.create({ cafeId, categoryId: expenseCategories.get(category)!, title: `${title} (demo)`, amount: rupees * 100, spentOn: addDays(today, -back), paymentMethod: method, createdBy: owner.id });
  await expense('Rent', 'Monthly rent', 28000, 30);
  await expense('Rent', 'Monthly rent', 28000, 0);
  await expense('Staff salary', 'Team salaries', 46000, 28);
  await expense('Electricity', 'Electricity bill', 7400, 20);
  await expense('Water', 'Water charges', 900, 18, 'upi');
  await expense('Internet', 'Broadband plan', 1200, 15, 'upi');
  await expense('Marketing', 'Local flyers', 2500, 10, 'upi');
  await expense('Maintenance', 'Espresso machine service', 1800, 6, 'cash');
  await expense('Cleaning', 'Cleaning supplies', 850, 3, 'cash');
  await expense('Raw materials', 'Emergency milk purchase', 640, 2, 'cash');

  // ---- Live floor, created through the real services ----
  console.log('Setting up live tables...');
  const { createOrder, transitionItems } = await import('@/modules/orders/service');
  const { createCashPayment } = await import('@/modules/payments/service');
  const actor = { id: chef.id, cafeId };
  const line = async (name: string, quantity = 1, instructions = '') => {
    const id = itemByName.get(name)!;
    const variant = await m.MenuItemVariants.findOne({ where: { menuItemId: id, isDefault: true } });
    const needsSweetness = ['Virgin Mojito', 'Blue Lagoon', 'Peach Iced Tea'].includes(name);
    return { menuItemId: id, variantId: variant?.id ?? null, quantity, instructions, addonIds: needsSweetness ? [groups.get('Sweetness')!.addons[0].id] : [] };
  };
  const place = async (table: number, lines: Awaited<ReturnType<typeof line>>[]) =>
    createOrder({ tableId: tables[table - 1].id, items: lines, idempotencyKey: randomUUID(), source: 'staff', userId: staff.id });

  await place(2, [await line('Cappuccino', 2), await line('Cheese Garlic Bread')]);
  const cooking = await place(5, [await line('Margherita Pizza', 1, 'Extra crispy'), await line('Classic Cold Coffee', 2, 'Less sugar')]);
  await transitionItems(actor, cooking.id, 'accepted');
  await transitionItems(actor, cooking.id, 'preparing');
  const partly = await place(7, [await line('Cheese Burger'), await line('Peri Peri Fries'), await line('Virgin Mojito')]);
  await transitionItems(actor, partly.id, 'accepted');
  await transitionItems(actor, partly.id, 'preparing');
  const mojito = await m.OrderItems.findOne({ where: { orderId: partly.id, name: 'Virgin Mojito' } });
  await transitionItems(actor, partly.id, 'ready', { itemIds: [mojito!.id] });
  const done = await place(9, [await line('White Sauce Pasta'), await line('Chocolate Brownie')]);
  for (const status of ['accepted', 'preparing', 'ready', 'served'] as const) await transitionItems(actor, done.id, status);
  const session = await m.TableSessions.findOne({ where: { tableId: tables[8].id, status: 'active' } });
  await createCashPayment(session!.id, {});

  await m.ServiceRequests.create({ cafeId, tableId: tables[1].id, type: 'water', tableSessionId: (await m.TableSessions.findOne({ where: { tableId: tables[1].id } }))!.id });
  await m.ServiceRequests.create({ cafeId, tableId: tables[4].id, type: 'cutlery', tableSessionId: (await m.TableSessions.findOne({ where: { tableId: tables[4].id, status: 'active' } }))!.id });

  console.log(`Seeded ${rows.orders.length} past orders, ${rows.invoices.length} invoices, ${menu.length}+ menu items.`);
  console.log('Demo logins: owner@, manager@, kitchen@, staff@dailybrew.example (password: SEED_PASSWORD from .env)');
  await sequelize().close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
