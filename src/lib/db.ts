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

export async function deleteFishType(id: string) {
  const sb = getSupabase();
  await ensureUuidLookup();
  const fishId = resolveDbId("fish_types", id);
  if (!fishId) throw new Error("Invalid fish type ID.");

  const refs: [string, string, string][] = [
    ["sale_items", "fish_type_id", "sales"],
    ["purchases", "fish_type_id", "purchases/stock-in"],
    ["stock_movements", "fish_type_id", "stock movements"],
    ["malmunde_entries", "fish_type_id", "malmunde entries"],
    ["beopari_entries", "fish_type_id", "beopari entries"],
  ];
  for (const [table, col, label] of refs) {
    const r = await sb.from(table).select("id").eq(col, fishId).limit(1);
    if (r.error) {
      if (OPTIONAL_TABLES.has(table) && isMissingTableError(r.error)) continue;
      throw new Error(`${table}: ${errMsg(r.error)}`);
    }
    if ((r.data || []).length > 0) {
      throw new Error(`Cannot delete this fish type because it is used in ${label}. Remove those records first, or keep this fish type.`);
    }
  }

  const d = await sb.from("fish_types").delete().eq("id", fishId);
  if (d.error) {
    const msg = errMsg(d.error);
    if (msg.toLowerCase().includes("foreign key") || msg.toLowerCase().includes("violates")) {
      throw new Error("Cannot delete this fish type because it is linked to existing sales/stock records.");
    }
    throw new Error(isRlsError(d.error) ? `${msg} (Only a Supabase admin can delete fish types.)` : msg);
  }
}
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

/** Permanently delete a zero-balance customer without breaking foreign keys.
 *  Historical sales/payments are kept with customer_id = null.
 *  Closed customer_dues rows (the NOT NULL customer ledger) are removed first. */
export async function deleteCustomerPermanently(id: string) {
  const sb = getSupabase();
  await ensureUuidLookup();
  const customerId = resolveDbId("customers", id);
  if (!customerId) throw new Error("Invalid customer ID.");
  const { data: openDues, error: dErr } = await sb.from("customer_dues")
    .select("id, balance_due").eq("customer_id", customerId).gt("balance_due", 0);
  if (dErr) throw new Error(errMsg(dErr));
  if ((openDues || []).length) throw new Error("Cannot delete a customer with outstanding balance. Clear the balance first.");
  let r = await sb.from("sales").update({ customer_id: null }).eq("customer_id", customerId);
  if (r.error) throw new Error(errMsg(r.error));
  r = await sb.from("payments").update({ customer_id: null }).eq("customer_id", customerId);
  if (r.error) throw new Error(errMsg(r.error));
  r = await sb.from("customer_dues").delete().eq("customer_id", customerId);
  if (r.error) throw new Error(errMsg(r.error));
  r = await sb.from("customers").delete().eq("id", customerId);
  if (r.error) {
    const msg = errMsg(r.error);
    throw new Error(String(msg).toLowerCase().includes("row-level security")
      ? `${msg} (Only a Supabase admin can permanently delete customers.)` : msg);
  }
}

const OPTIONAL_TABLES = new Set(["malmunde_entries", "beopari_suppliers", "beopari_entries"]);

function isMissingTableError(e: any) {
  const msg = String(errMsg(e)).toLowerCase();
  return msg.includes("could not find") || msg.includes("does not exist") || msg.includes("schema cache");
}

function isNotNullError(e: any) {
  const msg = String(errMsg(e)).toLowerCase();
  return msg.includes("not-null") || msg.includes("not null");
}

function isRlsError(e: any) {
  return String(errMsg(e)).toLowerCase().includes("row-level security");
}

/** Delete a shop while keeping linked financial history (shop_id -> null).
 *  Requires migration 006_shop_delete_set_null.sql to allow NULL shop_id. */
export async function deleteShop(id: string) {
  const sb = getSupabase();
  await ensureUuidLookup();
  const shopId = resolveDbId("shops", id);
  if (!shopId) throw new Error("Invalid shop ID.");
  const unlinks: [string, string][] = [
    ["sales", "shop_id"],
    ["expenses", "shop_id"],
    ["stock_movements", "shop_id"],
    ["stock_movements", "related_shop_id"],
    ["payments", "shop_id"],
    ["customer_dues", "shop_id"],
    ["purchases", "shop_id"],
    ["staff", "default_shop_id"],
    ["app_users", "shop_id"],
    ["malmunde_entries", "shop_id"],
    ["beopari_entries", "shop_id"],
  ];
  for (const [table, col] of unlinks) {
    const u = await sb.from(table).update({ [col]: null }).eq(col, shopId);
    if (u.error) {
      if (OPTIONAL_TABLES.has(table) && isMissingTableError(u.error)) continue;
      if (isNotNullError(u.error)) {
        throw new Error(`Your Supabase schema still requires ${table}.${col}. Run supabase/migrations/006_shop_delete_set_null.sql in the Supabase SQL Editor, then retry.`);
      }
      throw new Error(`${table}: ${errMsg(u.error)}`);
    }
  }
  const d = await sb.from("shops").delete().eq("id", shopId);
  if (d.error) {
    const msg = errMsg(d.error);
    throw new Error(isRlsError(d.error) ? `${msg} (Only a Supabase admin can delete shops.)` : msg);
  }
}

/** Delete one saved register row and reverse its stock / udhar effect. */
export async function deleteRegisterEntry(kind: "Sale" | "Expense" | "Malmunde" | "Udhar Rcpt", id: string) {
  const sb = getSupabase();
  await ensureUuidLookup();
  const uuid = cleanUuid(id);
  if (!uuid) throw new Error("Invalid register entry ID.");

  const del = async (table: string) => {
    const r = await sb.from(table).delete().eq("id", uuid);
    if (r.error) {
      const msg = errMsg(r.error);
      if (table === "malmunde_entries" && isMissingTableError(r.error)) {
        throw new Error("Malmunde table is missing in Supabase. Run migration 005 first.");
      }
      throw new Error(isRlsError(r.error) ? `${msg} (Only a Supabase admin can delete register entries.)` : `${table}: ${msg}`);
    }
  };
  const delWhere = async (table: string, col: string, val: string) => {
    const r = await sb.from(table).delete().eq(col, val);
    if (r.error) {
      const msg = errMsg(r.error);
      throw new Error(isRlsError(r.error) ? `${msg} (Only a Supabase admin can delete register entries.)` : `${table}: ${msg}`);
    }
  };

  if (kind === "Sale") {
    const sale = await must(sb.from("sales").select("customer_id").eq("id", uuid).maybeSingle());
    const customerId = sale?.customer_id || null;
    // Remove dependent rows first so stock, cash and udhar are fully reversed.
    await delWhere("payments", "sale_id", uuid);
    await delWhere("stock_movements", "related_sale_id", uuid);
    await delWhere("sale_items", "sale_id", uuid);
    await delWhere("customer_dues", "sale_id", uuid);
    await del("sales");
    if (customerId) await recomputeDuesForCustomers([customerId]);
  } else if (kind === "Expense") {
    await del("expenses");
  } else if (kind === "Malmunde") {
    await del("malmunde_entries");
  } else if (kind === "Udhar Rcpt") {
    const pay = await must(sb.from("payments").select("customer_id").eq("id", uuid).maybeSingle());
    const customerId = pay?.customer_id || null;
    await del("payments");
    if (customerId) await recomputeDuesForCustomers([customerId]);
  }
}

/** One-click restore of saved local Demo (localStorage) data into Supabase.
 *  Maps demo IDs to real Supabase UUIDs, converts "c_walkin" to null, and
 *  matches existing rows by name/signature so repeat imports never duplicate. */
export async function migrateDemoToSupabase(demo: DemoDB): Promise<{ created: Record<string, number>; skipped: number; errors: string[] }> {
  if (getMode() !== "supabase") throw new Error("Connect Supabase before importing local demo data.");
  const live = await fetchDb(); // also builds uuidLookup for demo-ID alias resolution
  const created: Record<string, number> = {};
  const errors: string[] = [];
  let skipped = 0;
  const bump = (table: string) => { created[table] = (created[table] || 0) + 1; };
  const key = (v: unknown) => String(v ?? "").trim().toLowerCase();
  const uuidOrNull = (v: unknown) => isUuid(v) ? (v as string).trim().toLowerCase() : null;

  const idMaps: Record<string, Map<string, string>> = {
    shops: new Map(), fish_types: new Map(), staff: new Map(), customers: new Map(),
    beopari_suppliers: new Map(), purchases: new Map(), sales: new Map(), stock_movements: new Map(),
  };
  const liveByName: Record<string, Map<string, string>> = {
    shops: new Map(), fish_types: new Map(), staff: new Map(), customers: new Map(), beopari_suppliers: new Map(),
  };
  const seed = (table: string, rows: any[], nameField?: string) => {
    for (const r of rows || []) {
      const id = String(r.id);
      idMaps[table].set(id, id);
      if (nameField) liveByName[table].set(key(r[nameField]), id);
    }
  };
  seed("shops", live.shops, "name");
  seed("fish_types", live.fish_types, "name");
  seed("staff", live.staff, "full_name");
  seed("customers", live.customers, "name");
  seed("beopari_suppliers", live.beopari_suppliers, "name");
  seed("purchases", live.purchases);
  seed("sales", live.sales);
  seed("stock_movements", live.stock_movements);

  const mapRef = (table: string, value: unknown): string | null => {
    if (value == null || value === "" || value === "c_walkin") return null;
    const direct = uuidOrNull(value);
    if (direct && idMaps[table]?.has(direct)) return direct;
    const mapped = idMaps[table]?.get(String(value));
    if (mapped) return mapped;
    const alias = resolveDbId(table, value);
    return alias && idMaps[table]?.has(alias) ? alias : null;
  };

  async function ensureEntity(table: "shops" | "fish_types" | "staff" | "customers" | "beopari_suppliers", row: any, payload: any) {
    const demoId = String(row.id || "");
    if (idMaps[table].has(demoId)) return idMaps[table].get(demoId)!;
    const nameField = table === "staff" ? "full_name" : "name";
    const nm = key(row[nameField]);
    if (nm && liveByName[table].has(nm)) {
      const existing = liveByName[table].get(nm)!;
      idMaps[table].set(demoId, existing);
      return existing;
    }
    const alias = resolveDbId(table, demoId);
    if (alias && idMaps[table].has(alias)) { idMaps[table].set(demoId, alias); return alias; }
    try {
      const rec: any = await insertWithFallback(table, payload);
      const newId = String(rec.id);
      idMaps[table].set(demoId, newId);
      idMaps[table].set(newId, newId);
      if (nm) liveByName[table].set(nm, newId);
      bump(table);
      return newId;
    } catch (e: any) {
      errors.push(`${table} "${row[nameField] || demoId}": ${errMsg(e)}`);
      return null;
    }
  }

  const sigs: Record<string, Map<string, number>> = {
    purchases: new Map(), sales: new Map(), sale_items: new Map(), payments: new Map(),
    customer_dues: new Map(), expenses: new Map(), stock_movements: new Map(),
    malmunde_entries: new Map(), beopari_entries: new Map(),
  };
  const add = (table: string, parts: any[]) => {
    const k = parts.map((p) => String(p ?? "")).join("|");
    sigs[table].set(k, (sigs[table].get(k) || 0) + 1);
  };
  const dateOnly = (v: any) => String(v ?? "").slice(0, 10);
  for (const r of live.purchases) add("purchases", [r.shop_id, r.fish_type_id, dateOnly(r.purchase_date), n(r.qty_kg), n(r.price_per_kg)]);
  for (const r of live.sales) add("sales", [r.shop_id, r.customer_id || "", dateOnly(r.sale_date), n(r.total_amount)]);
  for (const r of live.sale_items) add("sale_items", [r.sale_id, r.fish_type_id, n(r.qty_kg), n(r.rate_per_kg)]);
  for (const r of live.payments) add("payments", [r.sale_id || "", r.customer_id || "", r.shop_id, dateOnly(r.payment_date), r.method, n(r.amount)]);
  for (const r of live.customer_dues) add("customer_dues", [r.customer_id, r.sale_id, n(r.original_due)]);
  for (const r of live.expenses) add("expenses", [r.shop_id, dateOnly(r.expense_date), r.category, n(r.amount)]);
  for (const r of live.stock_movements) add("stock_movements", [r.shop_id, r.fish_type_id, r.movement_type, dateOnly(r.movement_date), n(r.qty_kg), r.related_sale_id || ""]);
  for (const r of live.malmunde_entries) add("malmunde_entries", [r.shop_id, r.fish_type_id, dateOnly(r.entry_date), n(r.qty_kg), n(r.rate_per_kg)]);
  for (const r of live.beopari_entries) add("beopari_entries", [r.beopari_id, r.entry_type, dateOnly(r.date), n(r.amount), n(r.total_amount)]);

  async function importRow(table: string, row: any, sig: string, trackId?: string) {
    const remaining = sigs[table]?.get(sig) || 0;
    if (remaining > 0) { sigs[table].set(sig, remaining - 1); skipped++; return; }
    try {
      const rec: any = await insertWithFallback(table, row);
      if (trackId && rec?.id) idMaps[table].set(trackId, String(rec.id));
      bump(table);
    } catch (e: any) {
      errors.push(`${table}: ${errMsg(e)}`);
    }
  }

  for (const r of (demo.shops || []) as any[]) {
    await ensureEntity("shops", r, { name: String(r.name || "").trim(), shop_type: r.shop_type || "regular", address: r.address || null, status: r.status || "active" });
  }
  for (const r of (demo.fish_types || []) as any[]) {
    await ensureEntity("fish_types", r, { name: String(r.name || "").trim(), default_purchase_price: n(r.default_purchase_price), default_sell_price: n(r.default_sell_price), is_active: r.is_active !== false });
  }
  for (const r of (demo.staff || []) as any[]) {
    await ensureEntity("staff", r, { full_name: String(r.full_name || "").trim(), phone: r.phone || null, role_title: r.role_title || null, default_shop_id: mapRef("shops", r.default_shop_id), is_active: r.is_active !== false });
  }
  for (const r of (demo.customers || []) as any[]) {
    if (r.id === "c_walkin" || key(r.name) === "walk-in customer") continue;
    if (!String(r.name || "").trim()) continue;
    await ensureEntity("customers", r, { name: String(r.name).trim(), phone: r.phone || null, address: r.address || null, notes: r.notes || null, is_active: r.is_active !== false, is_archived: !!r.is_archived });
  }
  for (const r of (demo.beopari_suppliers || []) as any[]) {
    if (!String(r.name || "").trim()) continue;
    await ensureEntity("beopari_suppliers", r, { name: String(r.name).trim(), phone: r.phone || null, city: r.city || null, notes: r.notes || null, is_active: r.is_active !== false });
  }

  for (const r of (demo.purchases || []) as any[]) {
    const shop = mapRef("shops", r.shop_id), fish = mapRef("fish_types", r.fish_type_id);
    if (!shop || !fish) { skipped++; continue; }
    const row = { shop_id: shop, fish_type_id: fish, purchase_date: r.purchase_date, qty_kg: n(r.qty_kg), price_per_kg: n(r.price_per_kg), total_cost: n(r.total_cost), supplier_name: r.supplier_name || null, notes: r.notes || null };
    await importRow("purchases", row, [shop, fish, dateOnly(r.purchase_date), n(r.qty_kg), n(r.price_per_kg)].join("|"), String(r.id));
  }
  for (const r of (demo.sales || []) as any[]) {
    const shop = mapRef("shops", r.shop_id);
    if (!shop) { skipped++; continue; }
    const row = {
      shop_id: shop, customer_id: mapRef("customers", r.customer_id), staff_id: mapRef("staff", r.staff_id),
      sale_date: r.sale_date, subtotal: n(r.subtotal), base_amount: n(r.base_amount, n(r.subtotal)),
      arat_enabled: !!r.arat_enabled, arat_percent: n(r.arat_percent), arat_amount: n(r.arat_amount),
      discount: n(r.discount), total_amount: n(r.total_amount), amount_paid: n(r.amount_paid), amount_due: n(r.amount_due),
      payment_status: ["paid", "partial", "unpaid"].includes(r.payment_status) ? r.payment_status : (n(r.amount_due) <= 0.01 ? "paid" : (n(r.amount_paid) > 0 ? "partial" : "unpaid")),
      notes: r.notes || null,
    };
    await importRow("sales", row, [shop, row.customer_id || "", dateOnly(r.sale_date), n(r.total_amount)].join("|"), String(r.id));
  }
  for (const r of (demo.sale_items || []) as any[]) {
    const sale = mapRef("sales", r.sale_id), fish = mapRef("fish_types", r.fish_type_id);
    if (!sale || !fish) { skipped++; continue; }
    const row = { sale_id: sale, fish_type_id: fish, qty_kg: n(r.qty_kg), rate_per_kg: n(r.rate_per_kg), line_total: n(r.line_total), cost_per_kg_at_sale: n(r.cost_per_kg_at_sale), cost_total: n(r.cost_total), size_label: r.size_label || null };
    await importRow("sale_items", row, [sale, fish, n(r.qty_kg), n(r.rate_per_kg)].join("|"));
  }
  for (const r of (demo.payments || []) as any[]) {
    const shop = mapRef("shops", r.shop_id);
    if (!shop || !["cash", "jazzcash", "easypaisa", "bank_transfer", "udhar"].includes(r.method)) { skipped++; continue; }
    const row = { sale_id: mapRef("sales", r.sale_id), customer_id: mapRef("customers", r.customer_id), shop_id: shop, payment_date: r.payment_date, method: r.method, amount: n(r.amount), reference: r.reference || null, notes: r.notes || null };
    await importRow("payments", row, [row.sale_id || "", row.customer_id || "", shop, dateOnly(r.payment_date), r.method, n(r.amount)].join("|"));
  }
  for (const r of (demo.customer_dues || []) as any[]) {
    const cust = mapRef("customers", r.customer_id), sale = mapRef("sales", r.sale_id), shop = mapRef("shops", r.shop_id);
    if (!cust || !sale || !shop) { skipped++; continue; }
    const row = { customer_id: cust, sale_id: sale, shop_id: shop, original_due: n(r.original_due), amount_paid: n(r.amount_paid), balance_due: n(r.balance_due), status: r.status === "closed" ? "closed" : "open", opened_at: r.opened_at || new Date().toISOString(), closed_at: r.closed_at || null };
    await importRow("customer_dues", row, [cust, sale, n(r.original_due)].join("|"));
  }
  for (const r of (demo.expenses || []) as any[]) {
    const shop = mapRef("shops", r.shop_id);
    if (!shop) { skipped++; continue; }
    const row = { shop_id: shop, category: r.category, amount: n(r.amount), expense_date: r.expense_date, payment_method: r.payment_method || "cash", description: r.description || null };
    await importRow("expenses", row, [shop, dateOnly(r.expense_date), r.category, n(r.amount)].join("|"));
  }
  for (const r of (demo.stock_movements || []) as any[]) {
    const shop = mapRef("shops", r.shop_id), fish = mapRef("fish_types", r.fish_type_id);
    if (!shop || !fish) { skipped++; continue; }
    const row = { shop_id: shop, fish_type_id: fish, movement_type: r.movement_type, qty_kg: n(r.qty_kg), unit_cost: n(r.unit_cost), movement_date: r.movement_date, related_sale_id: mapRef("sales", r.related_sale_id), related_purchase_id: mapRef("purchases", r.related_purchase_id), transfer_ref: mapRef("stock_movements", r.transfer_ref), related_shop_id: mapRef("shops", r.related_shop_id), notes: r.notes || null };
    await importRow("stock_movements", row, [shop, fish, r.movement_type, dateOnly(r.movement_date), n(r.qty_kg), row.related_sale_id || ""].join("|"), String(r.id));
  }
  for (const r of (demo.malmunde_entries || []) as any[]) {
    const shop = mapRef("shops", r.shop_id), fish = mapRef("fish_types", r.fish_type_id);
    if (!shop || !fish) { skipped++; continue; }
    const row = { shop_id: shop, fish_type_id: fish, entry_date: r.entry_date, size_label: r.size_label || null, qty_kg: n(r.qty_kg), rate_per_kg: n(r.rate_per_kg), estimated_value: n(r.estimated_value), status: r.status || "on_hand", notes: r.notes || null };
    await importRow("malmunde_entries", row, [shop, fish, dateOnly(r.entry_date), n(r.qty_kg), n(r.rate_per_kg)].join("|"));
  }
  for (const r of (demo.beopari_entries || []) as any[]) {
    const beopari = mapRef("beopari_suppliers", r.beopari_id), shop = mapRef("shops", r.shop_id);
    if (!beopari || !shop) { skipped++; continue; }
    const row = { entry_type: r.entry_type, beopari_id: beopari, shop_id: shop, fish_type_id: mapRef("fish_types", r.fish_type_id), date: r.date, peti_count: n(r.peti_count), qty_kg: n(r.qty_kg), rate_per_kg: n(r.rate_per_kg), total_amount: n(r.total_amount), amount: n(r.amount), payment_method: r.payment_method || null, notes: r.notes || null };
    await importRow("beopari_entries", row, [beopari, r.entry_type, dateOnly(r.date), n(r.amount), n(r.total_amount)].join("|"));
  }
  return { created, skipped, errors };
}

export async function loadDb(): Promise<DemoDB> {
  if (getMode() === "demo") return loadDemo();
  return await fetchDb();
}

export function safeLocalLoad(): DemoDB {
  return loadDemo();
}
