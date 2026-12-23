"use client";
import { createClient, isSupabaseConfigured } from './supabase-browser';
import { todayISO } from './format';

const DEMO_KEY = 'fishbiz_demo_v1';
const SETTINGS_KEY = 'fishbiz_settings_v1';

export type UdharWaParts = {
  header: string;
  customerLine: string;
  balanceLine: string;
  dateLine: string;
  shopLine: string;
  saleEntry: string;
  paymentEntry: string;
  closingLine: string;
  layout: string;
};

export type AppSettings = {
  businessName: string;
  ownerName: string;
  ownerTitle: string;
  logoDataUrl: string | null;   // custom uploaded logo (data URL)
  avatarDataUrl: string | null; // owner profile photo
  udharWhatsAppTemplate: string; // legacy (kept for migration/back-compat)
  udharWaParts: UdharWaParts;
};

export function defaultUdharWaParts(): UdharWaParts {
  return {
    header: '{businessName}',
    customerLine: 'Customer: {customerName}',
    balanceLine: 'Balance: Rs. {balance}',
    dateLine: 'Date: {date}',
    shopLine: 'Shop: {shop}',
    saleEntry: '- {date} {shop} | {fish} +Udhar Rs. {amount}',
    paymentEntry: '- {date} | Payment Received Rs. {amount} ({method}) | Bal Rs. {balance}',
    closingLine: '{closing}',
    // Layout controls order/combination. Empty rendered parts are omitted automatically.
    layout: '{header}\n\n{customerLine}\n{balanceLine}\n\nRecent Ledger:\n{ledgerLines}\n\n{closingLine}',
  };
}

export function defaultUdharWhatsAppTemplate() {
  return defaultUdharWaParts().layout;
}

function normalizeUdharWaParts(input: any): UdharWaParts {
  const d = defaultUdharWaParts();
  const src = (input && typeof input === 'object') ? input : {};
  const out: any = { ...d };
  (Object.keys(d) as (keyof UdharWaParts)[]).forEach((k) => {
    if (typeof src[k] === 'string') out[k] = src[k]; // allow empty string (user can delete a part)
  });
  return out as UdharWaParts;
}

export function defaultSettings(): AppSettings {
  return {
    businessName: 'Ray International Fish Trader',
    ownerName: 'Owner',
    ownerTitle: 'Manager / Admin',
    logoDataUrl: null,
    avatarDataUrl: null,
    udharWhatsAppTemplate: defaultUdharWhatsAppTemplate(),
    udharWaParts: defaultUdharWaParts(),
  };
}

export function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return defaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings();
    const p = JSON.parse(raw);
    const d = defaultSettings();
    // Migration: if old single-template exists but new parts don't, seed layout from it.
    const hasParts = p && typeof p === 'object' && p.udharWaParts && typeof p.udharWaParts === 'object';
    const legacyTemplate = (typeof p?.udharWhatsAppTemplate === 'string' && p.udharWhatsAppTemplate.trim()) ? p.udharWhatsAppTemplate : d.udharWhatsAppTemplate;
    const parts = hasParts ? normalizeUdharWaParts(p.udharWaParts) : { ...d.udharWaParts, layout: legacyTemplate || d.udharWaParts.layout };
    return {
      ...d,
      ...p,
      businessName: (p.businessName || d.businessName),
      udharWhatsAppTemplate: legacyTemplate,
      udharWaParts: parts,
    };
  } catch { return defaultSettings(); }
}
export function saveSettings(s: AppSettings) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    window.dispatchEvent(new Event('fishbiz-settings'));
  }
}

function renderTpl(tpl: string, vars: Record<string, string>) {
  let out = tpl ?? '';
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(v ?? '');
  }
  return out;
}

export function renderUdharWhatsAppTemplate(template: string, vars: Record<string, string>) {
  // Legacy renderer (kept for back-compat)
  let out = (template && template.trim()) ? template : defaultUdharWhatsAppTemplate();
  out = renderTpl(out, vars);
  if (!vars.ledgerLines || !vars.ledgerLines.trim()) {
    out = out.replace(/\n?Recent Ledger:\n?/g, '\n');
  }
  out = out.replace(/\n{3,}/g, '\n\n').trim();
  return out;
}

export type UdharWaRow = {
  type: 'sale' | 'payment';
  date: string;
  shop: string;
  fish: string;
  kg: string;
  rate: string;
  amount: string;
  method: string;
  note: string;
  balance: string;
};

export function buildUdharWhatsAppMessage(partsInput: UdharWaParts | undefined, ctx: {
  businessName: string; customerName: string; balance: string; date: string; shop: string; closing: string;
}, rows: UdharWaRow[]) {
  const parts = normalizeUdharWaParts(partsInput || defaultUdharWaParts());
  const baseVars: Record<string, string> = {
    businessName: ctx.businessName || '',
    customerName: ctx.customerName || '',
    balance: ctx.balance || '',
    date: ctx.date || '',
    shop: ctx.shop || '',
    closing: ctx.closing || '',
  };

  const renderedParts: Record<string, string> = {
    header: renderTpl(parts.header, baseVars).trim(),
    customerLine: renderTpl(parts.customerLine, baseVars).trim(),
    balanceLine: renderTpl(parts.balanceLine, baseVars).trim(),
    dateLine: renderTpl(parts.dateLine, baseVars).trim(),
    shopLine: renderTpl(parts.shopLine, baseVars).trim(),
    closingLine: renderTpl(parts.closingLine, baseVars).trim(),
  };

  const ledgerLines = rows.map((r) => {
    const vars: Record<string, string> = { ...baseVars, ...r };
    const tpl = r.type === 'sale' ? parts.saleEntry : parts.paymentEntry;
    return renderTpl(tpl, vars).trim();
  }).filter((l) => l.length > 0).join('\n\n');

  renderedParts.ledgerLines = ledgerLines;

  // Render layout. Empty parts become '' so user can delete parts cleanly.
  let out = renderTpl(parts.layout || defaultUdharWaParts().layout, renderedParts);

  // Also remove any unreplaced known placeholders gracefully.
  out = out.replace(/\{(header|customerLine|balanceLine|dateLine|shopLine|ledgerLines|closingLine|businessName|customerName|balance|date|shop|closing)\}/g, '');

  // Clean up lines that are now just dangling labels/punctuation from removed parts (common cases).
  const cleaned = out
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/g, ''))
    .filter((l) => {
      const t = l.trim();
      // drop lines that are only punctuation/labels left behind
      if (t === '' ) return true;
      if (/^(customer\s*:?\s*|balance\s*:?\s*rs\.?\s*|date\s*:?\s*|shop\s*:?\s*|recent ledger\s*:?\s*)$/i.test(t)) return false;
      return true;
    })
    .join('\n');

  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

export function findCustomerByName(db: DemoDB, name: string) {
  const n = name.trim().toLowerCase();
  if (!n) return undefined;
  return db.customers.find((c: any) => String(c.name || '').trim().toLowerCase() === n);
}

function seedDemo() {
  const today = todayISO();
  return {
    shops: [
      { id: 's1', name: 'Shop 97', shop_type: 'regular', address: 'Lahore', status: 'active', created_at: today },
      { id: 's2', name: 'Shop 98', shop_type: 'regular', address: 'Lahore', status: 'active', created_at: today },
    ],
    fish_types: [
      { id: 'f1', name: 'Rohu', default_purchase_price: 450, default_sell_price: 600, is_active: true },
      { id: 'f2', name: 'Mori', default_purchase_price: 400, default_sell_price: 550, is_active: true },
      { id: 'f3', name: 'Thaila', default_purchase_price: 500, default_sell_price: 700, is_active: true },
    ],
    staff: [
      { id: 'st1', full_name: 'Ali', phone: '0300-1111111', role_title: 'Salesman', default_shop_id: 's1', is_active: true },
      { id: 'st2', full_name: 'Ahmed', phone: '0300-2222222', role_title: 'Salesman', default_shop_id: 's2', is_active: true },
    ],
    customers: [
      { id: 'c_walkin', name: 'Walk-in Customer', phone: '' as string | null, address: '' as string | null, notes: 'Default walk-in' as string | null, is_active: true, is_archived: false },
      { id: 'c1', name: 'Usman', phone: '0300-3333333' as string | null, address: '' as string | null, notes: '' as string | null, is_active: true, is_archived: false },
    ],
    purchases: [] as any[],
    stock_movements: [] as any[],
    sales: [] as any[],
    sale_items: [] as any[],
    payments: [] as any[],
    customer_dues: [] as any[],
    expenses: [] as any[],
    malmunde_entries: [] as any[], // leftover stock held at shop (Malmunde)
    beopari_suppliers: [] as any[], // Beopari / Supplier Khata (separate from customers)
    beopari_entries: [] as any[], // maal/chalan received + payments made to beopari
  };
}

export type DemoDB = ReturnType<typeof seedDemo>;

export function loadDemo(): DemoDB {
  if (typeof window === 'undefined') return seedDemo();
  const raw = localStorage.getItem(DEMO_KEY);
  if (!raw) {
    const s = seedDemo();
    localStorage.setItem(DEMO_KEY, JSON.stringify(s));
    return s;
  }
  try {
    const parsed = JSON.parse(raw);
    // lightweight migration for older demo DBs
    if (!parsed.malmunde_entries) parsed.malmunde_entries = [];
    if (!parsed.beopari_suppliers) parsed.beopari_suppliers = [];
    if (!parsed.beopari_entries) parsed.beopari_entries = [];
    if (!parsed.shops) return seedDemo();
    parsed.customers = (parsed.customers || []).map((c: any) => ({ ...c, is_archived: !!c.is_archived }));
    return parsed;
  } catch { const s = seedDemo(); localStorage.setItem(DEMO_KEY, JSON.stringify(s)); return s; }
}
export function saveDemo(db: DemoDB) { if (typeof window !== 'undefined') localStorage.setItem(DEMO_KEY, JSON.stringify(db)); }
export function resetDemo() { if (typeof window !== 'undefined') { localStorage.removeItem(DEMO_KEY); } }
export function uid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'id_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function getMode() {
  return isSupabaseConfigured() ? 'supabase' : 'demo';
}
export function getSupabase() { return createClient(); }

// -------- stock / profit helpers (work on demo DB object) --------
export function stockForShopFish(db: DemoDB, shopId: string, fishTypeId: string) {
  let kg = 0;
  for (const m of db.stock_movements) {
    if (m.shop_id !== shopId || m.fish_type_id !== fishTypeId) continue;
    if (m.movement_type === 'purchase' || m.movement_type === 'transfer_in' || m.movement_type === 'adjustment') kg += Number(m.qty_kg);
    if (m.movement_type === 'sale' || m.movement_type === 'wastage' || m.movement_type === 'transfer_out' || m.movement_type === 'adjustment_remove') kg -= Number(m.qty_kg);
  }
  return Math.max(0, kg);
}
export function combinedStockForFish(db: DemoDB, fishTypeId: string) {
  const active = db.shops.filter(s => s.status === 'active').map(s => s.id);
  return active.reduce((sum, sid) => sum + stockForShopFish(db, sid, fishTypeId), 0);
}
export function avgCostPerKg(db: DemoDB, shopId: string, fishTypeId: string) {
  // average of purchases for this shop+fish; fallback to fish default
  const ps = db.purchases.filter(p => p.shop_id === shopId && p.fish_type_id === fishTypeId);
  const totalKg = ps.reduce((a,p)=>a+Number(p.qty_kg),0);
  const totalCost = ps.reduce((a,p)=>a+Number(p.total_cost),0);
  if (totalKg > 0) return totalCost/totalKg;
  const ft = db.fish_types.find(f=>f.id===fishTypeId);
  return Number(ft?.default_purchase_price || 0);
}

export function calcProfitForRange(db: DemoDB, from: string, to: string, shopId?: string) {
  const inRange = (d: string) => d >= from && d <= to;
  const sales = db.sales.filter(s => inRange(s.sale_date) && (!shopId || s.shop_id === shopId));
  const saleIds = new Set(sales.map(s=>s.id));
  const items = db.sale_items.filter(i => saleIds.has(i.sale_id));
  const revenue = items.reduce((a,i)=>a+Number(i.qty_kg)*Number(i.rate_per_kg),0);
  // include arat/extra charges that are stored on sale (so profit reflects actual billed amount)
  const arat = sales.reduce((a,s:any)=>a+Number(s.arat_amount||0),0);
  const cogs = items.reduce((a,i)=>a+Number(i.cost_total|| (Number(i.qty_kg)*Number(i.cost_per_kg_at_sale||0)) ),0);
  const wastage = db.stock_movements.filter(m=>m.movement_type==='wastage' && inRange(m.movement_date) && (!shopId || m.shop_id===shopId));
  const wastageCost = wastage.reduce((a,m)=>a + Number(m.qty_kg)*Number(m.unit_cost||0),0);
  const expenses = db.expenses.filter(e=>inRange(e.expense_date) && (!shopId || e.shop_id===shopId));
  const expenseTotal = expenses.reduce((a,e)=>a+Number(e.amount),0);
  const gross = (revenue + arat) - cogs - wastageCost;
  const net = gross - expenseTotal;
  return { revenue, arat, cogs, wastageCost, gross, expenseTotal, net, salesCount: sales.length };
}

export function totalPaymentsReceived(db: DemoDB, from: string, to: string, shopId?: string) {
  return db.payments.filter(p => p.payment_date >= from && p.payment_date <= to && (!shopId || p.shop_id === shopId) && p.method !== 'udhar' && p.sale_id).reduce((a,p)=>a+Number(p.amount),0);
}
export function totalExpenses(db: DemoDB, from: string, to: string, shopId?: string) {
  return db.expenses.filter(e=>e.expense_date>=from && e.expense_date<=to && (!shopId || e.shop_id===shopId)).reduce((a,e)=>a+Number(e.amount),0);
}
export function totalOutstandingUdhar(db: DemoDB, shopId?: string) {
  // sum of due balances for open dues (optionally by shop)
  return db.customer_dues.filter(d => (!shopId || d.shop_id === shopId)).reduce((a,d)=>a+Number(d.balance_due||0),0);
}
export function customerBalance(db: DemoDB, customerId: string) {
  return db.customer_dues.filter(d=>d.customer_id===customerId).reduce((a,d)=>a+Number(d.balance_due||0),0);
}

/** Rebuild dues and sale paid/due/status from original_due + standalone payments (no rows deleted). */
export function recomputeDuesDemo(next: DemoDB, customerIds: string[]) {
  for (const cid of [...new Set(customerIds.filter(Boolean))]) {
    const dues = (next.customer_dues || []).filter((d: any) => d.customer_id === cid)
      .sort((a: any, b: any) => String(a.opened_at || a.created_at || "").localeCompare(String(b.opened_at || b.created_at || "")));
    const pays = (next.payments || []).filter((p: any) => p.customer_id === cid && !p.sale_id)
      .sort((a: any, b: any) => String(a.payment_date || "").localeCompare(String(b.payment_date || "")));
    let remaining = pays.reduce((a: number, p: any) => a + Number(p.amount || 0), 0);
    for (const d of dues as any[]) {
      const orig = Number(d.original_due || 0);
      const applied = Math.min(orig, Math.max(0, remaining));
      const bal = Math.max(0, orig - applied);
      d.amount_paid = applied;
      d.balance_due = bal <= 0.01 ? 0 : bal;
      d.status = bal <= 0.01 ? "closed" : "open";
      d.closed_at = bal <= 0.01 ? (d.closed_at || new Date().toISOString()) : null;
      remaining -= applied;
    }
    for (const d of dues as any[]) {
      if (!d.sale_id) continue;
      const sale: any = (next.sales || []).find((x: any) => x.id === d.sale_id);
      if (!sale) continue;
      const due = Number(d.balance_due || 0);
      const paid = Math.max(0, Number(sale.total_amount || 0) - due);
      sale.amount_due = due;
      sale.amount_paid = paid;
      sale.payment_status = due <= 0.01 ? "paid" : (paid > 0 ? "partial" : "unpaid");
    }
  }
}

export function paymentsByMethod(db: DemoDB, from: string, to: string, shopId?: string) {
  const inRange = (d: string) => d >= from && d <= to;
  const rows = db.payments.filter((p:any)=> inRange(p.payment_date) && (!shopId || p.shop_id===shopId) && p.method !== 'udhar' && p.sale_id);
  const sum = (m:string) => rows.filter((p:any)=>p.method===m).reduce((a:number,p:any)=>a+Number(p.amount||0),0);
  return { cash: sum('cash'), jazzcash: sum('jazzcash'), easypaisa: sum('easypaisa'), bank_transfer: sum('bank_transfer') };
}


// -------- Malmunde (leftover stock held at shop) helpers --------
export function malmundeOnHand(db: DemoDB, shopId?: string) {
  return db.malmunde_entries
    .filter((m: any) => (m.status || 'on_hand') === 'on_hand' && (!shopId || m.shop_id === shopId))
    .reduce((a: number, m: any) => a + Number(m.qty_kg || 0), 0);
}
export function malmundeValueOnHand(db: DemoDB, shopId?: string) {
  return db.malmunde_entries
    .filter((m: any) => (m.status || 'on_hand') === 'on_hand' && (!shopId || m.shop_id === shopId))
    .reduce((a: number, m: any) => a + Number(m.estimated_value || (Number(m.qty_kg||0) * Number(m.rate_per_kg||0)) || 0), 0);
}

// -------- WhatsApp helpers (manual only) --------
export function normalizeWaPhone(phone: string) {
  let d = String(phone || '').replace(/[^\d]/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = '92' + d.slice(1); // Pakistan local -> international
  return d;
}
export function waLink(phone: string, text: string) {
  const p = normalizeWaPhone(phone);
  if (!p) return '';
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

// -------- Beopari / Supplier Khata (separate) --------
export function beopariBalance(db: DemoDB, beopariId: string) {
  const entries = (db.beopari_entries || []).filter((e: any) => e.beopari_id === beopariId);
  const purchased = entries.filter((e:any)=>e.entry_type==='maal').reduce((a:number,e:any)=>a+Number(e.total_amount||0),0);
  const paid = entries.filter((e:any)=>e.entry_type==='payment').reduce((a:number,e:any)=>a+Number(e.amount||0),0);
  return { purchased, paid, balance: Math.max(0, purchased - paid) };
}
export function totalBeopariPayable(db: DemoDB) {
  return (db.beopari_suppliers || []).reduce((a:number,b:any)=>a + beopariBalance(db,b.id).balance, 0);
}

// -------- Daily cash closing (Galla) --------
export function dailyCashSummary(db: DemoDB, date: string, shopId?: string) {
  const sid = (shopId && shopId !== 'all') ? shopId : undefined;
  const salesIn = db.payments
    .filter((p:any)=> p.payment_date===date && (!sid || p.shop_id===sid) && p.sale_id && p.method === 'cash')
    .reduce((a:number,p:any)=>a+Number(p.amount||0),0);
  const udharReceived = db.payments
    .filter((p:any)=> p.payment_date===date && (!sid || p.shop_id===sid) && !p.sale_id && p.method === 'cash')
    .reduce((a:number,p:any)=>a+Number(p.amount||0),0);
  const expensesOut = db.expenses
    .filter((e:any)=> e.expense_date===date && (!sid || e.shop_id===sid) && e.payment_method === 'cash')
    .reduce((a:number,e:any)=>a+Number(e.amount||0),0);
  const expected = (salesIn + udharReceived) - expensesOut;
  return { salesIn, udharReceived, expensesOut, expected };
}

