"use client";
import { useEffect, useMemo, useState } from "react";
import { getMode, loadDb, insertSaleBundle, insertMalmunde, insertExpense, insertCustomer, recordUdharPayment, updateExpense, updateMalmunde, updateSale, updateSaleItem, updateStockMovement, reapplyUdharPayment, insertStockMovement, updateCustomerDue, recomputeDuesForCustomers, customerIdForSupabase, deleteRegisterEntry } from "@/lib/db";
import { saveDemo, uid, avgCostPerKg, customerBalance, dailyCashSummary, findCustomerByName, recomputeDuesDemo } from "@/lib/store";
import type { DemoDB } from "@/lib/store";
import { formatPKR, formatKG, todayISO } from "@/lib/format";
import { EXPENSE_CATEGORIES } from "@/lib/types";
import { Plus, Trash2, Save, RefreshCw, Pencil, X } from "lucide-react";
import CustomerSearch from "@/components/CustomerSearch";

type RowType = "sale" | "malmunde" | "expense" | "udhar_payment";
type SheetRow = {
  id: string;
  row_type: RowType;
  fish_type_id: string;
  size_label: string;
  qty_kg: string;
  rate_per_kg: string;
  apply_arat: boolean;
  arat_percent: number;
  payment_method: string; // for sale: cash/jazzcash/easypaisa/bank_transfer/udhar
  customer_id: string; // for sale udhar or udhar_payment
  new_customer_name: string; // quick add
  expense_category: string;
  description: string;
  amount_manual: string; // for expense / udhar payment
};

function newRow(defaultFish = "", defaultRate = ""): SheetRow {
  return {
    id: uid(), row_type: "sale", fish_type_id: defaultFish, size_label: "", qty_kg: "", rate_per_kg: defaultRate,
    apply_arat: true, arat_percent: 10, payment_method: "cash", customer_id: "c_walkin", new_customer_name: "",
    expense_category: "ice", description: "", amount_manual: "",
  };
}

function calcRow(row: SheetRow) {
  const kg = Number(row.qty_kg) || 0;
  const rate = Number(row.rate_per_kg) || 0;
  const base = kg * rate;
  const arat = row.apply_arat ? base * ((Number(row.arat_percent) || 0) / 100) : 0;
  const total = base + arat;
  return { kg, rate, base, arat, total };
}

export default function RegisterPage() {
  const [db, setDb] = useState<DemoDB | null>(null);
  const [date, setDate] = useState(todayISO());
  const [shopId, setShopId] = useState("");
  const [shopFilter, setShopFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState(todayISO());
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [entryMode, setEntryMode] = useState<"sheet" | "single">("sheet");
  const [actualCash, setActualCash] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const mode = getMode();

  type EditState = { kind:"Sale"|"Expense"|"Malmunde"|"Udhar Rcpt"; id:string } | null;
  const [edit, setEdit] = useState<EditState>(null);
  const [eDate, setEDate] = useState(""); const [eShop, setEShop] = useState(""); const [eFish, setEFish] = useState(""); const [eKg, setEKg] = useState(""); const [eRate, setERate] = useState(""); const [eAmount, setEAmount] = useState(""); const [eDesc, setEDesc] = useState(""); const [eCust, setECust] = useState(""); const [eMethod, setEMethod] = useState("cash"); const [eArat, setEArat] = useState(true); const [eAratPct, setEAratPct] = useState(10); const [eSize, setESize] = useState(""); const [eStatus, setEStatus] = useState("on_hand");


  // fast sheet
  const [rows, setRows] = useState<SheetRow[]>([]);

  // single entry (kept simple)
  const [sType, setSType] = useState<RowType>("sale");
  const [sFish, setSFish] = useState(""); const [sSize, setSSize] = useState(""); const [sKg, setSKg] = useState(""); const [sRate, setSRate] = useState("");
  const [sArat, setSArat] = useState(true); const [sAratPct, setSAratPct] = useState(10);
  const [sPay, setSPay] = useState("cash"); const [sCust, setSCust] = useState("c_walkin"); const [sNewCust, setSNewCust] = useState("");
  const [sCat, setSCat] = useState("ice"); const [sDesc, setSDesc] = useState(""); const [sAmt, setSAmt] = useState("");

  async function refresh(initial=false){ setLoading(true); try { const d = await loadDb(); setDb(d); if(initial){ const first = d.shops.find((s: any) => s.status === "active")?.id || ""; setShopId((prev)=>prev||first); setRows((prev)=> prev.length? prev : [newRow(d.fish_types[0]?.id || "", String(d.fish_types[0]?.default_sell_price ?? ""))]); } setErr(""); } catch(e:any){ setErr(e?.message||"Failed to load"); } finally { setLoading(false); } }
  useEffect(() => { refresh(true); }, []);
  function persist(next: DemoDB) { setDb({ ...next }); saveDemo(next); }

  const activeShops = useMemo(() => db?.shops.filter((s: any) => s.status === "active") || [], [db]);
  const fishTypes = useMemo(() => db?.fish_types.filter((f: any) => f.is_active) || [], [db]);

  function setRow(id: string, patch: Partial<SheetRow>) {
    setRows((prev) => prev.map((r) => {
      if (r.id !== id) return r;
      const next = { ...r, ...patch };
      if (patch.fish_type_id && db) {
        const ft = db.fish_types.find((f: any) => f.id === patch.fish_type_id);
        if (ft && !r.rate_per_kg) next.rate_per_kg = String(ft.default_sell_price || "");
      }
      // auto-fill amount for expense/udhar when manual empty
      return next;
    }));
  }
  function addRow() { setRows((prev) => [...prev, newRow(fishTypes[0]?.id || "", String(fishTypes[0]?.default_sell_price ?? ""))]); }
  function removeRow(id: string) { setRows((prev) => prev.length > 1 ? prev.filter((r) => r.id !== id) : prev); }

  function ensureCustomer(next: DemoDB, row: { customer_id: string; new_customer_name: string }) {
    if (row.new_customer_name.trim()) {
      const name = row.new_customer_name.trim();
      const existing = findCustomerByName(next, name);
      if (existing) throw new Error(existing.is_archived ? `This member already exists but is archived: "${existing.name}". Restore the customer from Customer Udhar instead of adding a duplicate.` : `This member is already added: "${existing.name}". Please select the existing customer instead of creating a duplicate.`);
      const id = uid();
      next.customers.push({ id, name, phone: null, address: null, notes: "Added from Register", is_active: true, is_archived: false } as any);
      return id;
    }
    return row.customer_id || "c_walkin";
  }

  function validateAndApplyRow(next: DemoDB, row: SheetRow, rowIndex: number, entryDate: string, entryShopId: string) {
    const label = `Row ${rowIndex + 1}`;
    const shop = next.shops.find((s: any) => s.id === entryShopId);
    if (!shop) throw new Error(`${label}: select a shop.`);
    if (shop.status !== "active") throw new Error(`${label}: shop is inactive.`);
    const t = row.row_type;

    if (t === "sale") {
      if (!row.fish_type_id) throw new Error(`${label}: select fish variety.`);
      const { kg, rate, base, arat, total } = calcRow(row);
      if (!(kg > 0)) throw new Error(`${label}: KG must be greater than 0.`);
      if (rate < 0) throw new Error(`${label}: rate cannot be negative.`);
      // Stock selling is unrestricted (no prior Stock-In required).
      const method = row.payment_method;
      const isUdhar = method === "udhar";
      const custId = isUdhar ? ensureCustomer(next, row) : (row.customer_id || "c_walkin");
      if (isUdhar && (!custId || custId === "c_walkin")) throw new Error(`${label}: select/enter a customer for Udhar sale.`);
      const amountPaid = isUdhar ? 0 : total;
      const due = isUdhar ? total : 0;
      const status = isUdhar ? "unpaid" : "paid";
      const saleId = uid();
      next.sales.push({ id: saleId, shop_id: entryShopId, customer_id: custId, staff_id: null, sale_date: entryDate, subtotal: base, base_amount: base, arat_enabled: row.apply_arat, arat_percent: row.apply_arat ? Number(row.arat_percent) || 0 : 0, arat_amount: arat, discount: 0, total_amount: total, amount_paid: amountPaid, amount_due: due, payment_status: status, notes: row.description || (row.size_label ? `Size: ${row.size_label}` : ""), created_at: new Date().toISOString() } as any);
      const costPerKg = avgCostPerKg(next, entryShopId, row.fish_type_id);
      next.sale_items.push({ id: uid(), sale_id: saleId, fish_type_id: row.fish_type_id, qty_kg: kg, rate_per_kg: rate, line_total: base, cost_per_kg_at_sale: costPerKg, cost_total: costPerKg * kg, created_at: new Date().toISOString(), size_label: row.size_label || null } as any);
      next.stock_movements.push({ id: uid(), shop_id: entryShopId, fish_type_id: row.fish_type_id, movement_type: "sale", qty_kg: kg, unit_cost: costPerKg, movement_date: entryDate, related_sale_id: saleId, related_purchase_id: null, transfer_ref: null, related_shop_id: null, notes: `Register sale${row.size_label ? ` (${row.size_label})` : ""}${row.apply_arat ? ` +${row.arat_percent}% arat` : ""}`, created_at: new Date().toISOString() } as any);
      if (!isUdhar) {
        next.payments.push({ id: uid(), sale_id: saleId, customer_id: custId, shop_id: entryShopId, payment_date: entryDate, method, amount: total, reference: null, notes: "Register sale", created_at: new Date().toISOString() } as any);
      } else {
        next.customer_dues.push({ id: uid(), customer_id: custId, sale_id: saleId, shop_id: entryShopId, original_due: total, amount_paid: 0, balance_due: total, status: "open", opened_at: new Date().toISOString(), closed_at: null, created_at: new Date().toISOString() } as any);
      }
      return;
    }

    if (t === "malmunde") {
      if (!row.fish_type_id) throw new Error(`${label}: select fish variety for Malmunde.`);
      const kg = Number(row.qty_kg) || 0;
      const rate = Number(row.rate_per_kg) || 0;
      if (!(kg > 0)) throw new Error(`${label}: Malmunde KG must be greater than 0.`);
      next.malmunde_entries.push({
        id: uid(), shop_id: entryShopId, fish_type_id: row.fish_type_id, entry_date: entryDate,
        size_label: row.size_label || null, qty_kg: kg, rate_per_kg: rate,
        estimated_value: kg * rate, status: "on_hand", notes: row.description || null, created_at: new Date().toISOString(),
      } as any);
      return;
    }

    if (t === "expense") {
      const amt = Number(row.amount_manual) || 0;
      if (!(amt > 0)) throw new Error(`${label}: expense amount must be greater than 0.`);
      const method = (row.payment_method === "udhar" ? "cash" : row.payment_method) || "cash";
      next.expenses.push({ id: uid(), shop_id: entryShopId, category: row.expense_category || "other", amount: amt, expense_date: entryDate, payment_method: method, description: row.description || row.expense_category, notes: row.description || "", created_at: new Date().toISOString() } as any);
      return;
    }

    if (t === "udhar_payment") {
      const amt = Number(row.amount_manual) || 0;
      if (!(amt > 0)) throw new Error(`${label}: received amount must be greater than 0.`);
      const custId = ensureCustomer(next, row);
      if (!custId || custId === "c_walkin") throw new Error(`${label}: select/enter a customer for udhar payment.`);
      const balance = customerBalance(next, custId);
      if (amt > balance + 0.01) throw new Error(`${label}: amount exceeds outstanding (${formatPKR(balance)}).`);
      next.payments.push({ id: uid(), sale_id: null, customer_id: custId, shop_id: entryShopId, payment_date: entryDate, method: (row.payment_method === "udhar" ? "cash" : row.payment_method) as any, amount: amt, reference: null, notes: row.description || "Udhar payment received (Register)", created_at: new Date().toISOString() } as any);
      let remaining = amt;
      const dues = next.customer_dues.filter((d: any) => d.customer_id === custId && Number(d.balance_due) > 0).sort((a: any, b: any) => (a.opened_at || a.created_at || '').localeCompare(b.opened_at || b.created_at || ''));
      for (const d of dues as any[]) {
        if (remaining <= 0.001) break;
        const pay = Math.min(remaining, Number(d.balance_due));
        d.amount_paid = Number(d.amount_paid) + pay; d.balance_due = Number(d.balance_due) - pay;
        if (d.balance_due <= 0.01) { d.balance_due = 0; d.status = 'closed'; d.closed_at = new Date().toISOString(); }
        remaining -= pay;
      }
      return;
    }
  }


  async function saveAllRows() {
    if (!db) return;
    setErr(""); setOk("");
    if (!shopId) return setErr("Select a shop at the top.");
    setBusy(true);
    try {
      const next: DemoDB = JSON.parse(JSON.stringify(db));
      // resolve new customers first (supabase creates real ids; demo uses local)
      const resolved: { row: SheetRow; customer_id: string }[] = [];
      for (const row of rows) {
        let custId = row.customer_id || "c_walkin";
        if ((row.row_type === "sale" && row.payment_method === "udhar") || row.row_type === "udhar_payment") {
          if (row.new_customer_name.trim()) {
            const name = row.new_customer_name.trim();
            const existing = findCustomerByName(db, name);
            if (existing) throw new Error(existing.is_archived ? `This member already exists but is archived: "${existing.name}". Restore the customer from Customer Udhar instead of adding a duplicate.` : `This member is already added: "${existing.name}". Please select the existing customer instead of creating a duplicate.`);
            if (mode === "supabase") {
              const created:any = await insertCustomer({ name, phone: null, address: null, notes: "Added from Register", is_active: true, is_archived: false });
              custId = created.id;
            } else {
              const id = uid(); next.customers.push({ id, name, phone: null, address: null, notes: "Added from Register", is_active: true, is_archived: false } as any); custId = id;
            }
          } else {
            custId = row.customer_id || "c_walkin";
          }
        }
        resolved.push({ row, customer_id: custId });
      }

      if (mode === "supabase") {
        for (let i=0;i<resolved.length;i++) {
          const { row, customer_id: custId } = resolved[i];
          const label = `Row ${i+1}`;
          const shop = db.shops.find((s:any)=>s.id===shopId);
          if (!shop) throw new Error(`${label}: select a shop.`);
          if (shop.status !== "active") throw new Error(`${label}: shop is inactive.`);
          if (row.row_type === "sale") {
            if (!row.fish_type_id) throw new Error(`${label}: select fish variety.`);
            const { kg, rate, base, arat, total } = calcRow(row);
            if (!(kg>0)) throw new Error(`${label}: KG must be greater than 0.`);
            if (rate < 0) throw new Error(`${label}: rate cannot be negative.`);
            const isUdhar = row.payment_method === "udhar";
            if (isUdhar && (!custId || custId === "c_walkin")) throw new Error(`${label}: select/enter a customer for Udhar sale.`);
            const supaCust = customerIdForSupabase(custId);
            if (isUdhar && !supaCust) throw new Error(`${label}: select/enter a valid customer for Udhar sale.`);
            const amountPaid = isUdhar ? 0 : total;
            const due = isUdhar ? total : 0;
            const status = due <= 0.01 ? "paid" : (amountPaid>0?"partial":"unpaid");
            const saleId = uid();
            const costPerKg = avgCostPerKg(db, shopId, row.fish_type_id);
            await insertSaleBundle({
              sale: { id: saleId, shop_id: shopId, customer_id: supaCust, staff_id: null, sale_date: date, subtotal: base, base_amount: base, arat_enabled: row.apply_arat, arat_percent: row.apply_arat ? (Number(row.arat_percent)||0) : 0, arat_amount: arat, discount: 0, total_amount: total, amount_paid: amountPaid, amount_due: due, payment_status: status, notes: row.description || (row.size_label ? `Size: ${row.size_label}` : null) },
              items: [{ id: uid(), sale_id: saleId, fish_type_id: row.fish_type_id, qty_kg: kg, rate_per_kg: rate, line_total: base, cost_per_kg_at_sale: costPerKg, cost_total: costPerKg*kg, size_label: row.size_label || null }],
              stockMovements: [{ id: uid(), shop_id: shopId, fish_type_id: row.fish_type_id, movement_type: "sale", qty_kg: kg, unit_cost: costPerKg, movement_date: date, related_sale_id: saleId, related_purchase_id: null, transfer_ref: null, related_shop_id: null, notes: `Register sale${row.size_label ? ` (${row.size_label})` : ""}${row.apply_arat ? ` +${row.arat_percent}% arat` : ""}` }],
              payments: (!isUdhar ? [{ id: uid(), sale_id: saleId, customer_id: supaCust, shop_id: shopId, payment_date: date, method: row.payment_method, amount: total, reference: null, notes: "Register sale" }] : []),
              due: (isUdhar ? { id: uid(), customer_id: supaCust, sale_id: saleId, shop_id: shopId, original_due: total, amount_paid: 0, balance_due: total, status: "open", opened_at: new Date().toISOString(), closed_at: null } : null),
            });
          } else if (row.row_type === "malmunde") {
            if (!row.fish_type_id) throw new Error(`${label}: select fish variety for Malmunde.`);
            const kg = Number(row.qty_kg)||0; const rate = Number(row.rate_per_kg)||0;
            if (!(kg>0)) throw new Error(`${label}: Malmunde KG must be greater than 0.`);
            await insertMalmunde({ shop_id: shopId, fish_type_id: row.fish_type_id, entry_date: date, size_label: row.size_label || null, qty_kg: kg, rate_per_kg: rate, estimated_value: kg*rate, status: "on_hand", notes: row.description || null });
          } else if (row.row_type === "expense") {
            const amt = Number(row.amount_manual)||0;
            if (!(amt>0)) throw new Error(`${label}: expense amount must be greater than 0.`);
            const method = (row.payment_method === "udhar" ? "cash" : row.payment_method) || "cash";
            await insertExpense({ shop_id: shopId, category: row.expense_category || "other", amount: amt, expense_date: date, payment_method: method, description: row.description || row.expense_category, notes: row.description || "" });
          } else if (row.row_type === "udhar_payment") {
            const amt = Number(row.amount_manual)||0;
            if (!(amt>0)) throw new Error(`${label}: received amount must be greater than 0.`);
            if (!custId || custId === "c_walkin") throw new Error(`${label}: select/enter a customer for udhar payment.`);
            await recordUdharPayment({ customer_id: custId, shop_id: shopId, payment_date: date, method: (row.payment_method === "udhar" ? "cash" : row.payment_method), amount: amt, notes: row.description || "Udhar payment received (Register)" });
          }
        }
        await refresh();
      } else {
        rows.forEach((row, i) => {
          // for demo, reuse old logic by mutating next
          // but ensure new customer added into next already
          const r2 = { ...row };
          // if new customer was pre-created in next, point to it
          if (r2.new_customer_name.trim()) {
            const name = r2.new_customer_name.trim();
            const existing = findCustomerByName(next, name);
            if (existing) r2.customer_id = existing.id;
          }
          validateAndApplyRow(next, r2, i, date, shopId);
        });
        persist(next);
      }
      setRows([newRow(fishTypes[0]?.id || "", String(fishTypes[0]?.default_sell_price ?? ""))]);
      setOk(`Saved ${rows.length} register row(s) for ${date}. Stock, Malmunde, Udhar, expenses and reports updated.`);
    } catch (e: any) {
      setErr(e.message || "Could not save rows.");
    } finally {
      setBusy(false);
    }
  }

  async function saveSingle(e: React.FormEvent) {
    e.preventDefault();
    if (!db) return;
    setErr(""); setOk("");
    const row: SheetRow = { ...newRow(sFish, sRate), row_type: sType, fish_type_id: sFish, size_label: sSize, qty_kg: sKg, rate_per_kg: sRate, apply_arat: sArat, arat_percent: sAratPct, payment_method: sPay, customer_id: sCust, new_customer_name: sNewCust, expense_category: sCat, description: sDesc, amount_manual: sAmt };
    setBusy(true);
    try {
      let custId = row.customer_id || "c_walkin";
      if (((row.row_type === "sale" && row.payment_method === "udhar") || row.row_type === "udhar_payment") && row.new_customer_name.trim()) {
        const name = row.new_customer_name.trim();
        const existing = findCustomerByName(db, name);
        if (existing) throw new Error(existing.is_archived ? `This member already exists but is archived: "${existing.name}". Restore the customer from Customer Udhar instead of adding a duplicate.` : `This member is already added: "${existing.name}". Please select the existing customer instead of creating a duplicate.`);
        if (mode === "supabase") { const created:any = await insertCustomer({ name, phone: null, address: null, notes: "Added from Register", is_active: true, is_archived: false }); custId = created.id; }
        else { custId = "__new__"; }
      }
      if (mode === "supabase") {
        const shop = db.shops.find((s:any)=>s.id===shopId);
        if (!shop) throw new Error("Select a shop at the top.");
        if (shop.status !== "active") throw new Error("Shop is inactive.");
        if (row.row_type === "sale") {
          if (!row.fish_type_id) throw new Error("Select fish variety.");
          const { kg, rate, base, arat, total } = calcRow(row);
          if (!(kg>0)) throw new Error("KG must be greater than 0.");
          const isUdhar = row.payment_method === "udhar";
          if (isUdhar && (!custId || custId === "c_walkin")) throw new Error("Select/enter a customer for Udhar sale.");
          const supaCust = customerIdForSupabase(custId);
          if (isUdhar && !supaCust) throw new Error("Select/enter a valid customer for Udhar sale.");
          const amountPaid = isUdhar ? 0 : total; const due = isUdhar ? total : 0;
          const status = due <= 0.01 ? "paid" : "unpaid";
          const saleId = uid(); const costPerKg = avgCostPerKg(db, shopId, row.fish_type_id);
          await insertSaleBundle({
            sale: { id: saleId, shop_id: shopId, customer_id: supaCust, staff_id: null, sale_date: date, subtotal: base, base_amount: base, arat_enabled: row.apply_arat, arat_percent: row.apply_arat ? (Number(row.arat_percent)||0):0, arat_amount: arat, discount: 0, total_amount: total, amount_paid: amountPaid, amount_due: due, payment_status: status, notes: row.description || (row.size_label ? `Size: ${row.size_label}` : null) },
            items: [{ id: uid(), sale_id: saleId, fish_type_id: row.fish_type_id, qty_kg: kg, rate_per_kg: rate, line_total: base, cost_per_kg_at_sale: costPerKg, cost_total: costPerKg*kg, size_label: row.size_label || null }],
            stockMovements: [{ id: uid(), shop_id: shopId, fish_type_id: row.fish_type_id, movement_type: "sale", qty_kg: kg, unit_cost: costPerKg, movement_date: date, related_sale_id: saleId, related_purchase_id: null, transfer_ref: null, related_shop_id: null, notes: `Register sale${row.apply_arat ? ` +${row.arat_percent}% arat` : ""}` }],
            payments: (!isUdhar ? [{ id: uid(), sale_id: saleId, customer_id: supaCust, shop_id: shopId, payment_date: date, method: row.payment_method, amount: total, reference: null, notes: "Register sale" }] : []),
            due: (isUdhar ? { id: uid(), customer_id: supaCust, sale_id: saleId, shop_id: shopId, original_due: total, amount_paid: 0, balance_due: total, status: "open", opened_at: new Date().toISOString(), closed_at: null } : null),
          });
        } else if (row.row_type === "malmunde") {
          const kg = Number(row.qty_kg)||0; const rate = Number(row.rate_per_kg)||0; if(!(kg>0)) throw new Error("Malmunde KG must be greater than 0.");
          await insertMalmunde({ shop_id: shopId, fish_type_id: row.fish_type_id, entry_date: date, size_label: row.size_label || null, qty_kg: kg, rate_per_kg: rate, estimated_value: kg*rate, status: "on_hand", notes: row.description || null });
        } else if (row.row_type === "expense") {
          const amt = Number(row.amount_manual)||0; if(!(amt>0)) throw new Error("Expense amount must be greater than 0.");
          await insertExpense({ shop_id: shopId, category: row.expense_category || "other", amount: amt, expense_date: date, payment_method: (row.payment_method==="udhar"?"cash":row.payment_method)||"cash", description: row.description || row.expense_category, notes: row.description || "" });
        } else if (row.row_type === "udhar_payment") {
          const amt = Number(row.amount_manual)||0; if(!(amt>0)) throw new Error("Amount must be greater than 0.");
          if (!custId || custId === "c_walkin") throw new Error("Select/enter a customer for udhar payment.");
          await recordUdharPayment({ customer_id: custId, shop_id: shopId, payment_date: date, method: (row.payment_method==="udhar"?"cash":row.payment_method), amount: amt, notes: row.description || "Udhar payment received (Register)" });
        }
        await refresh();
      } else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        const r2 = { ...row };
        if (r2.new_customer_name.trim()) { const name=r2.new_customer_name.trim(); const ex=findCustomerByName(next,name); if(ex) r2.customer_id=ex.id; }
        validateAndApplyRow(next, r2, 0, date, shopId);
        persist(next);
      }
      setSKg(""); setSRate(""); setSDesc(""); setSAmt(""); setSNewCust(""); setSSize("");
      setOk("Entry saved.");
    } catch (e: any) { setErr(e.message || "Could not save."); }
    finally { setBusy(false); }
  }

  if (!db) return <div>Loading...</div>;

  // ----- past register entries (view) -----
  const viewDate = dateFilter;
  const sales = db.sales.filter((s: any) => s.sale_date === viewDate && (shopFilter === "all" || s.shop_id === shopFilter));
  const expenses = db.expenses.filter((x: any) => x.expense_date === viewDate && (shopFilter === "all" || x.shop_id === shopFilter));
  const udharPayments = db.payments.filter((p: any) => p.payment_date === viewDate && !p.sale_id && (shopFilter === "all" || p.shop_id === shopFilter));
  const malmundes = (db.malmunde_entries || []).filter((m: any) => m.entry_date === viewDate && (shopFilter === "all" || m.shop_id === shopFilter));

  type RegRow = { key: string; date: string; shop: string; fish: string; desc: string; kg: number; rate: number; arat: number; total: number; status: string; kind: string };
  const regRows: RegRow[] = [];
  for (const s of sales as any[]) {
    const shop = db.shops.find((x: any) => x.id === s.shop_id)?.name || "-";
    const items = db.sale_items.filter((i: any) => i.sale_id === s.id);
    const fish = items.map((i: any) => { const f = db.fish_types.find((ft: any) => ft.id === i.fish_type_id); const size = (i as any).size_label ? ` (${(i as any).size_label})` : ""; return `${f?.name || "Fish"}${size} ${Number(i.qty_kg)}kg @${Number(i.rate_per_kg)}`; }).join(", ");
    const kg = items.reduce((a: number, i: any) => a + Number(i.qty_kg), 0);
    const rate = kg > 0 ? items.reduce((a: number, i: any) => a + Number(i.qty_kg) * Number(i.rate_per_kg), 0) / kg : 0;
    const pays = db.payments.filter((p: any) => p.sale_id === s.id).map((p: any) => `${String(p.method).replace("_", " ")}`).join("+") || (Number(s.amount_due) > 0 ? "Udhar" : "Cash");
    const cust = db.customers.find((c: any) => c.id === s.customer_id)?.name;
    const desc = `${pays}${cust && cust !== "Walk-in Customer" ? ` • ${cust}` : ""}${s.notes ? ` • ${s.notes}` : ""}`;
    regRows.push({ key: s.id, date: s.sale_date, shop, fish: fish || "-", desc, kg, rate, arat: Number(s.arat_amount || 0), total: Number(s.total_amount || 0), status: s.payment_status || "", kind: "Sale" });
  }
  for (const m of malmundes as any[]) {
    const shop = db.shops.find((x: any) => x.id === m.shop_id)?.name || "-";
    const fishName = db.fish_types.find((f: any) => f.id === m.fish_type_id)?.name || "Fish";
    regRows.push({ key: m.id, date: m.entry_date, shop, fish: `${fishName}${m.size_label ? ` (${m.size_label})` : ""}`, desc: `Malmunde / Leftover${m.notes ? ` • ${m.notes}` : ""}`, kg: Number(m.qty_kg || 0), rate: Number(m.rate_per_kg || 0), arat: 0, total: Number(m.estimated_value || (Number(m.qty_kg||0)*Number(m.rate_per_kg||0)) || 0), status: m.status || "on_hand", kind: "Malmunde" });
  }
  for (const e of expenses as any[]) {
    const shop = db.shops.find((x: any) => x.id === e.shop_id)?.name || "-";
    regRows.push({ key: e.id, date: e.expense_date, shop, fish: "-", desc: `Expense: ${e.category}${e.description ? ` - ${e.description}` : ""}`, kg: 0, rate: 0, arat: 0, total: Number(e.amount || 0), status: String(e.payment_method || '').replace('_', ' '), kind: "Expense" });
  }
  for (const p of udharPayments as any[]) {
    const shop = db.shops.find((x: any) => x.id === p.shop_id)?.name || "-";
    const cust = db.customers.find((c: any) => c.id === p.customer_id)?.name || "Customer";
    regRows.push({ key: p.id, date: p.payment_date, shop, fish: "-", desc: `Udhar payment received - ${cust} (${String(p.method).replace("_", " ")})${p.notes ? ` • ${p.notes}` : ""}`, kg: 0, rate: 0, arat: 0, total: Number(p.amount || 0), status: "received", kind: "Udhar Rcpt" });
  }


  async function removeRegRow(row: RegRow) {
    if (!db) return;
    if (!confirm(`DELETE this ${row.kind} entry?\n\n${row.date} • ${row.shop} • ${formatPKR(row.total)}\n\nThe entry will be permanently removed${mode === 'supabase' ? ' from Supabase' : ' from local demo data'}. Linked sale stock, cash totals and customer udhar balances will be reversed/recalculated. This cannot be undone.`)) return;
    setBusy(true); setErr(""); setOk("");
    try {
      if (mode === "supabase") {
        await deleteRegisterEntry(row.kind as "Sale" | "Expense" | "Malmunde" | "Udhar Rcpt", row.key);
        await refresh();
      } else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        const id = row.key;
        if (row.kind === "Sale") {
          const s: any = next.sales.find((x: any) => x.id === id);
          const custId = s?.customer_id || "c_walkin";
          next.sales = next.sales.filter((x: any) => x.id !== id) as any;
          next.sale_items = next.sale_items.filter((x: any) => x.sale_id !== id) as any;
          next.payments = next.payments.filter((x: any) => x.sale_id !== id) as any;
          next.customer_dues = next.customer_dues.filter((x: any) => x.sale_id !== id) as any;
          next.stock_movements = next.stock_movements.filter((x: any) => x.related_sale_id !== id) as any;
          recomputeDuesDemo(next, [custId]);
        } else if (row.kind === "Expense") {
          next.expenses = next.expenses.filter((x: any) => x.id !== id) as any;
        } else if (row.kind === "Malmunde") {
          next.malmunde_entries = (next.malmunde_entries || []).filter((x: any) => x.id !== id) as any;
        } else if (row.kind === "Udhar Rcpt") {
          const p: any = next.payments.find((x: any) => x.id === id);
          const custId = p?.customer_id || "c_walkin";
          next.payments = next.payments.filter((x: any) => x.id !== id) as any;
          recomputeDuesDemo(next, [custId]);
        }
        persist(next);
      }
      setOk(`${row.kind} deleted. Stock, totals and customer balances refreshed.`);
    } catch (e: any) { setErr(e?.message || "Could not delete register entry."); }
    finally { setBusy(false); }
  }

  function openEdit(row: RegRow) {
    if (!db) return;
    if (row.kind === "Expense") {
      const e:any = db.expenses.find((x:any)=>x.id===row.key); if(!e) return;
      setEdit({kind:"Expense", id:e.id}); setEDate(e.expense_date); setEShop(e.shop_id); setEAmount(String(e.amount)); setEMethod(e.payment_method||"cash"); setEDesc(e.description||e.notes||""); setECust(""); setEFish(""); setEKg(""); setERate(""); setESize(""); setEStatus("");
    } else if (row.kind === "Malmunde") {
      const m:any = (db.malmunde_entries||[]).find((x:any)=>x.id===row.key); if(!m) return;
      setEdit({kind:"Malmunde", id:m.id}); setEDate(m.entry_date); setEShop(m.shop_id); setEFish(m.fish_type_id); setEKg(String(m.qty_kg||"")); setERate(String(m.rate_per_kg||"")); setEDesc(m.notes||""); setESize(m.size_label||""); setEStatus(m.status||"on_hand");
    } else if (row.kind === "Udhar Rcpt") {
      const p:any = db.payments.find((x:any)=>x.id===row.key); if(!p) return;
      setEdit({kind:"Udhar Rcpt", id:p.id}); setEDate(p.payment_date); setEShop(p.shop_id); setEAmount(String(p.amount||"")); setEMethod(p.method||"cash"); setEDesc(p.notes||""); setECust(p.customer_id||"");
    } else if (row.kind === "Sale") {
      const srow:any = db.sales.find((x:any)=>x.id===row.key); if(!srow) return;
      const it:any = db.sale_items.find((x:any)=>x.sale_id===srow.id);
      setEdit({kind:"Sale", id:srow.id}); setEDate(srow.sale_date); setEShop(srow.shop_id); setEFish(it?.fish_type_id||""); setEKg(String(it?.qty_kg||"")); setERate(String(it?.rate_per_kg||"")); setEDesc(srow.notes||""); setECust(srow.customer_id||"c_walkin"); setEArat(!!srow.arat_enabled); setEAratPct(Number(srow.arat_percent||10)); setESize(it?.size_label||"");
    }
  }

  async function saveEdit() {
    if (!db || !edit) return;
    setBusy(true); setErr(""); setOk("");
    try {
      if (edit.kind === "Expense") {
        const amt = Number(eAmount)||0; if(!(amt>0)) throw new Error("Amount must be greater than 0.");
        if (mode === "supabase") await updateExpense(edit.id, { expense_date:eDate, shop_id:eShop, amount:amt, payment_method:eMethod, description:eDesc||null, notes:eDesc||null });
        else { const next: DemoDB = JSON.parse(JSON.stringify(db)); const row:any=next.expenses.find((x:any)=>x.id===edit.id); if(row){ Object.assign(row,{expense_date:eDate,shop_id:eShop,amount:amt,payment_method:eMethod,description:eDesc||null,notes:eDesc||null}); } persist(next); }
      } else if (edit.kind === "Malmunde") {
        const kg=Number(eKg)||0, rate=Number(eRate)||0; if(!(kg>0)) throw new Error("KG must be greater than 0.");
        const patch:any={ entry_date:eDate, shop_id:eShop, fish_type_id:eFish, qty_kg:kg, rate_per_kg:rate, estimated_value:kg*rate, notes:eDesc||null, size_label:eSize||null, status:eStatus||"on_hand" };
        if (mode === "supabase") await updateMalmunde(edit.id, patch);
        else { const next: DemoDB = JSON.parse(JSON.stringify(db)); const row:any=(next.malmunde_entries||[]).find((x:any)=>x.id===edit.id); if(row) Object.assign(row,patch); persist(next); }
      } else if (edit.kind === "Udhar Rcpt") {
        const amt=Number(eAmount)||0; if(!(amt>0)) throw new Error("Amount must be greater than 0.");
        if (!eCust || eCust === "c_walkin") throw new Error("Select a customer for this udhar payment.");
        const origPmt:any = db.payments.find((x:any)=>x.id===edit.id); if(!origPmt) throw new Error("Payment not found.");
        const prevCust = origPmt.customer_id || "";
        const bal = customerBalance(db, eCust);
        const maxAllowed = bal + (prevCust === eCust ? Number(origPmt.amount || 0) : 0);
        if (amt > maxAllowed + 0.01) throw new Error(`Amount is more than outstanding balance (Rs. ${bal.toLocaleString("en-PK")}).`);
        if (mode === "supabase") await reapplyUdharPayment(edit.id, { customer_id:eCust, shop_id:eShop, payment_date:eDate, method:eMethod, amount:amt, notes:eDesc||"Udhar payment received (edited)", previous_customer_id:prevCust });
        else {
          const next:DemoDB = JSON.parse(JSON.stringify(db));
          const row:any = next.payments.find((x:any)=>x.id===edit.id); if(!row) throw new Error("Payment not found");
          row.payment_date=eDate; row.shop_id=eShop; row.amount=amt; row.method=eMethod as any; row.notes=eDesc||row.notes; row.customer_id=eCust;
          recomputeDuesDemo(next, [prevCust, eCust]);
          persist(next);
        }
      } else if (edit.kind === "Sale") {
        const kg=Number(eKg)||0, rate=Number(eRate)||0; if(!(kg>0)) throw new Error("KG must be greater than 0.");
        if(!eFish) throw new Error("Select fish.");
        const sRow:any = db.sales.find((x:any)=>x.id===edit.id); if(!sRow) throw new Error("Sale not found");
        const allItems:any[] = db.sale_items.filter((x:any)=>x.sale_id===edit.id);
        const it:any = allItems[0];
        const otherBase = allItems.slice(1).reduce((a: number, i: any) => a + Number(i.qty_kg||0) * Number(i.rate_per_kg||0), 0);
        const base = otherBase + kg*rate;
        const arat = eArat ? base*((Number(eAratPct)||0)/100) : 0;
        const total = base+arat;
        const dueRow:any = db.customer_dues.find((d:any)=>d.sale_id===edit.id);
        const oldCust = sRow.customer_id || dueRow?.customer_id || "";
        const recordedSalePays = db.payments.filter((p:any)=>p.sale_id===edit.id).reduce((a:number,p:any)=>a+Number(p.amount||0),0);
        if (recordedSalePays > total + 0.01) throw new Error(`Recorded sale payments (${formatPKR(recordedSalePays)}) exceed the new total (${formatPKR(total)}). Increase the total so no payment history needs deleting.`);
        const newOriginalDue = Math.max(0, total - recordedSalePays);
        const dueApplied = dueRow ? Number(dueRow.amount_paid||0) : 0;
        const newDue = Math.max(0, newOriginalDue - dueApplied);
        const newInitialPaid = Math.max(0, total - newDue);
        const newStatus = newDue <= 0.01 ? "paid" : (newInitialPaid>0?"partial":"unpaid");
        const costPerKg = Number(it?.cost_per_kg_at_sale || 0);
        if (dueRow && eCust && eCust !== oldCust) {
          const newC = db.customers.find((c:any)=>c.id===eCust);
          if (!newC || newC.is_active === false || newC.is_archived) throw new Error("Selected customer is not active.");
        }
        const salePatch:any = { sale_date:eDate, shop_id:eShop, customer_id:eCust||null, subtotal:base, base_amount:base, arat_enabled:eArat, arat_percent:eArat?Number(eAratPct||0):0, arat_amount:arat, total_amount:total, amount_paid:newInitialPaid, amount_due:newDue, payment_status:newStatus, notes:eDesc||null };
        if (mode === "supabase") {
          const supaCust = customerIdForSupabase(eCust);
          await updateSale(edit.id, { ...salePatch, customer_id: supaCust });
          if (it) await updateSaleItem(it.id, { fish_type_id:eFish, qty_kg:kg, rate_per_kg:rate, line_total:kg*rate, cost_total:costPerKg*kg, size_label:eSize||null });
          const moves:any[] = db.stock_movements.filter((x:any)=>x.related_sale_id===edit.id);
          if (moves.length) {
            for (let i=0;i<moves.length;i++) await updateStockMovement(moves[i].id, { shop_id:eShop, movement_date:eDate, qty_kg: i===0 ? kg : Number(moves[i].qty_kg||0), fish_type_id: i===0 ? eFish : moves[i].fish_type_id, notes:`Sale (edited)${eArat ? ` +${eAratPct}% arat` : ""}` });
          } else await insertStockMovement({ id: uid(), shop_id:eShop, fish_type_id:eFish, movement_type:"sale", qty_kg:kg, unit_cost:costPerKg, movement_date:eDate, related_sale_id:edit.id, related_purchase_id:null, transfer_ref:null, related_shop_id:null, notes:"Sale (edited)" });
          if (dueRow) {
            await updateCustomerDue(dueRow.id, { original_due: newOriginalDue, shop_id:eShop, customer_id: supaCust || dueRow.customer_id });
            await recomputeDuesForCustomers([oldCust, eCust]);
          }
        } else {
          const next:DemoDB = JSON.parse(JSON.stringify(db));
          const s2:any = next.sales.find((x:any)=>x.id===edit.id);
          const it2:any = next.sale_items.find((x:any)=>x.sale_id===edit.id);
          const mv2:any = next.stock_movements.find((x:any)=>x.related_sale_id===edit.id);
          Object.assign(s2, salePatch);
          if(it2) Object.assign(it2,{ fish_type_id:eFish, qty_kg:kg, rate_per_kg:rate, line_total:kg*rate, cost_total:Number(it2.cost_per_kg_at_sale||0)*kg, size_label:eSize||null });
          if(mv2) Object.assign(mv2,{ shop_id:eShop, fish_type_id:eFish, qty_kg:kg, movement_date:eDate, notes:"Sale (edited)" });
          const d2:any = next.customer_dues.find((d:any)=>d.sale_id===edit.id);
          if (d2) { d2.original_due = newOriginalDue; d2.shop_id = eShop; d2.customer_id = (eCust && eCust !== "c_walkin") ? eCust : d2.customer_id; }
          recomputeDuesDemo(next, [oldCust, eCust]);
          persist(next);
        }
      }
      setEdit(null);
      if (mode === "supabase") await refresh();
      setOk("Entry updated. Totals, stock and balances refreshed.");
    } catch(e:any) { setErr(e?.message||"Could not update entry."); }
    finally { setBusy(false); }
  }
  const totals = {
    kg: regRows.filter(r=>r.kind==="Sale" || r.kind==="Malmunde").reduce((a, r) => a + r.kg, 0),
    sales: regRows.filter(r=>r.kind==="Sale").reduce((a, r) => a + r.total, 0),
    malmunde: regRows.filter(r=>r.kind==="Malmunde").reduce((a, r) => a + r.total, 0),
    expenses: regRows.filter(r=>r.kind==="Expense").reduce((a, r) => a + r.total, 0),
    received: regRows.filter(r=>r.kind==="Udhar Rcpt").reduce((a, r) => a + r.total, 0),
  };

  const galla = dailyCashSummary(db, viewDate, shopFilter === "all" ? undefined : shopFilter);

  const inputCls = "w-full border border-slate-300 rounded px-2 py-1.5 text-sm bg-white";
  const labelCls = "block text-[11px] text-slate-500 mb-1";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Register / Roznamcha</h1>
        <p className="text-sm text-slate-500">Fast daily paper-register entry. Select date & shop once, add multiple rows, then save all. {mode==='supabase'?<span className="text-emerald-700">Synced via Supabase.</span>:<span className="text-amber-700">Demo/local mode.</span>}</p>
      </div>

      {/* top controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <label className={labelCls}>Date (for entry)</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full sm:w-auto border border-slate-300 rounded-lg px-3 py-2 text-sm" />
        </div>
        <div className="min-w-0">
          <label className={labelCls}>Shop (for entry)</label>
          <select value={shopId} onChange={e => setShopId(e.target.value)} className="w-full sm:w-auto border border-slate-300 rounded-lg px-3 py-2 text-sm sm:min-w-[180px]">
            <option value="">Select shop</option>
            {activeShops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2 sm:ml-auto items-center">
          <button onClick={() => refresh()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm border border-slate-300 hover:bg-slate-50"><RefreshCw size={15} className={loading?'animate-spin':''}/>Refresh</button>
          <button onClick={() => setEntryMode("sheet")} className={`px-3 py-2 rounded-lg text-sm font-medium border ${entryMode==='sheet'?'bg-teal-700 text-white border-teal-700':'border-slate-300 hover:bg-slate-50'}`}>Fast Sheet Entry</button>
          <button onClick={() => setEntryMode("single")} className={`px-3 py-2 rounded-lg text-sm font-medium border ${entryMode==='single'?'bg-teal-700 text-white border-teal-700':'border-slate-300 hover:bg-slate-50'}`}>Single Entry</button>
        </div>
      </div>

      {err && <div className="text-sm text-red-700 bg-red-50 border border-red-100 rounded p-2.5">{err}</div>}
      {ok && <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded p-2.5">{ok}</div>}

      {entryMode === "sheet" && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-800">Fast Register Sheet (multi-row)</h2>
              <p className="text-xs text-slate-500">Type rows like your paper register. Use Tab to move. Choose row type per line. Arat auto-calculates for sales.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={addRow} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50"><Plus size={16}/>Add Row</button>
              <button onClick={saveAllRows} disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-medium disabled:opacity-60"><Save size={16}/>{busy?"Saving...":"Save All Register Entries"}</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[1280px]">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="text-left px-2.5 py-2.5">#</th>
                  <th className="text-left px-2.5 py-2.5">Row Type</th>
                  <th className="text-left px-2.5 py-2.5">Fish / Category</th>
                  <th className="text-left px-2.5 py-2.5">Size / Desc</th>
                  <th className="text-right px-2.5 py-2.5">KG</th>
                  <th className="text-right px-2.5 py-2.5">1 KG Rate</th>
                  <th className="text-center px-2.5 py-2.5">+10% Arat</th>
                  <th className="text-right px-2.5 py-2.5">Base / +Arat / Final</th>
                  <th className="text-left px-2.5 py-2.5">Payment / Method</th>
                  <th className="text-left px-2.5 py-2.5">Customer / Notes</th>
                  <th className="px-2.5 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, idx) => {
                  const c = calcRow(r);
                  return (
                    <tr key={r.id} className="align-top">
                      <td className="px-2 py-2 text-slate-400">{idx + 1}</td>
                      <td className="px-2 py-2"><select value={r.row_type} onChange={e => setRow(r.id, { row_type: e.target.value as RowType })} className={inputCls}>
                        <option value="sale">Sale</option>
                        <option value="malmunde">Malmunde (Leftover)</option>
                        <option value="expense">Expense</option>
                        <option value="udhar_payment">Udhar Payment Received</option>
                      </select></td>
                      <td className="px-2 py-2 min-w-[160px]">
                        {(r.row_type === "sale" || r.row_type === "malmunde") ? (
                          <select value={r.fish_type_id} onChange={e => { const fid = e.target.value; const ft = db.fish_types.find((f:any)=>f.id===fid); setRow(r.id, { fish_type_id: fid, rate_per_kg: ft ? String(ft.default_sell_price || r.rate_per_kg) : r.rate_per_kg }); }} className={inputCls}>
                            <option value="">Fish...</option>
                            {fishTypes.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}
                          </select>
                        ) : r.row_type === "expense" ? (
                          <select value={r.expense_category} onChange={e => setRow(r.id, { expense_category: e.target.value })} className={inputCls + " capitalize"}>
                            {EXPENSE_CATEGORIES.map(c => <option key={c} value={c} className="capitalize">{c}</option>)}
                          </select>
                        ) : <div className="text-xs text-slate-500 py-2">Udhar receive</div>}
                      </td>
                      <td className="px-2 py-2 min-w-[170px]">
                        {(r.row_type === "sale" || r.row_type === "malmunde") ? (
                          <input value={r.size_label} onChange={e => setRow(r.id, { size_label: e.target.value })} className={inputCls} placeholder="Size (e.g. 1-2kg / Big)" />
                        ) : (
                          <input value={r.description} onChange={e => setRow(r.id, { description: e.target.value })} className={inputCls} placeholder={r.row_type==="expense"?"Description":"Note / reference"} />
                        )}
                      </td>
                      <td className="px-2 py-2 w-[90px]">{(r.row_type === "sale" || r.row_type === "malmunde") ? <input type="number" step="0.001" min="0" value={r.qty_kg} onChange={e => setRow(r.id, { qty_kg: e.target.value })} className={inputCls + " text-right"} placeholder="0" /> : <span className="text-slate-300">-</span>}</td>
                      <td className="px-2 py-2 w-[110px]">{(r.row_type === "sale" || r.row_type === "malmunde") ? <input type="number" step="0.01" min="0" value={r.rate_per_kg} onChange={e => setRow(r.id, { rate_per_kg: e.target.value })} className={inputCls + " text-right"} placeholder="0" /> : <span className="text-slate-300">-</span>}</td>
                      <td className="px-2 py-2 text-center w-[90px]">{r.row_type === "sale" ? (
                        <label className="inline-flex items-center gap-1 text-xs text-slate-700"><input type="checkbox" checked={r.apply_arat} onChange={e => setRow(r.id, { apply_arat: e.target.checked })} />{r.apply_arat ? `${r.arat_percent}%` : "off"}</label>
                      ) : <span className="text-slate-300">-</span>}</td>
                      <td className="px-2 py-2 text-right min-w-[150px]">
                        {r.row_type === "sale" ? (
                          <div className="text-xs leading-5"><div>Base: <span className="font-medium">{formatPKR(c.base)}</span></div><div className="text-amber-700">+Arat: {formatPKR(c.arat)}</div><div className="font-semibold">Final: {formatPKR(c.total)}</div></div>
                        ) : r.row_type === "malmunde" ? (
                          <div className="text-xs leading-5"><div>Value: <span className="font-medium">{formatPKR(c.base)}</span></div><div className="text-slate-500">(on hand)</div></div>
                        ) : (
                          <input type="number" step="0.01" min="0" value={r.amount_manual} onChange={e => setRow(r.id, { amount_manual: e.target.value })} className={inputCls + " text-right"} placeholder="Amount (Rs.)" />
                        )}
                      </td>
                      <td className="px-2 py-2 min-w-[150px]">
                        {(r.row_type === "sale" || r.row_type === "expense" || r.row_type === "udhar_payment") ? (
                          <select value={r.payment_method} onChange={e => setRow(r.id, { payment_method: e.target.value })} className={inputCls}>
                            {r.row_type !== "expense" && <option value="udhar">Udhar (Credit)</option>}
                            <option value="cash">Cash (Naqad)</option>
                            <option value="jazzcash">JazzCash</option>
                            <option value="easypaisa">Easypaisa</option>
                            <option value="bank_transfer">Bank Transfer</option>
                          </select>
                        ) : <span className="text-xs text-slate-500">-</span>}
                      </td>
                      <td className="px-2 py-2 min-w-[200px]">
                        {(r.row_type === "sale" && r.payment_method === "udhar") || r.row_type === "udhar_payment" ? (
                          <div className="space-y-1">
                            <CustomerSearch
                              customers={db.customers as any}
                              value={r.customer_id}
                              onChange={(id)=>setRow(r.id,{customer_id:id, new_customer_name:""})}
                              allowWalkIn={r.row_type==="sale"}
                              allowNew={true}
                              onAddNew={(name)=>setRow(r.id,{customer_id:"", new_customer_name:name})}
                              placeholder="Type customer name/phone..."
                            />
                            {r.new_customer_name && <div className="text-[11px] text-teal-700">New customer will be added: <span className="font-medium">{r.new_customer_name}</span></div>}
                            {r.row_type === "udhar_payment" && r.customer_id && <div className="text-[11px] text-rose-600">Due: {formatPKR(customerBalance(db, r.customer_id))}</div>}
                          </div>
                        ) : (
                          <input value={r.description} onChange={e => setRow(r.id, { description: e.target.value })} className={inputCls} placeholder={r.row_type==="sale"?"Note (optional)":"Notes"} />
                        )}
                      </td>
                      <td className="px-2 py-2 text-right"><button onClick={() => removeRow(r.id)} className="p-2 text-slate-400 hover:text-red-600" title="Remove row"><Trash2 size={15}/></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-3 bg-slate-50/50">
            <div className="text-xs text-slate-500">Rows: {rows.length}. Sales deduct actual KG from stock. Malmunde is recorded as leftover (no double-count). Udhar updates customer khata.</div>
            <button onClick={saveAllRows} disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-medium disabled:opacity-60"><Save size={16}/>{busy?"Saving...":"Save All Register Entries"}</button>
          </div>
        </div>
      )}

      {entryMode === "single" && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="font-semibold text-slate-800 mb-3">Single Entry</h2>
          <form onSubmit={saveSingle} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div><label className={labelCls}>Type</label><select value={sType} onChange={e=>setSType(e.target.value as RowType)} className={inputCls}><option value="sale">Sale</option><option value="malmunde">Malmunde (Leftover)</option><option value="expense">Expense</option><option value="udhar_payment">Udhar Payment Received</option></select></div>
            {(sType==="sale"||sType==="malmunde") && <div><label className={labelCls}>Fish Variety</label><select value={sFish} onChange={e=>{setSFish(e.target.value); const ft=db.fish_types.find((f:any)=>f.id===e.target.value); if(ft) setSRate(String(ft.default_sell_price||''));}} className={inputCls}><option value="">Select</option>{fishTypes.map((f:any)=><option key={f.id} value={f.id}>{f.name}</option>)}</select></div>}
            {(sType==="sale"||sType==="malmunde") && <div><label className={labelCls}>Size</label><input value={sSize} onChange={e=>setSSize(e.target.value)} className={inputCls} placeholder="e.g. 1-2kg"/></div>}
            {(sType==="sale"||sType==="malmunde") && <div><label className={labelCls}>KG</label><input type="number" step="0.001" inputMode="decimal" value={sKg} onChange={e=>setSKg(e.target.value)} className={inputCls}/></div>}
            {(sType==="sale"||sType==="malmunde") && <div><label className={labelCls}>1 KG Rate (Rs.)</label><input type="number" step="0.01" inputMode="decimal" value={sRate} onChange={e=>setSRate(e.target.value)} className={inputCls}/></div>}
            {sType==="sale" && <div className="flex items-center gap-2"><label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={sArat} onChange={e=>setSArat(e.target.checked)}/> +10% Arat</label><input type="number" value={sAratPct} onChange={e=>setSAratPct(Number(e.target.value))} className="w-20 border rounded px-2 py-1.5 text-sm"/></div>}
            {sType==="sale" && <div><label className={labelCls}>Payment Mode</label><select value={sPay} onChange={e=>setSPay(e.target.value)} className={inputCls}><option value="cash">Cash (Naqad)</option><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="bank_transfer">Bank Transfer</option><option value="udhar">Udhar</option></select></div>}
            {(sType==="sale" && sPay==="udhar") || sType==="udhar_payment" ? <div className="sm:col-span-2"><label className={labelCls}>Customer (type to search)</label><CustomerSearch customers={db.customers as any} value={sCust} onChange={(id)=>{setSCust(id); setSNewCust("");}} allowWalkIn={sType==="sale"} allowNew={true} onAddNew={(name)=>{setSCust(""); setSNewCust(name);}} placeholder="Type customer name/phone..." />{sNewCust && <div className="text-[11px] text-teal-700 mt-1">New customer: <span className="font-medium">{sNewCust}</span></div>}{sType==="udhar_payment" && sCust && <div className="text-[11px] text-rose-600 mt-1">Current due: {formatPKR(customerBalance(db,sCust))}</div>}</div> : null}
            {sType==="expense" && <div><label className={labelCls}>Category</label><select value={sCat} onChange={e=>setSCat(e.target.value)} className={inputCls+" capitalize"}>{EXPENSE_CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}</select></div>}
            {(sType==="expense" || sType==="udhar_payment") && <div><label className={labelCls}>Amount (Rs.)</label><input type="number" step="0.01" inputMode="decimal" value={sAmt} onChange={e=>setSAmt(e.target.value)} className={inputCls}/></div>}
            {(sType==="expense" || sType==="udhar_payment") && <div><label className={labelCls}>Payment Method</label><select value={sPay} onChange={e=>setSPay(e.target.value)} className={inputCls}><option value="cash">Cash</option><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="bank_transfer">Bank Transfer</option></select></div>}
            <div className="sm:col-span-2"><label className={labelCls}>Description / Note</label><input value={sDesc} onChange={e=>setSDesc(e.target.value)} className={inputCls} placeholder="Optional note"/></div>
            <div><button type="submit" disabled={busy} className="bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-lg text-sm font-medium w-full disabled:opacity-60">{busy?"Saving...":"Save Entry"}</button></div>
          </form>
          {sType==="sale" && (()=>{ const base=(Number(sKg)||0)*(Number(sRate)||0); const ar=sArat?base*((Number(sAratPct)||0)/100):0; return <div className="mt-3 text-sm text-slate-700 bg-slate-50 border rounded-lg p-3">Base: <strong>{formatPKR(base)}</strong> • +Arat: <strong className="text-amber-700">{formatPKR(ar)}</strong> • Final: <strong>{formatPKR(base+ar)}</strong></div>; })()}
        </div>
      )}

      {/* Daily Cash Closing (Galla Check) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div>
            <h2 className="font-semibold text-slate-800">Daily Cash Closing (Galla Check)</h2>
            <p className="text-xs text-slate-500">Cash-only tally for selected view date/shop. Digital/Bank/Udhar sales are excluded from cash-in-hand.</p>
          </div>
          <div className="text-xs text-slate-500">Date: <span className="font-medium">{viewDate}</span> • Shop: <span className="font-medium">{shopFilter === 'all' ? 'All Shops' : (db.shops.find((s:any)=>s.id===shopFilter)?.name || 'Shop')}</span></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4"><div className="text-xs text-emerald-700 font-medium">Cash Sales In (+)</div><div className="text-xl font-bold text-emerald-800 mt-1">{formatPKR(galla.salesIn)}</div><div className="text-[11px] text-emerald-700 mt-1">Cash portion only</div></div>
          <div className="bg-teal-50 border border-teal-200 rounded-lg p-4"><div className="text-xs text-teal-700 font-medium">Cash Udhar Received (+)</div><div className="text-xl font-bold text-teal-800 mt-1">{formatPKR(galla.udharReceived)}</div><div className="text-[11px] text-teal-700 mt-1">Cash received from customers</div></div>
          <div className="bg-rose-50 border border-rose-200 rounded-lg p-4"><div className="text-xs text-rose-700 font-medium">Cash Expenses Out (-)</div><div className="text-xl font-bold text-rose-800 mt-1">{formatPKR(galla.expensesOut)}</div><div className="text-[11px] text-rose-700 mt-1">Expenses paid in cash</div></div>
          <div className="bg-slate-50 border border-slate-300 rounded-lg p-4"><div className="text-xs text-slate-700 font-medium">Expected Cash in Hand (Galla)</div><div className={`text-xl font-bold mt-1 ${galla.expected >= 0 ? 'text-slate-900' : 'text-rose-700'}`}>{formatPKR(galla.expected)}</div><div className="text-[11px] text-slate-600 mt-1">(Cash Sales + Cash Udhar) - Cash Expenses</div></div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <label className="block text-xs text-slate-700 font-medium mb-1">Actual Cash Counted</label>
            <input type="number" step="0.01" value={actualCash} onChange={(e)=>setActualCash(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Enter counted cash" />
            {actualCash !== "" && (() => {
              const diff = (Number(actualCash) || 0) - galla.expected;
              const ok = Math.abs(diff) < 0.01;
              return <div className={`mt-2 text-xs font-medium ${ok ? 'text-emerald-700' : diff < 0 ? 'text-rose-700' : 'text-amber-700'}`}>{ok ? 'Balanced (matches expected)' : diff < 0 ? `Short: ${formatPKR(Math.abs(diff))}` : `Extra: ${formatPKR(diff)}`}</div>;
            })()}
          </div>
        </div>
      </div>

      {/* view past register */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row gap-3 sm:items-end">
        <div className="min-w-0">
          <label className={labelCls}>View Date</label>
          <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} className="w-full sm:w-auto border border-slate-300 rounded-lg px-3 py-2 text-sm" />
        </div>
        <div className="min-w-0">
          <label className={labelCls}>View Shop</label>
          <select value={shopFilter} onChange={e => setShopFilter(e.target.value)} className="w-full sm:w-auto border border-slate-300 rounded-lg px-3 py-2 text-sm sm:min-w-[160px]">
            <option value="all">All Shops</option>
            {db.shops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="text-xs text-slate-500 sm:ml-auto">Showing saved register entries for the selected date/shop.</div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="font-semibold text-slate-800">Daily Register (Saved History)</h2>
          <p className="text-xs text-slate-500">Sales, Malmunde, Expenses, and Udhar payments for the selected day.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[1050px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-4 py-3">Date</th>
                <th className="text-left px-4 py-3">Shop</th>
                <th className="text-left px-4 py-3">Type</th>
                <th className="text-left px-4 py-3">Fish / Size</th>
                <th className="text-left px-4 py-3">Description / Details</th>
                <th className="text-right px-4 py-3">KG</th>
                <th className="text-right px-4 py-3">1 KG Rate</th>
                <th className="text-right px-4 py-3">+Arat</th>
                <th className="text-right px-4 py-3">Final / Amount</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {regRows.map((r) => (
                <tr key={r.key} className="hover:bg-slate-50/40">
                  <td className="px-4 py-3 text-slate-700">{r.date}</td>
                  <td className="px-4 py-3">{r.shop}</td>
                  <td className="px-4 py-3"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${r.kind==='Sale'?'bg-blue-100 text-blue-700':r.kind==='Malmunde'?'bg-amber-100 text-amber-800':r.kind==='Expense'?'bg-rose-100 text-rose-700':'bg-emerald-100 text-emerald-700'}`}>{r.kind}</span></td>
                  <td className="px-4 py-3 text-slate-700">{r.fish}</td>
                  <td className="px-4 py-3 text-slate-600">{r.desc}</td>
                  <td className="px-4 py-3 text-right">{r.kg ? formatKG(r.kg) : "-"}</td>
                  <td className="px-4 py-3 text-right">{r.rate ? formatPKR(r.rate) : "-"}</td>
                  <td className="px-4 py-3 text-right text-amber-700">{r.arat ? formatPKR(r.arat) : "-"}</td>
                  <td className="px-4 py-3 text-right font-medium">{formatPKR(r.total)}</td>
                  <td className="px-4 py-3 capitalize text-slate-700">{r.status || "-"}</td>
                  <td className="px-4 py-3 text-right"><div className="inline-flex items-center justify-end gap-1.5 flex-wrap"><button disabled={busy} onClick={()=>openEdit(r)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 font-medium disabled:opacity-50"><Pencil size={13}/>Edit</button><button disabled={busy} onClick={()=>removeRegRow(r)} title={`Delete ${r.kind} entry`} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-rose-200 rounded-lg text-rose-700 hover:bg-rose-50 font-medium disabled:opacity-50"><Trash2 size={13}/>Delete</button></div></td>
                </tr>
              ))}
              {regRows.length === 0 && <tr><td colSpan={11} className="px-4 py-10 text-center text-slate-500">No register entries for this date/filter.</td></tr>}
            </tbody>
            {regRows.length > 0 && (
              <tfoot className="bg-slate-50 border-t border-slate-200">
                <tr>
                  <td className="px-4 py-3 font-semibold text-slate-800" colSpan={5}>Totals (selected day)</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatKG(totals.kg)}</td>
                  <td className="px-4 py-3"></td>
                  <td className="px-4 py-3"></td>
                  <td className="px-4 py-3 text-right font-semibold">{formatPKR(totals.sales)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">Malmunde {formatPKR(totals.malmunde)} • Exp {formatPKR(totals.expenses)} • Rcpt {formatPKR(totals.received)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
      {edit && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-3" onClick={(e)=>{ if(e.target===e.currentTarget) setEdit(null); }}>
          <div className="bg-white w-full max-w-2xl rounded-xl border border-slate-200 shadow-xl p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-semibold text-slate-900">Edit Register Entry</h3>
                <p className="text-xs text-slate-500">{edit.kind} — update details and save. No history is deleted.</p>
              </div>
              <button onClick={()=>setEdit(null)} className="p-2 rounded hover:bg-slate-100"><X size={18}/></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-sm"><span className="block text-slate-600 mb-1">Date</span><input type="date" value={eDate} onChange={e=>setEDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5"/></label>
              <label className="text-sm"><span className="block text-slate-600 mb-1">Shop</span><select value={eShop} onChange={e=>setEShop(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5">{db.shops.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              {(edit.kind==="Sale"||edit.kind==="Malmunde") && <>
                <label className="text-sm"><span className="block text-slate-600 mb-1">Fish</span><select value={eFish} onChange={e=>{setEFish(e.target.value); const ft=db.fish_types.find((f:any)=>f.id===e.target.value); if(ft && !eRate) setERate(String(ft.default_sell_price||''));}} className="w-full border border-slate-300 rounded-lg px-3 py-2.5"><option value="">Select fish</option>{fishTypes.map((f:any)=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
                <label className="text-sm"><span className="block text-slate-600 mb-1">Size (optional)</span><input value={eSize} onChange={e=>setESize(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5" placeholder="e.g. 1-2kg / Big"/></label>
                <label className="text-sm"><span className="block text-slate-600 mb-1">KG</span><input type="number" step="0.001" inputMode="decimal" value={eKg} onChange={e=>setEKg(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5"/></label>
                <label className="text-sm"><span className="block text-slate-600 mb-1">Rate / KG (Rs.)</span><input type="number" step="0.01" inputMode="decimal" value={eRate} onChange={e=>setERate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5"/></label>
              </>}
              {edit.kind==="Sale" && <>
                <div className="text-sm sm:col-span-2"><span className="block text-slate-600 mb-1">Customer (type to search)</span><CustomerSearch customers={db.customers as any} value={eCust} onChange={setECust} allowWalkIn={true} placeholder="Type name or phone..." /></div>
                <div className="text-sm flex items-end gap-3"><label className="inline-flex items-center gap-2 py-2"><input type="checkbox" checked={eArat} onChange={e=>setEArat(e.target.checked)}/> <span>+Arat</span></label><input type="number" step="0.01" inputMode="decimal" value={eAratPct} onChange={e=>setEAratPct(Number(e.target.value))} className="w-24 border border-slate-300 rounded-lg px-3 py-2.5" /><span className="text-slate-500 py-2">%</span></div>
                <div className="text-sm bg-slate-50 border rounded-lg p-3"><div className="text-slate-500 text-xs">Recalculated {(() => { const otherBase = (db.sale_items||[]).filter((i:any)=>i.sale_id===edit.id && i.id!==((db.sale_items||[]).find((x:any)=>x.sale_id===edit.id)?.id)).reduce((a:number,i:any)=>a+Number(i.qty_kg||0)*Number(i.rate_per_kg||0),0); const base = otherBase + (Number(eKg)||0)*(Number(eRate)||0); const arat = eArat ? base*((Number(eAratPct)||0)/100) : 0; return <span className="font-medium text-slate-900">Base {formatPKR(base)} + Arat {formatPKR(arat)} = {formatPKR(base+arat)}</span>; })()}</div></div>
              </>}
              {edit.kind==="Malmunde" && <label className="text-sm"><span className="block text-slate-600 mb-1">Status</span><select value={eStatus} onChange={e=>setEStatus(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5"><option value="on_hand">On hand</option><option value="sold">Sold</option><option value="waste">Waste</option></select></label>}
              {(edit.kind==="Expense"||edit.kind==="Udhar Rcpt") && <label className="text-sm"><span className="block text-slate-600 mb-1">Amount (Rs.)</span><input type="number" step="0.01" inputMode="decimal" value={eAmount} onChange={e=>setEAmount(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5"/></label>}
              {(edit.kind==="Expense"||edit.kind==="Udhar Rcpt") && <label className="text-sm"><span className="block text-slate-600 mb-1">Payment Method</span><select value={eMethod} onChange={e=>setEMethod(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5"><option value="cash">Cash</option><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="bank_transfer">Bank Transfer</option></select></label>}
              {edit.kind==="Udhar Rcpt" && <div className="text-sm sm:col-span-2"><span className="block text-slate-600 mb-1">Customer</span><CustomerSearch customers={db.customers as any} value={eCust} onChange={setECust} allowWalkIn={false} placeholder="Type customer name/phone..." />{eCust && <div className="text-[11px] text-rose-600 mt-1">Current due: {formatPKR(customerBalance(db,eCust))}</div>}</div>}
              <label className="text-sm sm:col-span-2"><span className="block text-slate-600 mb-1">Notes / Description</span><input value={eDesc} onChange={e=>setEDesc(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5" placeholder="Optional note"/></label>
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button onClick={()=>setEdit(null)} className="px-4 py-2.5 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">Cancel</button>
              <button onClick={saveEdit} disabled={busy} className="px-4 py-2.5 text-sm bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-medium disabled:opacity-60">{busy?"Saving...":"Save Changes"}</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
