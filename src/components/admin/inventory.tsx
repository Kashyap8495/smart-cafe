'use client';

/** Stock, purchases, wastage and suppliers. */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, PackagePlus, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Busy, Empty, ErrorState, Field, Loading, NativeSelect } from '@/components/shared/ui';
import { api } from '@/lib/api-client';
import { toPaise } from '@/lib/money';
import { entryUnits, toBaseQuantity, type BaseUnit } from '@/lib/units';
import { Card, DataTable, FormDialog, PageHeader, ResourceManager, useOptions } from './data';

interface Overview {
  alerts: { id: string; name: string; unit: string; available: number; minStock: number; expiryDate: string | null; kind: string }[];
  purchases: { id: string; purchasedOn: string; reference: string; totalCost: number; paymentMethod: string; supplier: string | null; items: string }[];
  movements: { id: string; createdAt: string; type: string; quantity: number; value: number; note: string; ingredient: string; unit: string; by: string | null }[];
}
type Ingredient = { id: string; name: string; unit: BaseUnit };

const today = () => new Date().toLocaleDateString('en-CA');
const useIngredients = () => useQuery({ queryKey: ['resource', 'ingredients', 'options'], queryFn: () => api<{ rows: Ingredient[] }>('/admin/r/ingredients?pageSize=500') }).data?.rows ?? [];

function PurchaseForm({ onDone }: { onDone: () => Promise<unknown> }) {
  const ingredients = useIngredients();
  const suppliers = useOptions('suppliers');
  const [head, setHead] = useState({ supplierId: '', reference: '', purchasedOn: today(), paymentMethod: 'cash' });
  const [lines, setLines] = useState([{ ingredientId: '', quantity: '', unit: '', cost: '', expiryDate: '' }]);
  const baseOf = (id: string) => ingredients.find((x) => x.id === id)?.unit ?? 'g';
  const [busy, setBusy] = useState(false);
  const patch = (i: number, v: Partial<(typeof lines)[number]>) => setLines(lines.map((l, n) => (n === i ? { ...l, ...v } : l)));
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api('/inventory/purchases', {
            body: { ...head, supplierId: head.supplierId || null, lines: lines.map((l) => ({ ingredientId: l.ingredientId, quantity: toBaseQuantity(Number(l.quantity), l.unit || baseOf(l.ingredientId), baseOf(l.ingredientId)), totalCost: toPaise(l.cost || '0'), expiryDate: l.expiryDate || null })) },
          });
          toast.success('Purchase recorded and stock updated');
          await onDone();
        } catch (error) {
          toast.error((error as Error).message);
        }
        setBusy(false);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Supplier"><NativeSelect value={head.supplierId} onChange={(e) => setHead({ ...head, supplierId: e.target.value })}><option value="">Not specified</option>{suppliers.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</NativeSelect></Field>
        <Field label="Bill reference"><Input value={head.reference} onChange={(e) => setHead({ ...head, reference: e.target.value })} /></Field>
        <Field label="Date"><Input type="date" required value={head.purchasedOn} onChange={(e) => setHead({ ...head, purchasedOn: e.target.value })} /></Field>
        <Field label="Paid by"><NativeSelect value={head.paymentMethod} onChange={(e) => setHead({ ...head, paymentMethod: e.target.value })}>{['cash', 'upi', 'card', 'bank_transfer', 'credit'].map((m) => <option key={m} value={m}>{m.replace('_', ' ')}</option>)}</NativeSelect></Field>
      </div>
      {lines.map((l, i) => (
        <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_90px_80px_100px_140px_auto]">
          <NativeSelect aria-label="Ingredient" required value={l.ingredientId} onChange={(e) => patch(i, { ingredientId: e.target.value, unit: '' })}>
            <option value="">Ingredient…</option>
            {ingredients.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}
          </NativeSelect>
          <Input aria-label="Quantity" placeholder="Quantity" required inputMode="decimal" value={l.quantity} onChange={(e) => patch(i, { quantity: e.target.value })} />
          <NativeSelect aria-label="Unit" value={l.unit || baseOf(l.ingredientId)} onChange={(e) => patch(i, { unit: e.target.value })}>
            {entryUnits(baseOf(l.ingredientId)).map((u) => <option key={u} value={u}>{u}</option>)}
          </NativeSelect>
          <Input aria-label="Total cost" placeholder="Cost ₹" required inputMode="decimal" value={l.cost} onChange={(e) => patch(i, { cost: e.target.value })} />
          <Input aria-label="Expiry date" type="date" value={l.expiryDate} onChange={(e) => patch(i, { expiryDate: e.target.value })} />
          <Button type="button" variant="ghost" size="icon" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, n) => n !== i))}><Trash2 /></Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => setLines([...lines, { ingredientId: '', quantity: '', unit: '', cost: '', expiryDate: '' }])}><Plus /> Add line</Button>
      <Busy type="submit" busy={busy}>Record purchase</Busy>
    </form>
  );
}

function OperationForm({ onDone }: { onDone: () => Promise<unknown> }) {
  const ingredients = useIngredients();
  const [f, setF] = useState({ ingredientId: '', type: 'wastage', quantity: '', reason: '' });
  const [busy, setBusy] = useState(false);
  const unit = ingredients.find((i) => i.id === f.ingredientId)?.unit;
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api('/inventory/operations', { body: { ...f, quantity: Number(f.quantity) } });
          toast.success('Stock updated');
          await onDone();
        } catch (error) {
          toast.error((error as Error).message);
        }
        setBusy(false);
      }}
    >
      <Field label="Type">
        <NativeSelect value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
          <option value="wastage">Wastage</option><option value="expired">Discard expired</option><option value="return">Return to supplier</option><option value="adjustment">Manual adjustment (+/−)</option>
        </NativeSelect>
      </Field>
      <Field label="Ingredient">
        <NativeSelect required value={f.ingredientId} onChange={(e) => setF({ ...f, ingredientId: e.target.value })}>
          <option value="">Choose…</option>
          {ingredients.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </NativeSelect>
      </Field>
      <Field label={`Quantity${unit ? ` (${unit})` : ''}`} hint={f.type === 'adjustment' ? 'Use a negative number to reduce stock' : undefined}><Input required inputMode="decimal" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
      <Field label="Reason"><Input required minLength={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      <Busy type="submit" busy={busy}>Save</Busy>
    </form>
  );
}

export function Inventory() {
  const client = useQueryClient();
  const [dialog, setDialog] = useState<'purchase' | 'operation' | null>(null);
  const suppliers = useOptions('suppliers');
  const q = useQuery({ queryKey: ['inventory'], queryFn: () => api<Overview>('/inventory/overview') });
  const done = async () => {
    setDialog(null);
    await Promise.all(['inventory', 'resource'].map((k) => client.invalidateQueries({ queryKey: [k] })));
  };

  return (
    <>
      <PageHeader title="Inventory" description="Stock is reserved when the kitchen accepts an item and deducted when preparation starts">
        <Button onClick={() => setDialog('purchase')}><PackagePlus /> Record purchase</Button>
        <Button variant="outline" onClick={() => setDialog('operation')}><SlidersHorizontal /> Wastage / adjust</Button>
      </PageHeader>
      <Tabs defaultValue="stock">
        <TabsList className="flex-wrap">
          <TabsTrigger value="stock">Stock</TabsTrigger>
          <TabsTrigger value="alerts">Alerts ({q.data?.alerts.length ?? 0})</TabsTrigger>
          <TabsTrigger value="purchases">Purchases</TabsTrigger>
          <TabsTrigger value="ledger">Movement ledger</TabsTrigger>
          <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
        </TabsList>
        <TabsContent value="stock">
          <ResourceManager
            resource="ingredients"
            title="Ingredients"
            singular="Ingredient"
            deletion="none"
            filters={[{ name: 'unit', label: 'Unit', options: ['g', 'ml', 'piece', 'packet'].map((v) => ({ value: v, label: v })) }]}
            defaults={{ unit: 'g', category: 'General', isActive: true, minStock: 0, costPerUnit: 0 }}
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'sku', label: 'SKU' },
              { key: 'category', label: 'Category' },
              { key: 'available', label: 'Available', type: 'number', render: (r) => <span className={Number(r.available) <= Number(r.minStock) ? 'font-bold text-destructive' : ''}>{Number(r.available).toLocaleString('en-IN')} {String(r.unit)}</span> },
              { key: 'quantityReserved', label: 'Reserved', type: 'number' },
              { key: 'minStock', label: 'Minimum', type: 'number' },
              { key: 'costPerUnit', label: 'Cost / unit (₹)', type: 'number', render: (r) => (Number(r.costPerUnit) / 100).toFixed(2) },
              { key: 'expiryDate', label: 'Expiry', type: 'date' },
            ]}
            fields={[
              { name: 'name', label: 'Name', required: true },
              { name: 'sku', label: 'SKU', required: true },
              { name: 'category', label: 'Category' },
              { name: 'unit', label: 'Unit', type: 'select', required: true, options: ['g', 'ml', 'piece', 'packet'].map((v) => ({ value: v, label: v })) },
              { name: 'minStock', label: 'Minimum stock', type: 'number' },
              { name: 'costPerUnit', label: 'Cost per unit (₹)', type: 'number', scale: 100 },
              { name: 'supplierId', label: 'Supplier', type: 'select', options: suppliers },
              { name: 'expiryDate', label: 'Expiry date', type: 'date' },
              { name: 'isActive', label: 'Active', type: 'switch' },
            ]}
          />
        </TabsContent>
        <TabsContent value="alerts">
          <Card title="Low, out of stock and expiry alerts">
            {q.isLoading ? <Loading /> : !q.data?.alerts.length ? <Empty title="All stock levels are healthy" /> : (
              <ul className="divide-y">
                {q.data.alerts.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 px-4 py-2 text-sm">
                    <AlertTriangle className="size-4 text-warning" />
                    <span className="flex-1 font-medium">{a.name}</span>
                    <span className="capitalize">{a.kind}</span>
                    <span className="text-muted-foreground">{a.available} {a.unit} (min {a.minStock}){a.expiryDate ? ` · expires ${a.expiryDate}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>
        <TabsContent value="purchases">
          <Card title="Purchase history">
            {q.error ? <ErrorState error={q.error} /> : (
              <DataTable<Overview['purchases'][number]> rows={q.data?.purchases ?? []} empty="No purchases yet" columns={[{ key: 'purchasedOn', label: 'Date', type: 'date' }, { key: 'supplier', label: 'Supplier' }, { key: 'reference', label: 'Reference' }, { key: 'items', label: 'Items' }, { key: 'paymentMethod', label: 'Paid by' }, { key: 'totalCost', label: 'Cost', type: 'money' }]} />
            )}
          </Card>
        </TabsContent>
        <TabsContent value="ledger">
          <Card title="Last 150 stock movements">
            <DataTable<Overview['movements'][number]> rows={q.data?.movements ?? []} empty="No movements yet" columns={[{ key: 'createdAt', label: 'When', type: 'datetime' }, { key: 'ingredient', label: 'Ingredient' }, { key: 'type', label: 'Type' }, { key: 'quantity', label: 'Quantity', type: 'number', render: (m) => `${m.quantity} ${m.unit}` }, { key: 'value', label: 'Value', type: 'money' }, { key: 'note', label: 'Note' }, { key: 'by', label: 'By' }]} />
          </Card>
        </TabsContent>
        <TabsContent value="suppliers">
          <ResourceManager
            resource="suppliers"
            title="Suppliers"
            singular="Supplier"
            defaults={{ isActive: true }}
            columns={[{ key: 'name', label: 'Name' }, { key: 'contactName', label: 'Contact' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' }, { key: 'isActive', label: 'Active', render: (r) => (r.isActive ? 'Yes' : 'No') }]}
            fields={[{ name: 'name', label: 'Name', required: true }, { name: 'contactName', label: 'Contact person' }, { name: 'phone', label: 'Phone' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'address', label: 'Address', type: 'textarea' }, { name: 'isActive', label: 'Active', type: 'switch' }]}
          />
        </TabsContent>
      </Tabs>
      <FormDialog open={dialog === 'purchase'} onClose={() => setDialog(null)} title="Record a stock purchase">{dialog === 'purchase' && <PurchaseForm onDone={done} />}</FormDialog>
      <FormDialog open={dialog === 'operation'} onClose={() => setDialog(null)} title="Wastage, expiry, return or adjustment">{dialog === 'operation' && <OperationForm onDone={done} />}</FormDialog>
    </>
  );
}
