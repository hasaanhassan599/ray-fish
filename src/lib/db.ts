"use client";
import { createClient, isSupabaseConfigured } from "./supabase-browser";
import { loadDemo, type DemoDB } from "./store";

export type AppMode = "demo" | "supabase";

export function getMode(): AppMode {
  return isSupabaseConfigured() ? "supabase" : "demo";
}

export function getSupabase() {
  return createClient();
}

function errMsg(e: any) {
  return e?.message || e?.error_description || String(e || "Unknown error");
}

function n(v: any, d = 0) { const x = Number(v); return Number.isFinite(x) ? x : d; }

// Supabase UUID columns reject demo IDs like "c_walkin", "s1", "f1" or "".
// Validate every UUID before it reaches Supabase; resolve known demo IDs to
// real UUIDs from the loaded Supabase data, otherwise fall back to null.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): boolean {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

function cleanUuid(value: unknown): string | null {
  return isUuid(value) ? (value as string).trim().toLowerCase() : null;
}

/** Convert walk-in, empty, or non-UUID customer IDs to null for Supabase. */
export function customerIdForSupabase(value: unknown): string | null {
  return cleanUuid(value);
}

const UUID_FK_TABLES: Record<string, string | null> = {
  shop_id: "shops",
  related_shop_id: "shops",
  default_shop_id: "shops",
  fish_type_id: "fish_types",
  staff_id: "staff",
  customer_id: "customers",
  beopari_id: "beopari_suppliers",
  sale_id: "sales",
  related_sale_id: "sales",
  related_purchase_id: "purchases",
  transfer_ref: "stock_movements",
  created_by: "app_users",
};

let uuidLookup = new Map<string, string>();

function putUuid(map: Map<string, string>, table: string, id: unknown, name?: unknown) {
  const uuid = cleanUuid(id);
  if (!uuid) return;
  map.set(`${table}:${uuid}`, uuid);
  if (name != null && String(name).trim()) map.set(`${table}:${String(name).trim()}`, uuid);
}

function putAlias(map: Map<string, string>, table: string, alias: unknown, uuid: string | null) {
  if (uuid && alias != null && String(alias).trim()) map.set(`${table}:${String(alias).trim()}`, uuid);
}

function buildUuidLookup(data: DemoDB) {
  const map = new Map<string, string>();
  for (const r of (data.shops || []) as any[]) putUuid(map, "shops", r.id, r.name);
  for (const r of (data.fish_types || []) as any[]) putUuid(map, "fish_types", r.id, r.name);
  for (const r of (data.customers || []) as any[]) putUuid(map, "customers", r.id, r.name);
  for (const r of (data.staff || []) as any[]) putUuid(map, "staff", r.id, r.full_name);
  for (const r of (data.beopari_suppliers || []) as any[]) putUuid(map, "beopari_suppliers", r.id, r.name);
  for (const r of (data.sales || []) as any[]) putUuid(map, "sales", r.id);
  for (const r of (data.purchases || []) as any[]) putUuid(map, "purchases", r.id);
  for (const r of (data.stock_movements || []) as any[]) putUuid(map, "stock_movements", r.id);
  // Map demo/local IDs (e.g. "s1", "f1", "c1") to real Supabase UUIDs by display name.
  const demo = loadDemo();
  for (const r of (demo.shops || []) as any[]) putAlias(map, "shops", r.id, map.get(`shops:${r.name}`) || null);
  for (const r of (demo.fish_types || []) as any[]) putAlias(map, "fish_types", r.id, map.get(`fish_types:${r.name}`) || null);
  for (const r of (demo.customers || []) as any[]) putAlias(map, "customers", r.id, map.get(`customers:${r.name}`) || null);
  for (const r of (demo.staff || []) as any[]) putAlias(map, "staff", r.id, map.get(`staff:${r.full_name}`) || null);
  for (const r of (demo.beopari_suppliers || []) as any[]) putAlias(map, "beopari_suppliers", r.id, map.get(`beopari_suppliers:${r.name}`) || null);
  uuidLookup = map;
}

/** Resolve a demo/placeholder ID to a real Supabase UUID, or null if unknown. */
export function resolveDbId(table: string, value: unknown): string | null {
  const uuid = cleanUuid(value);
  if (uuid) return uuid;
  if (value == null || value === "") return null;
  return uuidLookup.get(`${table}:${String(value).trim()}`) || null;
}

async function ensureUuidLookup() {
  if (uuidLookup.size) return;
  try { await fetchDb(); } catch { /* sanitizer will fall back to null */ }
}

function sanitizeUuidRow(table: string, row: any, isPatch = false): any {
  if (!row || typeof row !== "object") return row;
  const out: any = { ...row };
  if (!isPatch && "id" in out && !isUuid(out.id)) delete out.id;
  for (const [col, target] of Object.entries(UUID_FK_TABLES)) {
    if (!(col in out)) continue;
    const val = out[col];
    if (val == null || val === "") { out[col] = null; continue; }
    const uuid = cleanUuid(val);
    out[col] = uuid || (target ? (uuidLookup.get(`${target}:${String(val).trim()}`) || null) : null);
  }
  return out;
}

function insertRow(table: string, row: any) {
  return getSupabase().from(table).insert(sanitizeUuidRow(table, row));
}
function insertRows(table: string, rows: any[]) {
  return getSupabase().from(table).insert(rows.map((r) => sanitizeUuidRow(table, r)));
}
function updateRow(table: string, patch: any) {
  return getSupabase().from(table).update(sanitizeUuidRow(table, patch, true));
}

function mapSale(r: any) {
  return {
    id: r.id, shop_id: r.shop_id, customer_id: r.customer_id ?? null, staff_id: r.staff_id ?? null,
    sale_date: String(r.sale_date).slice(0, 10),
    subtotal: n(r.subtotal), base_amount: n(r.base_amount, n(r.subtotal)),
    arat_enabled: !!r.arat_enabled, arat_percent: n(r.arat_percent), arat_amount: n(r.arat_amount),
    discount: n(r.discount), total_amount: n(r.total_amount), amount_paid: n(r.amount_paid), amount_due: n(r.amount_due),
    payment_status: r.payment_status, notes: r.notes ?? null, created_at: r.created_at,
  };
}
function mapSaleItem(r: any) {
  return {
    id: r.id, sale_id: r.sale_id, fish_type_id: r.fish_type_id, qty_kg: n(r.qty_kg), rate_per_kg: n(r.rate_per_kg),
    line_total: n(r.line_total), cost_per_kg_at_sale: n(r.cost_per_kg_at_sale), cost_total: n(r.cost_total),
    size_label: r.size_label ?? null, created_at: r.created_at,
  };
}
function mapPayment(r: any) {
  return {
    id: r.id, sale_id: r.sale_id ?? null, customer_id: r.customer_id ?? null, shop_id: r.shop_id,
    payment_date: String(r.payment_date).slice(0, 10), method: r.method, amount: n(r.amount),
    reference: r.reference ?? null, notes: r.notes ?? null, created_at: r.created_at,
  };
}
function mapDue(r: any) {
  return {
    id: r.id, customer_id: r.customer_id, sale_id: r.sale_id, shop_id: r.shop_id,
    original_due: n(r.original_due), amount_paid: n(r.amount_paid), balance_due: n(r.balance_due),
    status: r.status, opened_at: r.opened_at, closed_at: r.closed_at ?? null, created_at: r.created_at,
  };
}
function mapMovement(r: any) {
  return {
    id: r.id, shop_id: r.shop_id, fish_type_id: r.fish_type_id, movement_type: r.movement_type,
    qty_kg: n(r.qty_kg), unit_cost: n(r.unit_cost), movement_date: String(r.movement_date).slice(0, 10),
    related_sale_id: r.related_sale_id ?? null, related_purchase_id: r.related_purchase_id ?? null,
    transfer_ref: r.transfer_ref ?? null, related_shop_id: r.related_shop_id ?? null,
    notes: r.notes ?? null, created_at: r.created_at,
  };
}
function mapExpense(r: any) {
  return {
    id: r.id, shop_id: r.shop_id, category: r.category, amount: n(r.amount),
    expense_date: String(r.expense_date).slice(0, 10), payment_method: r.payment_method,
    description: r.description ?? null, notes: r.description ?? null, created_at: r.created_at,
  };
}
function mapPurchase(r: any) {
  return {
    id: r.id, shop_id: r.shop_id, fish_type_id: r.fish_type_id, purchase_date: String(r.purchase_date).slice(0, 10),
    qty_kg: n(r.qty_kg), price_per_kg: n(r.price_per_kg), total_cost: n(r.total_cost),
    supplier_name: r.supplier_name ?? null, notes: r.notes ?? null, created_at: r.created_at,
  };
}
function mapMalmunde(r: any) {
  return {
    id: r.id, shop_id: r.shop_id, fish_type_id: r.fish_type_id, entry_date: String(r.entry_date).slice(0, 10),
    size_label: r.size_label ?? null, qty_kg: n(r.qty_kg), rate_per_kg: n(r.rate_per_kg),
    estimated_value: n(r.estimated_value), status: r.status || "on_hand", notes: r.notes ?? null, created_at: r.created_at,
  };
}
function mapBeopari(r: any) {
  return { id: r.id, name: r.name, phone: r.phone ?? null, city: r.city ?? null, notes: r.notes ?? null, is_active: r.is_active !== false, created_at: r.created_at };
}
function mapBeopariEntry(r: any) {
  return {
    id: r.id, entry_type: r.entry_type, beopari_id: r.beopari_id, shop_id: r.shop_id, fish_type_id: r.fish_type_id ?? null,
    date: String(r.date).slice(0, 10), peti_count: n(r.peti_count), qty_kg: n(r.qty_kg), rate_per_kg: n(r.rate_per_kg),
    total_amount: n(r.total_amount), amount: n(r.amount), payment_method: r.payment_method ?? null, notes: r.notes ?? null, created_at: r.created_at,
  };
}

export async function fetchDb(): Promise<DemoDB> {
  if (getMode() === "demo") return loadDemo();
  const sb = getSupabase();
  const results = await Promise.all([
    sb.from("shops").select("*").order("created_at", { ascending: true }),
    sb.from("fish_types").select("*").order("name", { ascending: true }),
    sb.from("staff").select("*").order("created_at", { ascending: true }),
    sb.from("customers").select("*").order("name", { ascending: true }),
    sb.from("purchases").select("*").order("purchase_date", { ascending: false }).order("created_at", { ascending: false }),
    sb.from("stock_movements").select("*").order("movement_date", { ascending: false }).order("created_at", { ascending: false }),
    sb.from("sales").select("*").order("sale_date", { ascending: false }).order("created_at", { ascending: false }),
    sb.from("sale_items").select("*").order("created_at", { ascending: true }),
    sb.from("payments").select("*").order("payment_date", { ascending: false }).order("created_at", { ascending: false }),
    sb.from("customer_dues").select("*").order("created_at", { ascending: true }),
    sb.from("expenses").select("*").order("expense_date", { ascending: false }).order("created_at", { ascending: false }),
    sb.from("malmunde_entries").select("*").order("entry_date", { ascending: false }).order("created_at", { ascending: false }),
    sb.from("beopari_suppliers").select("*").order("name", { ascending: true }),
    sb.from("beopari_entries").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }),
  ]);

  // If migration 005 tables are missing, malmunde/beopari queries will error; tolerate them but not core tables.
  const names = ["shops","fish_types","staff","customers","purchases","stock_movements","sales","sale_items","payments","customer_dues","expenses","malmunde_entries","beopari_suppliers","beopari_entries"] as const;
  const errs: string[] = [];
  results.forEach((r, i) => { if (r.error) errs.push(`${names[i]}: ${r.error.message}`); });
  const coreMissing = errs.filter((e) => !e.startsWith("malmunde_entries:") && !e.startsWith("beopari_suppliers:") && !e.startsWith("beopari_entries:"));
  if (coreMissing.length) throw new Error(coreMissing.join(" | "));

  const [shops, fish_types, staff, customers, purchases, stock_movements, sales, sale_items, payments, customer_dues, expenses, malmunde_entries, beopari_suppliers, beopari_entries] = results;
  const db: DemoDB = {
    shops: (shops.data || []).map((r: any) => ({ id: r.id, name: r.name, shop_type: r.shop_type, address: r.address ?? null, status: r.status, created_at: r.created_at })),
    fish_types: (fish_types.data || []).map((r: any) => ({ id: r.id, name: r.name, default_purchase_price: n(r.default_purchase_price), default_sell_price: n(r.default_sell_price), is_active: r.is_active !== false })),
    staff: (staff.data || []).map((r: any) => ({ id: r.id, full_name: r.full_name, phone: r.phone ?? null, role_title: r.role_title ?? null, default_shop_id: r.default_shop_id ?? null, is_active: r.is_active !== false, created_at: r.created_at })),
    customers: (customers.data || []).map((r: any) => ({ id: r.id, name: r.name, phone: r.phone ?? null, address: r.address ?? null, notes: r.notes ?? null, is_active: r.is_active !== false, is_archived: !!r.is_archived })),
    purchases: (purchases.data || []).map(mapPurchase),
    stock_movements: (stock_movements.data || []).map(mapMovement),
    sales: (sales.data || []).map(mapSale),
    sale_items: (sale_items.data || []).map(mapSaleItem),
    payments: (payments.data || []).map(mapPayment),
    customer_dues: (customer_dues.data || []).map(mapDue),
    expenses: (expenses.data || []).map(mapExpense),
    malmunde_entries: (malmunde_entries.data || []).map(mapMalmunde),
    beopari_suppliers: (beopari_suppliers.data || []).map(mapBeopari),
    beopari_entries: (beopari_entries.data || []).map(mapBeopariEntry),
  } as DemoDB;
  buildUuidLookup(db);
  return db;
}

async function must<T>(p: PromiseLike<{ data: T; error: any }>) {
  const r: any = await p;
  if (r.error) throw new Error(errMsg(r.error));
  return r.data as T;
}

export async function insertShop(row: any) { return must(insertRow("shops", row).select().single()); }
export async function updateShop(id: string, patch: any) { return must(updateRow("shops", patch).eq("id", id).select().single()); }
export async function insertFishType(row: any) { return must(insertRow("fish_types", row).select().single()); }
export async function updateFishType(id: string, patch: any) { return must(updateRow("fish_types", patch).eq("id", id).select().single()); }
export async function insertStaff(row: any) { return must(insertRow("staff", row).select().single()); }
export async function updateStaff(id: string, patch: any) { return must(updateRow("staff", patch).eq("id", id).select().single()); }
export async function insertCustomer(row: any) { return must(insertRow("customers", row).select().single()); }
export async function updateCustomer(id: string, patch: any) { return must(updateRow("customers", patch).eq("id", id).select().single()); }
export async function insertExpense(row: any) { return must(insertRow("expenses", row).select().single()); }
export async function insertPayment(row: any) { return must(insertRow("payments", row).select().single()); }
export async function updateCustomerDue(id: string, patch: any) { return must(updateRow("customer_dues", patch).eq("id", id).select().single()); }
export async function insertCustomerDue(row: any) { return must(insertRow("customer_dues", row).select().single()); }
export async function insertMalmunde(row: any) { return must(insertRow("malmunde_entries", row).select().single()); }
export async function insertPurchase(row: any) { return must(insertRow("purchases", row).select().single()); }
export async function insertStockMovement(row: any) { return must(insertRow("stock_movements", row).select().single()); }
export async function insertStockMovements(rows: any[]) { if (!rows.length) return []; return must(insertRows("stock_movements", rows).select()); }
export async function insertBeopariSupplier(row: any) { return must(insertRow("beopari_suppliers", row).select().single()); }
export async function updateBeopariSupplier(id: string, patch: any) { return must(updateRow("beopari_suppliers", patch).eq("id", id).select().single()); }
export async function insertBeopariEntry(row: any) { return must(insertRow("beopari_entries", row).select().single()); }
export async function updateMalmunde(id: string, patch: any) { return updateWithFallback("malmunde_entries", id, patch); }
export async function updateExpense(id: string, patch: any) { return must(updateRow("expenses", patch).eq("id", id).select().single()); }
export async function updatePayment(id: string, patch: any) { return must(updateRow("payments", patch).eq("id", id).select().single()); }
export async function updateSale(id: string, patch: any) { return updateWithFallback("sales", id, patch); }
export async function updateSaleItem(id: string, patch: any) { return updateWithFallback("sale_items", id, patch); }
export async function insertSaleItem(row: any) { return insertWithFallback("sale_items", row); }
export async function updateStockMovement(id: string, patch: any) { return must(updateRow("stock_movements", patch).eq("id", id).select().single()); }

const OPTIONAL_COLUMNS = ["base_amount","arat_enabled","arat_percent","arat_amount","size_label","is_archived","description","notes"];

async function updateWithFallback(table: string, id: string, patch: any) {
  await ensureUuidLookup();
  const sb = getSupabase();
  const cleanPatch = sanitizeUuidRow(table, patch, true);
  let r: any = await sb.from(table).update(cleanPatch).eq("id", id).select().single();
  if (r.error) {
    const msg = String(r.error.message || "").toLowerCase();
    const cleaned = { ...cleanPatch };
    let changed = false;
    for (const k of OPTIONAL_COLUMNS) { if (k in cleaned && msg.includes(k)) { delete cleaned[k]; changed = true; } }
    if (changed) r = await sb.from(table).update(cleaned).eq("id", id).select().single();
  }
  if (r.error) throw new Error(errMsg(r.error));
  return r.data;
}

export async function recomputeDuesForCustomers(customerIds: string[]) {
  const sb = getSupabase();
  await ensureUuidLookup();
  const ids = [...new Set(customerIds.map((id) => resolveDbId("customers", id)).filter(Boolean) as string[])];
  for (const customerId of ids) {
    const { data: dueRows, error: dErr } = await sb.from("customer_dues").select("*").eq("customer_id", customerId)
      .order("opened_at", { ascending: true }).order("created_at", { ascending: true });
    if (dErr) throw new Error(errMsg(dErr));
    const { data: pays, error: pErr } = await sb.from("payments").select("*").eq("customer_id", customerId).is("sale_id", null)
      .order("payment_date", { ascending: true }).order("created_at", { ascending: true });
    if (pErr) throw new Error(errMsg(pErr));
    let remaining = (pays || []).reduce((a: number, p: any) => a + n(p.amount), 0);
    const appliedById: Record<string, number> = {};
    for (const d of (dueRows || [])) {
      const orig = n((d as any).original_due);
      const applied = Math.min(orig, Math.max(0, remaining));
      const bal = Math.max(0, orig - applied);
      appliedById[(d as any).id] = applied;
      const patch: any = {
        amount_paid: applied,
        balance_due: bal <= 0.01 ? 0 : bal,
        status: bal <= 0.01 ? "closed" : "open",
        closed_at: bal <= 0.01 ? ((d as any).closed_at || new Date().toISOString()) : null,
      };
      const u = await sb.from("customer_dues").update(patch).eq("id", (d as any).id);
      if (u.error) throw new Error(errMsg(u.error));
      remaining -= applied;
    }
    // Keep sales paid/due/status in sync with its customer_due row (no history deleted)
    const { data: saleRows } = await sb.from("sales").select("id, total_amount").eq("customer_id", customerId);
    const totalById: Record<string, number> = {};
    for (const sr of (saleRows || [])) totalById[(sr as any).id] = n((sr as any).total_amount);
    for (const d of (dueRows || [])) {
      if (!(d as any).sale_id) continue;
      const bal = Math.max(0, n((d as any).original_due) - (appliedById[(d as any).id] || 0));
      const total = totalById[(d as any).sale_id] ?? n((d as any).original_due);
      const paid = Math.max(0, total - bal);
      const status = bal <= 0.01 ? "paid" : (paid > 0 ? "partial" : "unpaid");
      const upd = await sb.from("sales").update({ amount_due: bal <= 0.01 ? 0 : bal, amount_paid: paid, payment_status: status }).eq("id", (d as any).sale_id);
      if (upd.error) throw new Error(errMsg(upd.error));
    }
  }
}

export async function reapplyUdharPayment(paymentId: string, opts: {
  customer_id: string; shop_id: string; payment_date: string; method: string; amount: number;
  notes?: string | null; previous_customer_id?: string | null;
}) {
  await ensureUuidLookup();
  const customerId = resolveDbId("customers", opts.customer_id);
  const shopId = resolveDbId("shops", opts.shop_id);
  if (!customerId) throw new Error("Select a valid customer for this udhar payment.");
  if (!shopId) throw new Error("Select a valid shop for this udhar payment.");
  const pay = await must(updateRow("payments", {
    customer_id: customerId, shop_id: shopId, payment_date: opts.payment_date,
    method: opts.method, amount: opts.amount, notes: opts.notes || null,
  }).eq("id", paymentId).select().single());
  await recomputeDuesForCustomers([opts.previous_customer_id || "", customerId]);
  return pay;
}

async function insertWithFallback(table: string, row: any) {
  await ensureUuidLookup();
  const sb = getSupabase();
  const cleanRow = sanitizeUuidRow(table, row);
  let r: any = await sb.from(table).insert(cleanRow).select().single();
  if (r.error) {
    const msg = String(r.error.message || "").toLowerCase();
    // retry without optional columns that may not exist before migration 005/004
    const optional = OPTIONAL_COLUMNS;
    const cleaned = { ...cleanRow };
    let changed = false;
    for (const k of optional) { if (k in cleaned && msg.includes(k)) { delete cleaned[k]; changed = true; } }
    if (changed) r = await sb.from(table).insert(cleaned).select().single();
  }
  if (r.error) throw new Error(errMsg(r.error));
  return r.data;
}
async function insertManyWithFallback(table: string, rows: any[]) {
  if (!rows.length) return [];
  await ensureUuidLookup();
  const sb = getSupabase();
  const cleanRows = rows.map((r) => sanitizeUuidRow(table, r));
  let r: any = await sb.from(table).insert(cleanRows).select();
  if (r.error) {
    const msg = String(r.error.message || "").toLowerCase();
    const optional = OPTIONAL_COLUMNS;
    let changed = false;
    const cleaned = cleanRows.map((row) => {
      const c = { ...row };
      for (const k of optional) { if (k in c && msg.includes(k)) { delete c[k]; changed = true; } }
      return c;
    });
    if (changed) r = await sb.from(table).insert(cleaned).select();
  }
  if (r.error) throw new Error(errMsg(r.error));
  return r.data;
}

export async function insertSaleBundle(payload: {
  sale: any; items: any[]; stockMovements: any[]; payments: any[]; due?: any | null;
}) {
  const sale: any = await insertWithFallback("sales", payload.sale);
  if (payload.items.length) await insertManyWithFallback("sale_items", payload.items.map((x) => ({ ...x, sale_id: sale.id })));
  if (payload.stockMovements.length) await must(insertRows("stock_movements", payload.stockMovements.map((x) => ({ ...x, related_sale_id: sale.id }))).select());
  if (payload.payments.length) await must(insertRows("payments", payload.payments.map((x) => ({ ...x, sale_id: sale.id }))).select());
  if (payload.due) await insertWithFallback("customer_dues", { ...payload.due, sale_id: sale.id });
  return sale;
}

export async function recordUdharPayment(opts: {
  customer_id: string; shop_id: string; payment_date: string; method: string; amount: number; reference?: string | null; notes?: string | null;
}) {
  const sb = getSupabase();
  await ensureUuidLookup();
  const customerId = resolveDbId("customers", opts.customer_id);
  const shopId = resolveDbId("shops", opts.shop_id);
  if (!customerId) throw new Error("Select a valid customer for this udhar payment.");
  if (!shopId) throw new Error("Select a valid shop for this udhar payment.");
  // read fresh dues for this customer (source of truth)
  const { data: dueRows, error: dueErr } = await sb.from("customer_dues").select("*").eq("customer_id", customerId).gt("balance_due", 0).order("opened_at", { ascending: true }).order("created_at", { ascending: true });
  if (dueErr) throw new Error(errMsg(dueErr));
  const dues = (dueRows || []).map(mapDue) as any[];
  const balance = dues.reduce((a, d) => a + Number(d.balance_due || 0), 0);
  if (opts.amount <= 0) throw new Error("Amount must be greater than 0.");
  if (opts.amount > balance + 0.01) throw new Error(`Amount is more than outstanding balance (Rs. ${balance.toLocaleString("en-PK")}).`);
  const pay = await must(insertRow("payments", {
    sale_id: null, customer_id: customerId, shop_id: shopId, payment_date: opts.payment_date,
    method: opts.method, amount: opts.amount, reference: opts.reference || null, notes: opts.notes || "Udhar payment received",
  }).select().single());
  let remaining = opts.amount;
  for (const d of dues) {
    if (remaining <= 0.001) break;
    const payAmt = Math.min(remaining, Number(d.balance_due));
    const newPaid = Number(d.amount_paid) + payAmt;
    const newBal = Math.max(0, Number(d.balance_due) - payAmt);
    const patch: any = { amount_paid: newPaid, balance_due: newBal, status: newBal <= 0.01 ? "closed" : "open", closed_at: newBal <= 0.01 ? new Date().toISOString() : null };
    if (newBal <= 0.01) patch.balance_due = 0;
    const upd = await sb.from("customer_dues").update(patch).eq("id", d.id).select().single();
    if (upd.error) throw new Error(errMsg(upd.error));
    remaining -= payAmt;
  }
  return pay;
}

export async function loadDb(): Promise<DemoDB> {
  if (getMode() === "demo") return loadDemo();
  return await fetchDb();
}

export function safeLocalLoad(): DemoDB {
  return loadDemo();
}
