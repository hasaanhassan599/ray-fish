"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState } from "react";
import { getMode, loadDb, insertSaleBundle, updateSale, updateSaleItem, insertSaleItem, updateStockMovement, insertStockMovement, updateCustomerDue, updatePayment, recomputeDuesForCustomers, customerIdForSupabase } from "@/lib/db";
import { saveDemo, uid, avgCostPerKg, waLink, normalizeWaPhone, loadSettings, recomputeDuesDemo } from "@/lib/store";
import type { DemoDB } from "@/lib/store";
import { formatPKR, formatKG, todayISO } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/types";
import { Plus, Trash2, X, Printer, RefreshCw, Pencil } from "lucide-react";
import CustomerSearch from "@/components/CustomerSearch";

type Line = { fish_type_id: string; qty_kg: string; rate_per_kg: string };
type PayLine = { method: string; amount: string; reference: string };

export default function SalesPage() {
  const [db, setDb] = useState<DemoDB | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [err, setErr] = useState("");
  const mode = getMode();
  const [filterDate, setFilterDate] = useState("");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [filterShop, setFilterShop] = useState("all");
  const [filterType, setFilterType] = useState("all");
  const [viewSaleId, setViewSaleId] = useState<string | null>(null);
  const [editSaleId, setEditSaleId] = useState<string | null>(null);
  const [editErr, setEditErr] = useState("");
  const [edDate, setEdDate] = useState("");
  const [edShop, setEdShop] = useState("");
  const [edCustomer, setEdCustomer] = useState("c_walkin");
  const [edNotes, setEdNotes] = useState("");
  const [edArat, setEdArat] = useState(true);
  const [edAratPct, setEdAratPct] = useState<number>(10);
  const [edLines, setEdLines] = useState<{ id?: string; fish_type_id: string; qty_kg: string; rate_per_kg: string; size_label?: string | null }[]>([]);

  const [saleDate, setSaleDate] = useState(todayISO());
  const [shopId, setShopId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [customerId, setCustomerId] = useState("c_walkin");
  const [notes, setNotes] = useState("");
  const [applyArat, setApplyArat] = useState(true);
  const [aratPercent, setAratPercent] = useState<number>(10);
  const [lines, setLines] = useState<Line[]>([{ fish_type_id: "", qty_kg: "", rate_per_kg: "" }]);
  const [payments, setPayments] = useState<PayLine[]>([{ method: "cash", amount: "", reference: "" }]);

  async function refresh(){ setLoading(true); try { setDb(await loadDb()); setErr(""); } catch(e:any){ setErr(e?.message||"Failed to load"); } finally { setLoading(false); } }
  useEffect(() => { refresh(); }, []);
  function persist(next: DemoDB) { setDb({ ...next }); saveDemo(next); }

  const activeShops = useMemo(() => db?.shops.filter((s: any) => s.status === "active") || [], [db]);
  const fishTypes = useMemo(() => db?.fish_types.filter((f: any) => f.is_active) || [], [db]);

  function openNew() {
    setSaleDate(todayISO());
    setShopId(activeShops[0]?.id || "");
    setStaffId("");
    setCustomerId("c_walkin");
    setNotes("");
    setApplyArat(true);
    setAratPercent(10);
    setLines([{ fish_type_id: fishTypes[0]?.id || "", qty_kg: "", rate_per_kg: String(fishTypes[0]?.default_sell_price ?? "") }]);
    setPayments([{ method: "cash", amount: "", reference: "" }]);
    setErr("");
    setShowForm(true);
  }

  function setLine(i: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((l, idx) => {
      if (idx !== i) return l;
      const next = { ...l, ...patch };
      if (patch.fish_type_id && db) {
        const ft = db.fish_types.find((f: any) => f.id === patch.fish_type_id);
        if (ft && !l.rate_per_kg) next.rate_per_kg = String(ft.default_sell_price || "");
      }
      return next;
    }));
  }
  function addLine() { setLines((prev) => [...prev, { fish_type_id: fishTypes[0]?.id || "", qty_kg: "", rate_per_kg: String(fishTypes[0]?.default_sell_price ?? "") }]); }
  function removeLine(i: number) { setLines((prev) => prev.filter((_, idx) => idx !== i)); }
  function setPay(i: number, patch: Partial<PayLine>) { setPayments((prev) => prev.map((p, idx) => idx === i ? { ...p, ...patch } : p)); }
  function addPay() { setPayments((prev) => [...prev, { method: "cash", amount: "", reference: "" }]); }
  function removePay(i: number) { setPayments((prev) => prev.filter((_, idx) => idx !== i)); }

  const totals = useMemo(() => {
    const base = lines.reduce((sum, l) => sum + (Number(l.qty_kg) || 0) * (Number(l.rate_per_kg) || 0), 0);
    const aratAmount = applyArat ? base * ((Number(aratPercent) || 0) / 100) : 0;
    const total = base + aratAmount;
    const paid = payments.filter((p) => p.method !== "udhar").reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const due = Math.max(0, total - paid);
    return { base, aratAmount, total, paid, due };
  }, [lines, payments, applyArat, aratPercent]);

  function buildSaleWhatsAppText(saleId: string, oneTimePhone?: string) {
    if (!db) return { text: "", phone: "" };
    const s: any = db.sales.find((x: any) => x.id === saleId);
    if (!s) return { text: "", phone: "" };
    const shop = db.shops.find((x: any) => x.id === s.shop_id)?.name || "-";
    const cust: any = db.customers.find((c: any) => c.id === s.customer_id);
    const custName = cust?.name || "Walk-in Customer";
    const phone = (oneTimePhone || cust?.phone || "").trim();
    const items = db.sale_items.filter((i: any) => i.sale_id === s.id);
    const itemLines = items.map((i: any) => {
      const fish = db.fish_types.find((f: any) => f.id === i.fish_type_id)?.name || "Fish";
      return `- ${fish}: ${Number(i.qty_kg).toFixed(3)} KG @ ${formatPKR(i.rate_per_kg)}/KG = ${formatPKR(i.line_total)}`;
    }).join("\n");
    const base = Number(s.base_amount ?? s.subtotal ?? 0);
    const aratPct = Number(s.arat_percent ?? 0);
    const aratAmt = Number(s.arat_amount ?? 0);
    const finalTotal = Number(s.total_amount || 0);
    const paid = Number(s.amount_paid || 0);
    const due = Number(s.amount_due || 0);
    const biz = loadSettings().businessName || "Ray International Fish Trader";
    const text = `${biz}\nSale Receipt\nCustomer: ${custName}\nDate: ${s.sale_date}\nShop: ${shop}\n\nFish Details:\n${itemLines || "-"}\n\nBase: ${formatPKR(base)}\n+Arat (${aratPct}%): ${formatPKR(aratAmt)}\nFinal Total: ${formatPKR(finalTotal)}\nPaid: ${formatPKR(paid)}\nRemaining Udhar Balance: ${formatPKR(due)}\n\nThank you.`;
    return { text, phone };
  }

  function sendSaleWhatsApp() {
    if (!selectedSale) return;
    const { text, phone } = buildSaleWhatsAppText(selectedSale.id);
    const normalized = normalizeWaPhone(phone);
    if (normalized) {
      window.open(waLink(phone, text), "_blank");
      return;
    }
    const entered = window.prompt("No phone number saved for this customer. Enter WhatsApp number (e.g. 923001234567) to open WhatsApp, or leave empty to copy the message:");
    if (entered && entered.trim()) {
      const link = waLink(entered.trim(), text);
      if (link) window.open(link, "_blank");
      else alert("Invalid phone number.");
      return;
    }
    navigator.clipboard.writeText(text).then(() => alert("No number entered. Receipt message copied to clipboard."));
  }

  async function saveSale(e: React.FormEvent) {
    e.preventDefault();
    if (!db) return;
    setErr("");
    const shop = db.shops.find((s: any) => s.id === shopId);
    if (!shop) return setErr("Select a shop.");
    if (shop.status !== "active") return setErr("This shop is inactive. Activate it before adding sales.");
    if (lines.length === 0) return setErr("Add at least one fish item.");
    const cleanLines = lines.map((l) => ({ ...l, qty: Number(l.qty_kg), rate: Number(l.rate_per_kg) }));
    for (const l of cleanLines) {
      if (!l.fish_type_id) return setErr("Select fish variety for all lines.");
      if (!(l.qty > 0)) return setErr("Quantity (KG) must be greater than 0.");
      if (l.rate < 0) return setErr("Rate cannot be negative.");
    }
    // Stock selling is unrestricted (no prior Stock-In required).
    for (const p of payments) { if ((Number(p.amount) || 0) < 0) return setErr("Payment amount cannot be negative."); }
    if (totals.paid > totals.total + 0.01) return setErr("Paid amount cannot be more than final total.");
    const due = Math.max(0, totals.total - totals.paid);
    const status = due <= 0.01 ? "paid" : (totals.paid > 0 ? "partial" : "unpaid");
    const supaCust = customerIdForSupabase(customerId);
    // customer_dues.customer_id is NOT NULL in Supabase; require a real UUID for Udhar.
    if (mode === "supabase" && due > 0.01 && !supaCust) return setErr("Select a customer for Udhar / credit sales.");
    const saleId = uid();
    setBusy(true);
    try {
      const sale: any = {
        id: saleId,
        shop_id: shopId,
        customer_id: mode === "supabase" ? supaCust : (customerId || null),
        staff_id: staffId || null,
        sale_date: saleDate,
        subtotal: totals.base,
        base_amount: totals.base,
        arat_enabled: applyArat,
        arat_percent: applyArat ? Number(aratPercent) || 0 : 0,
        arat_amount: totals.aratAmount,
        discount: 0,
        total_amount: totals.total, // FINAL billed total (includes +10% arat)
        amount_paid: totals.paid,
        amount_due: due,
        payment_status: status,
        notes: notes || null,
      };
      const itemRows: any[] = [];
      const moveRows: any[] = [];
      for (const l of cleanLines) {
        const costPerKg = avgCostPerKg(db, shopId, l.fish_type_id);
        itemRows.push({
          id: uid(), sale_id: saleId, fish_type_id: l.fish_type_id, qty_kg: l.qty, rate_per_kg: l.rate,
          line_total: l.qty * l.rate, cost_per_kg_at_sale: costPerKg, cost_total: costPerKg * l.qty, size_label: null,
        });
        moveRows.push({
          id: uid(), shop_id: shopId, fish_type_id: l.fish_type_id, movement_type: "sale", qty_kg: l.qty, unit_cost: costPerKg,
          movement_date: saleDate, related_sale_id: saleId, related_purchase_id: null, transfer_ref: null, related_shop_id: null,
          notes: `Sale ${saleId.slice(0, 8)}${applyArat ? ` (Arat +${aratPercent}%)` : ""}`,
        });
      }
      const payRows: any[] = [];
      for (const p of payments) {
        const amt = Number(p.amount) || 0;
        if (amt <= 0 || p.method === "udhar") continue;
        payRows.push({ id: uid(), sale_id: saleId, customer_id: mode === "supabase" ? supaCust : (customerId || null), shop_id: shopId, payment_date: saleDate, method: p.method, amount: amt, reference: p.reference || null, notes: null });
      }
      const dueRow = due > 0.01 ? { id: uid(), customer_id: mode === "supabase" ? supaCust : (customerId || "c_walkin"), sale_id: saleId, shop_id: shopId, original_due: due, amount_paid: 0, balance_due: due, status: "open", opened_at: new Date().toISOString(), closed_at: null } : null;

      if (mode === "supabase") {
        await insertSaleBundle({ sale, items: itemRows, stockMovements: moveRows, payments: payRows, due: dueRow });
        await refresh();
      } else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        next.sales.push({ ...sale, created_at: new Date().toISOString() } as any);
        for (const it of itemRows) next.sale_items.push({ ...it, created_at: new Date().toISOString() } as any);
        for (const mv of moveRows) next.stock_movements.push({ ...mv, created_at: new Date().toISOString() } as any);
        for (const pr of payRows) next.payments.push({ ...pr, created_at: new Date().toISOString() } as any);
        if (dueRow) next.customer_dues.push({ ...dueRow, created_at: new Date().toISOString() } as any);
        persist(next);
      }
      setShowForm(false);
    } catch (e: any) {
      setErr(e?.message || "Could not save sale.");
    } finally {
      setBusy(false);
    }
  }

  const sales = useMemo(() => !db ? [] : db.sales
    .filter((s: any) => {
      if (filterDate && s.sale_date !== filterDate) return false;
      if (filterFrom && s.sale_date < filterFrom) return false;
      if (filterTo && s.sale_date > filterTo) return false;
      if (filterShop !== "all" && s.shop_id !== filterShop) return false;
      if (filterType !== "all") {
        const pm = db.payments.filter((p: any) => p.sale_id === s.id);
        const methods = new Set(pm.map((p: any) => p.method));
        if (filterType === "udhar") { if (Number(s.amount_due) <= 0.01) return false; }
        else if (filterType === "split") { if (methods.size < 2) return false; }
        else { if (!methods.has(filterType)) return false; }
      }
      return true;
    })
    .sort((a: any, b: any) => ((b.sale_date || "") + (b.created_at || "")).localeCompare((a.sale_date || "") + (a.created_at || ""))), [db, filterDate, filterFrom, filterTo, filterShop, filterType]);

  const listTotals = useMemo(() => ({
    base: sales.reduce((a:number,s:any)=>a+Number(s.base_amount ?? s.subtotal ?? 0),0),
    arat: sales.reduce((a:number,s:any)=>a+Number(s.arat_amount ?? 0),0),
    total: sales.reduce((a:number,s:any)=>a+Number(s.total_amount ?? 0),0),
    due: sales.reduce((a:number,s:any)=>a+Number(s.amount_due ?? 0),0),
    kg: sales.reduce((a:number,s:any)=>a + (db?.sale_items || []).filter((i:any)=>i.sale_id===s.id).reduce((x:number,i:any)=>x+Number(i.qty_kg||0),0),0),
  }), [sales, db]);


  const edTotals = useMemo(() => {
    const base = edLines.reduce((a, l) => a + (Number(l.qty_kg) || 0) * (Number(l.rate_per_kg) || 0), 0);
    const arat = edArat ? base * ((Number(edAratPct) || 0) / 100) : 0;
    return { base, arat, total: base + arat };
  }, [edLines, edArat, edAratPct]);

  function openEditSale(s: any) {
    if (!db) return;
    const items = db.sale_items.filter((i: any) => i.sale_id === s.id && Number(i.qty_kg) > 0);
    setEditSaleId(s.id);
    setEditErr("");
    setEdDate(s.sale_date || todayISO());
    setEdShop(s.shop_id || "");
    setEdCustomer(s.customer_id || "c_walkin");
    setEdNotes(s.notes || "");
    setEdArat(!!s.arat_enabled);
    setEdAratPct(Number(s.arat_percent || 10));
    setEdLines(items.length ? items.map((i: any) => ({ id: i.id, fish_type_id: i.fish_type_id, qty_kg: String(i.qty_kg), rate_per_kg: String(i.rate_per_kg), size_label: i.size_label || null })) : [{ fish_type_id: fishTypes[0]?.id || "", qty_kg: "", rate_per_kg: "" }]);
  }

  function setEdLine(i: number, patch: Partial<{ fish_type_id: string; qty_kg: string; rate_per_kg: string; size_label: string | null }>) {
    setEdLines((prev) => prev.map((l, idx) => idx === i ? { ...l, ...patch } : l));
  }

  async function saveEditSale() {
    if (!db || !editSaleId) return;
    setEditErr("");
    const sRow: any = db.sales.find((x: any) => x.id === editSaleId);
    if (!sRow) return setEditErr("Sale not found.");
    const shop = db.shops.find((x: any) => x.id === edShop);
    if (!shop) return setEditErr("Select a shop.");
    if (shop.status !== "active") return setEditErr("Shop is inactive.");
    if (!edLines.length) return setEditErr("Add at least one fish line.");
    for (const l of edLines) {
      if (!l.fish_type_id) return setEditErr("Select fish variety for all lines.");
      if (!(Number(l.qty_kg) > 0)) return setEditErr("KG must be greater than 0 for all lines.");
      if ((Number(l.rate_per_kg) || 0) < 0) return setEditErr("Rate cannot be negative.");
    }
    const dueRow: any = db.customer_dues.find((d: any) => d.sale_id === editSaleId);
    const oldCust = sRow.customer_id || dueRow?.customer_id || "";
    if (edCustomer && edCustomer !== "c_walkin") {
      const c: any = db.customers.find((x: any) => x.id === edCustomer);
      if (!c || c.is_active === false || c.is_archived) return setEditErr("Selected customer is not active.");
    }
    const existingItems: any[] = db.sale_items.filter((i: any) => i.sale_id === editSaleId);
    const existingMoves: any[] = db.stock_movements.filter((m: any) => m.related_sale_id === editSaleId);
    const existingPays: any[] = db.payments.filter((p: any) => p.sale_id === editSaleId);
    const recordedPays = existingPays.reduce((a: number, p: any) => a + Number(p.amount || 0), 0);
    const { base, arat, total } = edTotals;
    if (recordedPays > total + 0.01) return setEditErr(`Recorded payments (${formatPKR(recordedPays)}) exceed the new total (${formatPKR(total)}). Increase the sale total so no payment history needs deleting.`);
    const newOriginalDue = Math.max(0, total - recordedPays);
    const dueApplied = dueRow ? Number(dueRow.amount_paid || 0) : 0;
    const newDue = Math.max(0, newOriginalDue - dueApplied);
    const newInitialPaid = Math.max(0, total - newDue);
    const newStatus = newDue <= 0.01 ? "paid" : (newInitialPaid > 0 ? "partial" : "unpaid");
    const salePatch: any = {
      sale_date: edDate, shop_id: edShop, customer_id: edCustomer || null,
      subtotal: base, base_amount: base, arat_enabled: edArat,
      arat_percent: edArat ? Number(edAratPct) || 0 : 0, arat_amount: arat,
      total_amount: total, amount_paid: newInitialPaid, amount_due: newDue,
      payment_status: newStatus, notes: edNotes || null,
    };
    setBusy(true);
    try {
      const itemUpdates: { id: string; patch: any }[] = [];
      const itemInserts: any[] = [];
      const moveUpdates: { id: string; patch: any }[] = [];
      const moveInserts: any[] = [];
      for (let i = 0; i < edLines.length; i++) {
        const l = edLines[i];
        const kg = Number(l.qty_kg) || 0;
        const rate = Number(l.rate_per_kg) || 0;
        const existingIt = (l.id && existingItems.find((x: any) => x.id === l.id)) || existingItems[i];
        const existingMv = existingMoves[i];
        const costPerKg = Number(existingIt?.cost_per_kg_at_sale ?? existingMv?.unit_cost ?? avgCostPerKg(db, edShop, l.fish_type_id));
        const itemPatch = { fish_type_id: l.fish_type_id, qty_kg: kg, rate_per_kg: rate, line_total: kg * rate, cost_per_kg_at_sale: costPerKg, cost_total: costPerKg * kg, size_label: l.size_label || null };
        const movePatch = { shop_id: edShop, fish_type_id: l.fish_type_id, qty_kg: kg, unit_cost: costPerKg, movement_date: edDate, notes: `Sale (edited)${edArat ? ` +${edAratPct}% arat` : ""}` };
        if (existingIt) itemUpdates.push({ id: existingIt.id, patch: itemPatch });
        else itemInserts.push({ id: uid(), sale_id: editSaleId, ...itemPatch });
        if (existingMv) moveUpdates.push({ id: existingMv.id, patch: movePatch });
        else moveInserts.push({ id: uid(), shop_id: edShop, fish_type_id: l.fish_type_id, movement_type: "sale", qty_kg: kg, unit_cost: costPerKg, movement_date: edDate, related_sale_id: editSaleId, related_purchase_id: null, transfer_ref: null, related_shop_id: null, notes: "Sale (edited)" });
      }
      // Zero out removed lines/movements instead of deleting history
      for (const it of existingItems) {
        if (!itemUpdates.some((u) => u.id === it.id)) itemUpdates.push({ id: it.id, patch: { qty_kg: 0, line_total: 0, cost_total: 0 } });
      }
      for (const mv of existingMoves) {
        if (!moveUpdates.some((u) => u.id === mv.id)) moveUpdates.push({ id: mv.id, patch: { qty_kg: 0 } });
      }
      const duePatch: any = dueRow ? {
        original_due: newOriginalDue, shop_id: edShop,
        customer_id: (edCustomer && edCustomer !== "c_walkin") ? edCustomer : dueRow.customer_id,
      } : null;

      if (mode === "supabase") {
        const supaCust = customerIdForSupabase(edCustomer);
        await updateSale(editSaleId, { ...salePatch, customer_id: supaCust });
        for (const u of itemUpdates) await updateSaleItem(u.id, u.patch);
        for (const row of itemInserts) await insertSaleItem(row);
        for (const u of moveUpdates) await updateStockMovement(u.id, u.patch);
        for (const row of moveInserts) await insertStockMovement(row);
        for (const p of existingPays) {
          if (p.shop_id !== edShop || p.payment_date !== edDate || p.customer_id !== supaCust) {
            await updatePayment(p.id, { shop_id: edShop, payment_date: edDate, customer_id: supaCust });
          }
        }
        if (duePatch) await updateCustomerDue(dueRow.id, { ...duePatch, customer_id: customerIdForSupabase(duePatch.customer_id) || dueRow.customer_id });
        await recomputeDuesForCustomers([oldCust, edCustomer]);
        await refresh();
      } else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        const s2: any = next.sales.find((x: any) => x.id === editSaleId);
        Object.assign(s2, salePatch);
        for (const u of itemUpdates) { const it: any = next.sale_items.find((x: any) => x.id === u.id); if (it) Object.assign(it, u.patch); }
        for (const row of itemInserts) next.sale_items.push({ ...row, created_at: new Date().toISOString() } as any);
        for (const u of moveUpdates) { const mv: any = next.stock_movements.find((x: any) => x.id === u.id); if (mv) Object.assign(mv, u.patch); }
        for (const row of moveInserts) next.stock_movements.push({ ...row, created_at: new Date().toISOString() } as any);
        for (const p of existingPays) { const p2: any = next.payments.find((x: any) => x.id === p.id); if (p2) { p2.shop_id = edShop; p2.payment_date = edDate; p2.customer_id = edCustomer || null; } }
        const d2: any = next.customer_dues.find((d: any) => d.sale_id === editSaleId);
        if (d2 && duePatch) Object.assign(d2, duePatch);
        recomputeDuesDemo(next, [oldCust, edCustomer]);
        persist(next);
      }
      setEditSaleId(null);
      setEditErr("");
    } catch (e: any) {
      setEditErr(e?.message || "Could not update sale.");
    } finally {
      setBusy(false);
    }
  }

  if (!db) return <div>Loading...</div>;

  const selectedSale = viewSaleId ? db.sales.find((s: any) => s.id === viewSaleId) : null;
  const selectedItems = viewSaleId ? db.sale_items.filter((i: any) => i.sale_id === viewSaleId) : [];
  const selectedPayments = viewSaleId ? db.payments.filter((p: any) => p.sale_id === viewSaleId) : [];



  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sales</h1>
          <p className="text-sm text-slate-500">Record fish sales (KG × rate). Optional +10% wholesale/arat is added to billed total. Stock deducts actual KG only. Full history saved below.</p>
        </div>
        <div className="flex gap-2"><button onClick={refresh} className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg text-sm"><RefreshCw size={16} className={loading?'animate-spin':''}/>Refresh</button><button onClick={openNew} className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-lg text-sm font-medium"><Plus size={18} />New Sale</button></div>
      </div>

      {showForm && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-800">New Sale</h2>
            <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-700"><X size={20} /></button>
          </div>
          <form onSubmit={saveSale} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Date *</label>
                <input type="date" value={saleDate} onChange={e => setSaleDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Shop * (active only)</label>
                <select value={shopId} onChange={e => setShopId(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
                  <option value="">Select shop</option>
                  {activeShops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Staff</label>
                <select value={staffId} onChange={e => setStaffId(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
                  <option value="">(none)</option>
                  {db.staff.filter((s: any) => s.is_active).map((s: any) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Customer (type to search)</label>
                <CustomerSearch customers={db.customers as any} value={customerId} onChange={setCustomerId} allowWalkIn={true} placeholder="Type name or phone..." />
                <p className="text-[11px] text-slate-500 mt-1">Search active customers fast. Walk-in stays available.</p>
              </div>
            </div>

            <div className="bg-teal-50 border border-teal-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center gap-3">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-teal-900">
                <input type="checkbox" checked={applyArat} onChange={e => setApplyArat(e.target.checked)} className="rounded" />
                Apply Wholesale / Arat addition
              </label>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-teal-800">Percent:</span>
                <input type="number" min="0" step="0.1" value={aratPercent} onChange={e => setAratPercent(Number(e.target.value))} className="w-24 border border-teal-300 rounded px-2 py-1 text-sm bg-white" />
                <span className="text-teal-800">%</span>
              </div>
              <div className="text-xs text-teal-700">Example: 22 KG × 335 = 7,370 base, +10% = 737, final = 8,107. Stock deducted = 22 KG only.</div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-slate-700">Fish Items *</label>
                <button type="button" onClick={addLine} className="text-sm text-teal-700 hover:underline">+ Add fish</button>
              </div>
              <div className="space-y-2">
                {lines.map((l, i) => {
                  const lineBase = (Number(l.qty_kg) || 0) * (Number(l.rate_per_kg) || 0);
                  return (
                    <div key={i} className="grid grid-cols-12 gap-2 items-end bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <div className="col-span-12 sm:col-span-4">
                        <label className="block text-xs text-slate-500 mb-1">Fish Variety</label>
                        <select value={l.fish_type_id} onChange={e => setLine(i, { fish_type_id: e.target.value, rate_per_kg: String(db.fish_types.find((f: any) => f.id === e.target.value)?.default_sell_price ?? l.rate_per_kg) })} className="w-full border border-slate-300 rounded px-2 py-2 text-sm">
                          <option value="">Select</option>
                          {fishTypes.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}
                        </select>
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-xs text-slate-500 mb-1">Qty (KG) <span className="text-slate-400">(sold weight)</span></label>
                        <input type="number" step="0.001" min="0" value={l.qty_kg} onChange={e => setLine(i, { qty_kg: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-2 text-sm" />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-xs text-slate-500 mb-1">1 KG Rate (Rs.)</label>
                        <input type="number" step="0.01" min="0" value={l.rate_per_kg} onChange={e => setLine(i, { rate_per_kg: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-2 text-sm" />
                      </div>
                      <div className="col-span-3 sm:col-span-3">
                        <label className="block text-xs text-slate-500 mb-1">Base Amount (KG × Rate)</label>
                        <div className="px-2 py-2 text-sm font-medium text-slate-800">{formatPKR(lineBase)}</div>
                      </div>
                      <div className="col-span-1 sm:col-span-1 text-right">
                        {lines.length > 1 && <button type="button" onClick={() => removeLine(i)} className="p-2 text-slate-400 hover:text-red-600"><Trash2 size={16} /></button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-slate-700">Payments (split supported)</label>
                  <button type="button" onClick={addPay} className="text-sm text-teal-700 hover:underline">+ Add payment</button>
                </div>
                <div className="space-y-2">
                  {payments.map((p, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-5">
                        <label className="block text-xs text-slate-500 mb-1">Method</label>
                        <select value={p.method} onChange={e => setPay(i, { method: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-2 text-sm">
                          {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                        </select>
                      </div>
                      <div className="col-span-4">
                        <label className="block text-xs text-slate-500 mb-1">Amount (Rs.)</label>
                        <input type="number" step="0.01" min="0" value={p.amount} onChange={e => setPay(i, { amount: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-2 text-sm" />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-xs text-slate-500 mb-1">Ref</label>
                        <input value={p.reference} onChange={e => setPay(i, { reference: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-2 text-sm" placeholder="optional" />
                      </div>
                      <div className="col-span-1 text-right">
                        {payments.length > 1 && <button type="button" onClick={() => removePay(i)} className="p-2 text-slate-400 hover:text-red-600"><Trash2 size={16} /></button>}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 mt-2">Udhar means credit. Any unpaid amount becomes customer udhar automatically (not counted as received cash).</p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                <div className="flex justify-between text-sm"><span className="text-slate-600">Base Amount (KG × Rate)</span><span className="font-semibold">{formatPKR(totals.base)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-slate-600">+{applyArat ? aratPercent : 0}% Arat Addition</span><span className="font-semibold text-amber-700">{formatPKR(totals.aratAmount)}</span></div>
                <div className="flex justify-between text-base border-t pt-2"><span className="text-slate-800 font-medium">Final Total</span><span className="font-bold text-slate-900">{formatPKR(totals.total)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-slate-600">Paid (non-udhar)</span><span className="font-semibold text-emerald-700">{formatPKR(totals.paid)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-slate-600">Remaining Due (Udhar)</span><span className={`font-semibold ${totals.due > 0 ? "text-rose-700" : "text-slate-800"}`}>{formatPKR(totals.due)}</span></div>
                <div className="pt-2 border-t text-xs text-slate-500">Status: <span className="font-medium">{totals.due <= 0.01 ? "Paid" : totals.paid > 0 ? "Partial" : "Unpaid"}</span>. Stock will deduct actual KG sold only.</div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Notes (optional)</label>
              <input value={notes} onChange={e => setNotes(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Any note" />
            </div>

            {err && <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded p-2.5">{err}</div>}
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 rounded-lg text-sm font-medium disabled:opacity-60">{busy?'Saving...':'Save Sale'}</button>
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2.5 rounded-lg text-sm border border-slate-300 hover:bg-slate-50">Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[140px] flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">Date (exact)</label>
            <input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)} className="w-full min-w-0 border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div className="min-w-[140px] flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">From</label>
            <input type="date" value={filterFrom} onChange={e => setFilterFrom(e.target.value)} className="w-full min-w-0 border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div className="min-w-[140px] flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">To</label>
            <input type="date" value={filterTo} onChange={e => setFilterTo(e.target.value)} className="w-full min-w-0 border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div className="min-w-[140px] flex-1 sm:flex-none sm:w-[170px]">
            <label className="block text-xs font-medium text-slate-600 mb-1">Shop</label>
            <select value={filterShop} onChange={e => setFilterShop(e.target.value)} className="w-full min-w-0 border border-slate-300 rounded-lg px-3 py-2 text-sm">
              <option value="all">All Shops</option>{db.shops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="min-w-[130px] flex-1 sm:flex-none sm:w-[170px]">
            <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
            <select value={filterType} onChange={e => setFilterType(e.target.value)} className="w-full min-w-0 border border-slate-300 rounded-lg px-3 py-2 text-sm">
              <option value="all">All Types</option><option value="cash">Cash</option><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="bank_transfer">Bank Transfer</option><option value="udhar">Udhar / Credit</option><option value="split">Split Payment</option>
            </select>
          </div>
          <button type="button" onClick={() => { setFilterDate(""); setFilterFrom(""); setFilterTo(""); setFilterShop("all"); setFilterType("all"); }} className="shrink-0 px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">Clear</button>
        </div>
        <div className="text-xs text-slate-600 border-t border-slate-100 pt-2">
          Showing <strong>{sales.length}</strong> sale(s) • KG: <strong>{formatKG(listTotals.kg)}</strong> • Base: <strong>{formatPKR(listTotals.base)}</strong> • Arat: <strong>{formatPKR(listTotals.arat)}</strong> • Final: <strong>{formatPKR(listTotals.total)}</strong> • Due: <strong>{formatPKR(listTotals.due)}</strong>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100"><h2 className="font-semibold text-slate-800">Sales History</h2><p className="text-xs text-slate-500">Full saved history. Use filters to find any sale by date/shop/type.</p></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[1100px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Date</th>
                <th className="text-left px-4 py-3 font-medium">Shop</th>
                <th className="text-left px-4 py-3 font-medium">Fish Variety (KG @ Rate)</th>
                <th className="text-right px-4 py-3 font-medium">Base</th>
                <th className="text-right px-4 py-3 font-medium">+Arat</th>
                <th className="text-right px-4 py-3 font-medium">Final Total</th>
                <th className="text-left px-4 py-3 font-medium">Payment Breakdown</th>
                <th className="text-right px-4 py-3 font-medium">Due</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sales.map((s: any) => {
                const shop = db.shops.find((sh: any) => sh.id === s.shop_id);
                const items = db.sale_items.filter((i: any) => i.sale_id === s.id);
                const pays = db.payments.filter((p: any) => p.sale_id === s.id);
                const itemLabel = items.map((i: any) => { const f = db.fish_types.find((ft: any) => ft.id === i.fish_type_id); return `${f?.name || "Fish"} ${Number(i.qty_kg)}kg @${Number(i.rate_per_kg)}`; }).join(", ");
                const payLabel = pays.length ? pays.map((p:any)=>`${String(p.method).replace('_',' ')} ${formatPKR(p.amount)}`).join(", ") : (Number(s.amount_due)>0 ? "Udhar / Credit" : "-");
                const base = Number(s.base_amount ?? s.subtotal ?? s.total_amount ?? 0);
                const arat = Number(s.arat_amount ?? 0);
                return (
                  <tr key={s.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 text-slate-700">{s.sale_date}</td>
                    <td className="px-4 py-3 text-slate-700">{shop?.name || "-"}</td>
                    <td className="px-4 py-3 text-slate-700 max-w-[280px] truncate" title={itemLabel}>{itemLabel || "-"}</td>
                    <td className="px-4 py-3 text-right">{formatPKR(base)}</td>
                    <td className="px-4 py-3 text-right text-amber-700">{formatPKR(arat)}</td>
                    <td className="px-4 py-3 text-right font-medium">{formatPKR(s.total_amount)}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-[240px] truncate" title={payLabel}>{payLabel}</td>
                    <td className="px-4 py-3 text-right text-rose-700">{formatPKR(s.amount_due)}</td>
                    <td className="px-4 py-3"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${s.payment_status === "paid" ? "bg-emerald-100 text-emerald-700" : s.payment_status === "partial" ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"}`}>{s.payment_status}</span></td>
                    <td className="px-4 py-3 text-right"><div className="inline-flex items-center justify-end gap-1.5"><button onClick={() => setViewSaleId(s.id)} className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-teal-700">View</button><button onClick={() => openEditSale(s)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700"><Pencil size={13}/>Edit</button></div></td>
                  </tr>
                );
              })}
              {sales.length === 0 && <tr><td colSpan={10} className="px-4 py-10 text-center text-slate-500">No sales found for the selected filters.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {selectedSale && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setViewSaleId(null)}>
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-auto p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                {(() => { const s = loadSettings(); return (
                  <div className="flex items-center gap-2 text-xl font-bold text-slate-900">
                    {s.logoDataUrl ? <img src={s.logoDataUrl} alt={s.businessName} className="w-9 h-9 rounded-full object-cover border border-slate-200" /> : <span className="inline-block w-9 h-9 rounded-full bg-teal-700 text-white text-center leading-9 text-sm font-bold">RF</span>}
                    <span>{s.businessName || "Ray International Fish Trader"}</span>
                  </div>
                ); })()}
                <div className="text-sm text-slate-500">Sale Receipt / Details</div>
              </div>
              <div className="flex gap-2">
                <button onClick={sendSaleWhatsApp} className="no-print inline-flex items-center gap-1 px-3 py-2 border border-green-300 text-green-700 rounded-lg text-sm hover:bg-green-50">Send on WhatsApp</button>
                <button onClick={() => window.print()} className="no-print inline-flex items-center gap-1 px-3 py-2 border rounded-lg text-sm hover:bg-slate-50"><Printer size={14}/>Print</button>
                <button onClick={() => setViewSaleId(null)} className="no-print px-3 py-2 border rounded-lg text-sm hover:bg-slate-50">Close</button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm mb-4">
              <div><span className="text-slate-500">Date:</span> <span className="font-medium">{selectedSale.sale_date}</span></div>
              <div><span className="text-slate-500">Shop:</span> <span className="font-medium">{db.shops.find((s: any) => s.id === selectedSale.shop_id)?.name || "-"}</span></div>
              <div><span className="text-slate-500">Customer:</span> <span className="font-medium">{db.customers.find((c: any) => c.id === selectedSale.customer_id)?.name || "Walk-in"}</span></div>
              <div><span className="text-slate-500">Status:</span> <span className="font-medium capitalize">{selectedSale.payment_status}</span></div>
            </div>
            <table className="w-full text-sm border-t border-b">
              <thead><tr className="text-slate-500"><th className="text-left py-2">Fish</th><th className="text-right py-2">KG</th><th className="text-right py-2">1 KG Rate</th><th className="text-right py-2">Base</th></tr></thead>
              <tbody>
                {selectedItems.map((i: any) => {
                  const fish = db.fish_types.find((f: any) => f.id === i.fish_type_id);
                  return <tr key={i.id} className="border-t"><td className="py-2">{fish?.name || "Fish"}</td><td className="py-2 text-right">{Number(i.qty_kg).toFixed(3)}</td><td className="py-2 text-right">{formatPKR(i.rate_per_kg)}</td><td className="py-2 text-right">{formatPKR(i.line_total)}</td></tr>;
                })}
              </tbody>
            </table>
            <div className="mt-4 space-y-1 text-sm ml-auto max-w-xs">
              <div className="flex justify-between"><span className="text-slate-600">Base Amount (KG × Rate)</span><span>{formatPKR(Number(selectedSale.base_amount ?? selectedSale.subtotal ?? 0))}</span></div>
              <div className="flex justify-between"><span className="text-slate-600">+{Number(selectedSale.arat_percent ?? 0)}% Arat Addition</span><span className="text-amber-700">{formatPKR(Number(selectedSale.arat_amount ?? 0))}</span></div>
              <div className="flex justify-between font-semibold text-base border-t pt-1"><span>Final Total</span><span>{formatPKR(selectedSale.total_amount)}</span></div>
              <div className="flex justify-between"><span className="text-slate-600">Paid</span><span className="text-emerald-700">{formatPKR(selectedSale.amount_paid)}</span></div>
              <div className="flex justify-between"><span className="text-slate-600">Due (Udhar)</span><span className="text-rose-700">{formatPKR(selectedSale.amount_due)}</span></div>
            </div>
            <div className="mt-4 text-xs text-slate-500">
              <div className="font-medium text-slate-600 mb-1">Payments received:</div>
              {selectedPayments.length === 0 ? <div>No cash/bank payment recorded (full udhar or unpaid).</div> : selectedPayments.map((p: any) => <div key={p.id}>{p.payment_date} — {String(p.method).replace("_"," ")} — {formatPKR(p.amount)} {p.reference ? `(${p.reference})` : ""}</div>)}
              <div className="mt-2">Note: Stock deducted by actual sold KG only. Arat is included in billed total/profit.</div>
            </div>
          </div>
        </div>
      )}

      {editSaleId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-3" onClick={(e) => { if (e.target === e.currentTarget) { setEditSaleId(null); setEditErr(""); } }}>
          <div className="bg-white w-full max-w-3xl rounded-xl border border-slate-200 shadow-xl p-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-semibold text-slate-900">Edit Sale</h3>
                <p className="text-xs text-slate-500">Change date, shop, customer, fish/KG/rate, arat or notes. Totals, stock and udhar recalculate; history is kept.</p>
              </div>
              <button onClick={() => { setEditSaleId(null); setEditErr(""); }} className="p-2 rounded hover:bg-slate-100"><X size={18} /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-sm"><span className="block text-slate-600 mb-1">Date</span><input type="date" value={edDate} onChange={e => setEdDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5" /></label>
              <label className="text-sm"><span className="block text-slate-600 mb-1">Shop</span><select value={edShop} onChange={e => setEdShop(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5">{activeShops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <div className="text-sm sm:col-span-2"><span className="block text-slate-600 mb-1">Customer (type to search)</span><CustomerSearch customers={db.customers as any} value={edCustomer} onChange={setEdCustomer} allowWalkIn={true} placeholder="Type name or phone..." /></div>
              <div className="text-sm sm:col-span-2 flex flex-wrap items-center gap-3 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2.5">
                <label className="inline-flex items-center gap-2 text-teal-900 font-medium"><input type="checkbox" checked={edArat} onChange={e => setEdArat(e.target.checked)} /> +Arat</label>
                <input type="number" step="0.1" inputMode="decimal" value={edAratPct} onChange={e => setEdAratPct(Number(e.target.value))} className="w-24 border border-teal-300 rounded-lg px-3 py-2.5 bg-white" />
                <span className="text-teal-800">%</span>
              </div>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-slate-700">Fish Items</span>
                <button type="button" onClick={() => setEdLines((prev) => [...prev, { fish_type_id: fishTypes[0]?.id || "", qty_kg: "", rate_per_kg: String(fishTypes[0]?.default_sell_price ?? "") }])} className="text-sm text-teal-700 hover:underline">+ Add fish</button>
              </div>
              <div className="space-y-2">
                {edLines.map((l, i) => (
                  <div key={l.id || `new_${i}`} className="grid grid-cols-12 gap-2 items-end bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div className="col-span-12 sm:col-span-4">
                      <label className="block text-xs text-slate-500 mb-1">Fish Variety</label>
                      <select value={l.fish_type_id} onChange={e => setEdLine(i, { fish_type_id: e.target.value, rate_per_kg: String(db.fish_types.find((f: any) => f.id === e.target.value)?.default_sell_price ?? l.rate_per_kg) })} className="w-full border border-slate-300 rounded-lg px-2 py-2.5 text-sm bg-white">
                        <option value="">Select</option>
                        {fishTypes.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}
                      </select>
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <label className="block text-xs text-slate-500 mb-1">KG</label>
                      <input type="number" step="0.001" inputMode="decimal" value={l.qty_kg} onChange={e => setEdLine(i, { qty_kg: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2 py-2.5 text-sm bg-white" />
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <label className="block text-xs text-slate-500 mb-1">Rate / KG (Rs.)</label>
                      <input type="number" step="0.01" inputMode="decimal" value={l.rate_per_kg} onChange={e => setEdLine(i, { rate_per_kg: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2 py-2.5 text-sm bg-white" />
                    </div>
                    <div className="col-span-2 sm:col-span-2 text-right">
                      {edLines.length > 1 && <button type="button" onClick={() => setEdLines((prev) => prev.filter((_, idx) => idx !== i))} className="p-2 text-slate-400 hover:text-red-600" title="Remove line"><Trash2 size={16} /></button>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <label className="block text-sm mt-3"><span className="block text-slate-600 mb-1">Notes / Description</span><input value={edNotes} onChange={e => setEdNotes(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2.5" placeholder="Optional note" /></label>
            <div className="mt-3 bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-slate-600">Base Amount</span><span className="font-medium">{formatPKR(edTotals.base)}</span></div>
              <div className="flex justify-between"><span className="text-slate-600">+{edArat ? edAratPct : 0}% Arat</span><span className="text-amber-700">{formatPKR(edTotals.arat)}</span></div>
              <div className="flex justify-between font-semibold text-base border-t pt-1"><span>New Final Total</span><span>{formatPKR(edTotals.total)}</span></div>
            </div>
            {editErr && <div className="mt-3 text-sm text-red-700 bg-red-50 border border-red-100 rounded p-2.5">{editErr}</div>}
            <div className="mt-4 flex items-center justify-end gap-2">
              <button onClick={() => { setEditSaleId(null); setEditErr(""); }} className="px-4 py-2.5 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">Cancel</button>
              <button onClick={saveEditSale} disabled={busy} className="px-4 py-2.5 text-sm bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-medium disabled:opacity-60">{busy ? "Saving..." : "Save Changes"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
