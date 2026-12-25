"use client";
import { useEffect, useMemo, useState } from "react";
import { getMode, loadDb, insertFishType, deleteFishType, insertPurchase, insertStockMovement, insertMalmunde, updateMalmunde } from "@/lib/db";
import { saveDemo, uid, stockForShopFish, combinedStockForFish } from "@/lib/store";
import type { DemoDB } from "@/lib/store";
import { formatPKR, formatKG, todayISO } from "@/lib/format";
import { Plus, RefreshCw, Trash2 } from "lucide-react";

export default function StockPage() {
  const [db, setDb] = useState<DemoDB | null>(null);
  const [showFish, setShowFish] = useState(false);
  const [showPurchase, setShowPurchase] = useState(false);
  const [showMove, setShowMove] = useState(false);
  const [showMalmunde, setShowMalmunde] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const mode = getMode();

  // filters for history / auto summary
  const [fFrom, setFFrom] = useState(todayISO());
  const [fTo, setFTo] = useState(todayISO());
  const [fShop, setFShop] = useState("all");
  const [fType, setFType] = useState("all");

  // fish form
  const [fishName, setFishName] = useState(""); const [buyPrice, setBuyPrice] = useState(""); const [sellPrice, setSellPrice] = useState("");
  // purchase form
  const [pDate, setPDate] = useState(todayISO()); const [pShop, setPShop] = useState(""); const [pFish, setPFish] = useState(""); const [pQty, setPQty] = useState(""); const [pCost, setPCost] = useState(""); const [pNote, setPNote] = useState("");
  // move form
  const [mDate, setMDate] = useState(todayISO()); const [mShop, setMShop] = useState(""); const [mFish, setMFish] = useState(""); const [mType, setMType] = useState("adjustment_remove"); const [mQty, setMQty] = useState(""); const [mNote, setMNote] = useState("");
  // malmunde form
  const [mmDate, setMmDate] = useState(todayISO()); const [mmShop, setMmShop] = useState(""); const [mmFish, setMmFish] = useState(""); const [mmSize, setMmSize] = useState(""); const [mmQty, setMmQty] = useState(""); const [mmRate, setMmRate] = useState(""); const [mmNote, setMmNote] = useState("");

  async function refresh(){ setLoading(true); try { setDb(await loadDb()); setErr(""); } catch(e:any){ setErr(e?.message||"Failed to load"); } finally { setLoading(false); } }
  useEffect(() => { refresh(); }, []);
  function persist(next: DemoDB) { setDb({ ...next }); saveDemo(next); }

  const activeShops = useMemo(() => db?.shops.filter((s: any) => s.status === "active") || [], [db]);
  const fishTypes = useMemo(() => db?.fish_types || [], [db]);

  // Auto-calculated daily stock summary from Register/Sales + Malmunde entries (no restrictions)
  const autoSummary = useMemo(() => {
    if (!db) return [] as any[];
    const from = fFrom || "0000-00-00";
    const to = fTo || "9999-99-99";
    const rows = fishTypes.map((ft: any) => {
      const soldKg = (db.sales || [])
        .filter((s: any) => s.sale_date >= from && s.sale_date <= to && (fShop === "all" || s.shop_id === fShop))
        .flatMap((s: any) => (db.sale_items || []).filter((it: any) => it.sale_id === s.id && it.fish_type_id === ft.id))
        .reduce((a: number, it: any) => a + Number(it.qty_kg || 0), 0);
      const malmundeKg = (db.malmunde_entries || [])
        .filter((m: any) => { const d = (m.entry_date || (m.entry_date || m.date) || ""); return d >= from && d <= to && (fShop === "all" || m.shop_id === fShop) && m.fish_type_id === ft.id; })
        .reduce((a: number, m: any) => a + Number(m.qty_kg || 0), 0);
      const totalUnloaded = soldKg + malmundeKg;
      return { id: ft.id, name: ft.name, soldKg, malmundeKg, totalUnloaded };
    }).filter((r: any) => fType === "all" ? true : r.id === fType);
    return rows;
  }, [db, fishTypes, fFrom, fTo, fShop, fType]);

  const autoTotals = useMemo(() => autoSummary.reduce((acc, r: any) => ({
    soldKg: acc.soldKg + r.soldKg,
    malmundeKg: acc.malmundeKg + r.malmundeKg,
    totalUnloaded: acc.totalUnloaded + r.totalUnloaded,
  }), { soldKg: 0, malmundeKg: 0, totalUnloaded: 0 }), [autoSummary]);

  async function addFishType(e: React.FormEvent) {
    e.preventDefault(); if (!db) return; setErr(""); setMsg("");
    if (!fishName.trim()) return setErr("Fish name is required.");
    setBusy(true);
    try {
      const row = { id: uid(), name: fishName.trim(), default_purchase_price: Number(buyPrice) || 0, default_sell_price: Number(sellPrice) || 0, is_active: true };
      if (mode === "supabase") { await insertFishType(row); await refresh(); }
      else { const next = { ...db }; next.fish_types.push(row as any); persist(next); }
      setShowFish(false); setFishName(""); setBuyPrice(""); setSellPrice("");
      setMsg("Fish type added.");
    } catch(e:any){ setErr(e?.message||"Failed"); } finally { setBusy(false); }
  }

  async function removeFishType(f: any) {
    if (!db) return;
    if (!confirm(`DELETE fish type "${f.name}"?\n\nThis removes only the fish variety from the list. Existing sales, register, stock and malmunde history will be kept. This cannot be undone.`)) return;
    setBusy(true); setErr(""); setMsg("");
    try {
      if (mode === "supabase") {
        await deleteFishType(f.id);
        await refresh();
      } else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        const refs: [string, string, string][] = [
          ["sale_items", "fish_type_id", "sale items"],
          ["purchases", "fish_type_id", "purchases"],
          ["stock_movements", "fish_type_id", "stock movements"],
          ["malmunde_entries", "fish_type_id", "malmunde entries"],
          ["beopari_entries", "fish_type_id", "beopari entries"],
        ];
        for (const [key, col, label] of refs) {
          const rows = (next as any)[key] || [];
          if (rows.some((r: any) => r[col] === f.id)) {
            throw new Error(`Cannot delete "${f.name}" because it is used in ${label}. Remove those records first, or keep this fish type.`);
          }
        }
        next.fish_types = next.fish_types.filter((x: any) => x.id !== f.id);
        persist(next);
      }
      if (fType === f.id) setFType("all");
      if (pFish === f.id) setPFish("");
      if (mFish === f.id) setMFish("");
      if (mmFish === f.id) setMmFish("");
      setMsg(`Fish type "${f.name}" deleted.`);
    } catch(e:any){ setErr(e?.message||"Could not delete fish type."); }
    finally { setBusy(false); }
  }

  async function addPurchase(e: React.FormEvent) {
    e.preventDefault(); if (!db) return; setErr(""); setMsg("");
    const qty = Number(pQty); const cost = Number(pCost);
    if (!pDate || !pShop || !pFish) return setErr("Date, shop and fish type are required.");
    if (!(qty > 0)) return setErr("Quantity must be greater than 0.");
    if (cost < 0) return setErr("Cost cannot be negative.");
    setBusy(true);
    try {
      const purchase = { id: uid(), shop_id: pShop, fish_type_id: pFish, purchase_date: pDate, qty_kg: qty, price_per_kg: cost, total_cost: qty * cost, supplier_name: pNote || null, notes: pNote || null };
      const move = { id: uid(), shop_id: pShop, fish_type_id: pFish, movement_type: "purchase", qty_kg: qty, unit_cost: cost || 0, movement_date: pDate, related_sale_id: null, related_purchase_id: purchase.id, transfer_ref: null, related_shop_id: null, notes: pNote || null };
      if (mode === "supabase") { await insertPurchase(purchase); await insertStockMovement(move); await refresh(); }
      else { const next = { ...db }; next.purchases.push({ ...purchase, created_at: new Date().toISOString() } as any); next.stock_movements.push({ ...move, created_at: new Date().toISOString() } as any); persist(next); }
      setShowPurchase(false); setPQty(""); setPCost(""); setPNote("");
      setMsg("Stock-in recorded (optional). Sales are never blocked by stock.");
    } catch(e:any){ setErr(e?.message||"Failed"); } finally { setBusy(false); }
  }

  async function addMovement(e: React.FormEvent) {
    e.preventDefault(); if (!db) return; setErr(""); setMsg("");
    const qty = Number(mQty);
    if (!mDate || !mShop || !mFish) return setErr("Date, shop and fish type are required.");
    if (!(qty > 0)) return setErr("Quantity must be greater than 0.");
    // No stock restriction/block. Movement is recorded for reference.
    setBusy(true);
    try {
      const row = { id: uid(), shop_id: mShop, fish_type_id: mFish, movement_type: mType, qty_kg: qty, unit_cost: 0, movement_date: mDate, related_sale_id: null, related_purchase_id: null, transfer_ref: null, related_shop_id: null, notes: mNote || null };
      if (mode === "supabase") { await insertStockMovement(row); await refresh(); }
      else { const next = { ...db }; next.stock_movements.push({ ...row, created_at: new Date().toISOString() } as any); persist(next); }
      setShowMove(false); setMQty(""); setMNote("");
      setMsg("Stock movement recorded.");
    } catch(e:any){ setErr(e?.message||"Failed"); } finally { setBusy(false); }
  }

  async function addMalmunde(e: React.FormEvent) {
    e.preventDefault(); if (!db) return; setErr(""); setMsg("");
    const qty = Number(mmQty);
    const rate = Number(mmRate) || 0;
    if (!mmDate || !mmShop || !mmFish) return setErr("Date, shop and fish type are required.");
    if (!(qty > 0)) return setErr("Malmunde quantity must be greater than 0.");
    // No stock restriction: Malmunde can be recorded freely.
    setBusy(true);
    try {
      const row: any = { id: uid(), shop_id: mmShop, fish_type_id: mmFish, entry_date: mmDate, size_label: mmSize || null, qty_kg: qty, rate_per_kg: rate, estimated_value: qty * rate, status: "on_hand", notes: mmNote || null };
      if (mode === "supabase") { await insertMalmunde(row); await refresh(); }
      else { const next = { ...db }; next.malmunde_entries = next.malmunde_entries || []; next.malmunde_entries.push({ ...row, created_at: new Date().toISOString() } as any); persist(next); }
      setShowMalmunde(false); setMmQty(""); setMmRate(""); setMmNote(""); setMmSize("");
      setMsg("Malmunde recorded (separate from sold stock).");
    } catch(e:any){ setErr(e?.message||"Failed"); } finally { setBusy(false); }
  }

  async function markMalmundeSold(id: string) {
    if (!db) return;
    setBusy(true); setErr("");
    try {
      if (mode === "supabase") { await updateMalmunde(id, { status: "sold_next_day" }); await refresh(); }
      else { const next = { ...db }; const row = (next.malmunde_entries || []).find((m: any) => m.id === id); if (row) row.status = "sold_next_day"; persist(next); }
    } catch(e:any){ setErr(e?.message||"Failed"); } finally { setBusy(false); }
  }

  const filteredMovements = useMemo(() => {
    if (!db) return [];
    return db.stock_movements.filter((m: any) => {
      if (fFrom && m.movement_date < fFrom) return false;
      if (fTo && m.movement_date > fTo) return false;
      if (fShop !== "all" && m.shop_id !== fShop) return false;
      if (fType !== "all" && m.fish_type_id !== fType) return false;
      return true;
    }).slice().sort((a: any, b: any) => (b.movement_date + b.created_at).localeCompare(a.movement_date + a.created_at));
  }, [db, fFrom, fTo, fShop, fType]);

  const filteredMalmunde = useMemo(() => {
    if (!db) return [];
    return (db.malmunde_entries || []).filter((m: any) => {
      const d = m.entry_date || (m.entry_date || m.date) || "";
      if (fFrom && d < fFrom) return false;
      if (fTo && d > fTo) return false;
      if (fShop !== "all" && m.shop_id !== fShop) return false;
      if (fType !== "all" && m.fish_type_id !== fType) return false;
      return true;
    }).slice().sort((a: any, b: any) => ((b.entry_date||b.date||"") + (b.created_at||"")).localeCompare((a.entry_date||a.date||"") + (a.created_at||"")));
  }, [db, fFrom, fTo, fShop, fType]);

  if (!db) return <div className="text-slate-500">Loading...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Fish Stock / Maal</h1>
          <p className="text-sm text-slate-500">Auto-calculated daily unloaded/sold/malmunde summary. Manual Stock-In is optional. {mode==='supabase'?<span className="text-emerald-700">Synced via Supabase.</span>:<span className="text-amber-700">Demo/local mode.</span>}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={refresh} className="bg-white border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg text-sm flex items-center gap-2"><RefreshCw size={16} className={loading?'animate-spin':''}/>Refresh</button>
          <button onClick={() => { setShowFish(v => !v); setShowPurchase(false); setShowMove(false); setShowMalmunde(false); setMsg(""); }} className="bg-white border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg text-sm flex items-center gap-2"><Plus size={16} /> Add Fish Type</button>
          <button onClick={() => { setShowPurchase(v => !v); setShowFish(false); setShowMove(false); setShowMalmunde(false); setMsg(""); }} className="bg-teal-700 hover:bg-teal-800 text-white px-3 py-2 rounded-lg text-sm flex items-center gap-2"><Plus size={16} /> Stock In (Optional)</button>
          <button onClick={() => { setShowMove(v => !v); setShowFish(false); setShowPurchase(false); setShowMalmunde(false); setMsg(""); }} className="bg-white border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg text-sm">Adjustment</button>
          <button onClick={() => { setShowMalmunde(v => !v); setShowFish(false); setShowPurchase(false); setShowMove(false); setMsg(""); }} className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-2 rounded-lg text-sm">Record Malmunde</button>
        </div>
      </div>
      {err && <div className="bg-red-50 text-red-700 border border-red-200 rounded-lg p-3 text-sm">{err}</div>}
      {msg && <div className="bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg p-3 text-sm">{msg}</div>}

      {showFish && (
        <form onSubmit={addFishType} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-3">
          <h2 className="sm:col-span-4 font-semibold text-slate-800">Add Fish Type</h2>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Fish Name</label><input value={fishName} onChange={e => setFishName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="e.g. Rohu" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Default Buy Price / KG</label><input type="number" min="0" value={buyPrice} onChange={e => setBuyPrice(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Default Sell Price / KG</label><input type="number" min="0" value={sellPrice} onChange={e => setSellPrice(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div className="flex items-end gap-2"><button type="submit" disabled={busy} className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?"Saving...":"Save"}</button><button type="button" onClick={() => setShowFish(false)} className="px-3 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
        </form>
      )}

      {showPurchase && (
        <form onSubmit={addPurchase} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-3">
          <h2 className="sm:col-span-3 font-semibold text-slate-800">Stock In / Purchase (optional)</h2>
          <p className="sm:col-span-3 text-xs text-slate-500 -mt-1">Optional reference only. You can sell in Sales/Register without adding Stock-In.</p>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Date</label><input type="date" value={pDate} onChange={e => setPDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Shop</label><select value={pShop} onChange={e => setPShop(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="">Select shop</option>{activeShops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Fish Type</label><select value={pFish} onChange={e => setPFish(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="">Select fish</option>{fishTypes.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Quantity (KG)</label><input type="number" step="0.001" min="0" value={pQty} onChange={e => setPQty(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Buy Price / KG (Rs.)</label><input type="number" min="0" value={pCost} onChange={e => setPCost(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Note</label><input value={pNote} onChange={e => setPNote(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Supplier / remarks" /></div>
          <div className="sm:col-span-3 flex gap-2"><button type="submit" disabled={busy} className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?"Saving...":"Save Stock In"}</button><button type="button" onClick={() => setShowPurchase(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
        </form>
      )}

      {showMove && (
        <form onSubmit={addMovement} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-3">
          <h2 className="sm:col-span-3 font-semibold text-slate-800">Manual Stock Adjustment (optional)</h2>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Date</label><input type="date" value={mDate} onChange={e => setMDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Shop</label><select value={mShop} onChange={e => setMShop(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="">Select shop</option>{activeShops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Fish Type</label><select value={mFish} onChange={e => setMFish(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="">Select fish</option>{fishTypes.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Type</label><select value={mType} onChange={e => setMType(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="adjustment_remove">Adjustment (remove)</option><option value="adjustment_add">Adjustment (add)</option><option value="wastage">Wastage / Loss</option></select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Quantity (KG)</label><input type="number" step="0.001" min="0" value={mQty} onChange={e => setMQty(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Note</label><input value={mNote} onChange={e => setMNote(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div className="sm:col-span-3 flex gap-2"><button type="submit" disabled={busy} className="bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?"Saving...":"Save Movement"}</button><button type="button" onClick={() => setShowMove(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
        </form>
      )}

      {showMalmunde && (
        <form onSubmit={addMalmunde} className="bg-amber-50 border border-amber-200 rounded-xl p-4 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-3">
          <h2 className="sm:col-span-3 font-semibold text-amber-900">Record Malmunde / Leftover Stock</h2>
          <p className="sm:col-span-3 text-xs text-amber-800 -mt-1">Malmunde is leftover fish (not sold, not wasted). It does NOT reduce sold stock and is not double-counted.</p>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Date</label><input type="date" value={mmDate} onChange={e => setMmDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Shop</label><select value={mmShop} onChange={e => setMmShop(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="">Select shop</option>{activeShops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Fish Type</label><select value={mmFish} onChange={e => { setMmFish(e.target.value); const ft = fishTypes.find((f: any) => f.id === e.target.value); if (ft && !mmRate) setMmRate(String(ft.default_sell_price || "")); }} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="">Select fish</option>{fishTypes.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Size (optional)</label><input value={mmSize} onChange={e => setMmSize(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="e.g. 2-3 kg" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Malmunde Qty (KG)</label><input type="number" step="0.001" min="0" value={mmQty} onChange={e => setMmQty(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1">Est. Rate / KG (Rs.)</label><input type="number" min="0" value={mmRate} onChange={e => setMmRate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div className="sm:col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Note</label><input value={mmNote} onChange={e => setMmNote(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="e.g. left from morning load" /></div>
          <div className="flex items-end text-sm text-amber-900 font-medium">Est. Value: {formatPKR((Number(mmQty) || 0) * (Number(mmRate) || 0))}</div>
          <div className="sm:col-span-3 flex gap-2"><button type="submit" disabled={busy} className="bg-amber-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?"Saving...":"Save Malmunde"}</button><button type="button" onClick={() => setShowMalmunde(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
        </form>
      )}

      {/* Auto summary filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="flex flex-wrap gap-3 items-end">
          <div><label className="block text-xs text-slate-500 mb-1">From</label><input type="date" value={fFrom} onChange={e => setFFrom(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-xs text-slate-500 mb-1">To</label><input type="date" value={fTo} onChange={e => setFTo(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-xs text-slate-500 mb-1">Shop</label><select value={fShop} onChange={e => setFShop(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="all">All Shops</option>{db.shops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div><label className="block text-xs text-slate-500 mb-1">Fish</label><select value={fType} onChange={e => setFType(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="all">All Fish</option>{fishTypes.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
          <div className="text-xs text-slate-500 pb-2">Auto summary uses Register/Sales + Malmunde entries for the selected date/shop.</div>
        </div>
      </div>

      {/* Auto-calculated daily summary (main requested feature) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="font-semibold text-slate-800">Daily Fish Summary (Auto-Calculated)</h2>
          <p className="text-xs text-slate-500">Total Unloaded Maal (Auto) = Sold KG + Malmunde KG. No stock restriction is applied.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">Fish</th>
                <th className="text-right px-4 py-2.5 font-medium">Sold KG</th>
                <th className="text-right px-4 py-2.5 font-medium">Malmunde KG</th>
                <th className="text-right px-4 py-2.5 font-medium">Total Unloaded Maal (Auto)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {autoSummary.map((r: any) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-800">{r.name}</td>
                  <td className="px-4 py-2.5 text-right">{formatKG(r.soldKg)}</td>
                  <td className="px-4 py-2.5 text-right text-amber-700">{formatKG(r.malmundeKg)}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-teal-800">{formatKG(r.totalUnloaded)}</td>
                </tr>
              ))}
              {autoSummary.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">No fish types.</td></tr>}
            </tbody>
            <tfoot className="bg-slate-50 border-t border-slate-200">
              <tr>
                <td className="px-4 py-2.5 font-semibold text-slate-700">Total</td>
                <td className="px-4 py-2.5 text-right font-semibold">{formatKG(autoTotals.soldKg)}</td>
                <td className="px-4 py-2.5 text-right font-semibold text-amber-700">{formatKG(autoTotals.malmundeKg)}</td>
                <td className="px-4 py-2.5 text-right font-bold text-teal-800">{formatKG(autoTotals.totalUnloaded)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Optional manual stock reference (kept, not required) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="font-semibold text-slate-800">Manual Stock Ledger (Optional Reference)</h2>
          <p className="text-xs text-slate-500">This is optional manual tracking. Selling is never blocked by these numbers.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">Fish</th>
                <th className="text-right px-4 py-2.5 font-medium">Manual Combined Stock</th>
                {activeShops.map((s: any) => <th key={s.id} className="text-right px-4 py-2.5 font-medium">{s.name}</th>)}
                <th className="text-right px-4 py-2.5 font-medium">Malmunde (On Hand)</th>
                <th className="text-right px-4 py-2.5 font-medium">Malmunde Est. Value</th>
                <th className="text-right px-4 py-2.5 font-medium whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fishTypes.map((f: any) => {
                const mmRows = (db.malmunde_entries || []).filter((m: any) => (m.status || "on_hand") === "on_hand" && m.fish_type_id === f.id && (fShop === "all" || m.shop_id === fShop));
                const mm = mmRows.reduce((a: number, m: any) => a + Number(m.qty_kg || 0), 0);
                const mmVal = mmRows.reduce((a: number, m: any) => a + Number((m.estimated_value ?? m.est_value ?? 0) || 0), 0);
                return (
                  <tr key={f.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-800">{f.name}<div className="text-[11px] text-slate-400 font-normal">Buy {formatPKR(f.default_purchase_price)} / Sell {formatPKR(f.default_sell_price)}</div></td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-800">{formatKG(combinedStockForFish(db, f.id))}</td>
                    {activeShops.map((s: any) => {
                      const q = stockForShopFish(db, s.id, f.id);
                      return <td key={s.id} className={`px-4 py-2.5 text-right ${q < 0 ? "text-rose-600" : "text-slate-600"}`}>{formatKG(q)}</td>;
                    })}
                    <td className="px-4 py-2.5 text-right text-amber-700 font-medium">{formatKG(mm)}</td>
                    <td className="px-4 py-2.5 text-right text-amber-700">{formatPKR(mmVal)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button disabled={busy} onClick={() => removeFishType(f)} title={`Delete ${f.name}`} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-medium disabled:opacity-50"><Trash2 size={13} />Delete</button>
                    </td>
                  </tr>
                );
              })}
              {fishTypes.length === 0 && <tr><td colSpan={5 + activeShops.length} className="px-4 py-8 text-center text-slate-400">No fish types yet. Add one to begin.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Malmunde history */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="font-semibold text-slate-800">Malmunde / Leftover History</h2>
          <p className="text-xs text-slate-500">Leftover fish kept for next day/sale. Mark as sold next day when it is sold.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">Date</th>
                <th className="text-left px-4 py-2.5 font-medium">Shop</th>
                <th className="text-left px-4 py-2.5 font-medium">Fish</th>
                <th className="text-left px-4 py-2.5 font-medium">Size</th>
                <th className="text-right px-4 py-2.5 font-medium">Qty</th>
                <th className="text-right px-4 py-2.5 font-medium">Est. Value</th>
                <th className="text-left px-4 py-2.5 font-medium">Status</th>
                <th className="text-left px-4 py-2.5 font-medium">Note</th>
                <th className="text-right px-4 py-2.5 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMalmunde.map((m: any) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 text-slate-600">{(m.entry_date || m.date)}</td>
                  <td className="px-4 py-2.5">{db.shops.find((s: any) => s.id === m.shop_id)?.name}</td>
                  <td className="px-4 py-2.5">{db.fish_types.find((f: any) => f.id === m.fish_type_id)?.name}</td>
                  <td className="px-4 py-2.5 text-slate-500">{m.size_label || "-"}</td>
                  <td className="px-4 py-2.5 text-right font-medium">{formatKG(m.qty_kg)}</td>
                  <td className="px-4 py-2.5 text-right">{formatPKR((m.estimated_value ?? m.est_value ?? 0) || 0)}</td>
                  <td className="px-4 py-2.5"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${m.status === "sold_next_day" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{m.status === "sold_next_day" ? "Sold next day" : "On hand"}</span></td>
                  <td className="px-4 py-2.5 text-slate-500">{m.note || "-"}</td>
                  <td className="px-4 py-2.5 text-right">{m.status !== "sold_next_day" && <button onClick={() => markMalmundeSold(m.id)} className="text-xs px-2 py-1 rounded border border-emerald-200 text-emerald-700 hover:bg-emerald-50">Mark sold</button>}</td>
                </tr>
              ))}
              {filteredMalmunde.length === 0 && <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-400">No malmunde entries for selected filters.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Movement history */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200"><h2 className="font-semibold text-slate-800">Stock Movement History (Manual)</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">Date</th>
                <th className="text-left px-4 py-2.5 font-medium">Shop</th>
                <th className="text-left px-4 py-2.5 font-medium">Fish</th>
                <th className="text-left px-4 py-2.5 font-medium">Type</th>
                <th className="text-right px-4 py-2.5 font-medium">Qty (KG)</th>
                <th className="text-right px-4 py-2.5 font-medium">Buy/KG</th>
                <th className="text-left px-4 py-2.5 font-medium">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMovements.map((m: any) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 text-slate-600">{m.movement_date}</td>
                  <td className="px-4 py-2.5">{db.shops.find((s: any) => s.id === m.shop_id)?.name}</td>
                  <td className="px-4 py-2.5">{db.fish_types.find((f: any) => f.id === m.fish_type_id)?.name}</td>
                  <td className="px-4 py-2.5"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${m.movement_type === "purchase" ? "bg-emerald-50 text-emerald-700" : m.movement_type === "sale_deduction" ? "bg-blue-50 text-blue-700" : m.movement_type === "wastage" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-700"}`}>{m.movement_type.replace(/_/g, " ")}</span></td>
                  <td className="px-4 py-2.5 text-right font-medium">{formatKG(m.qty_kg)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-500">{m.unit_cost ? formatPKR(m.unit_cost) : "-"}</td>
                  <td className="px-4 py-2.5 text-slate-500">{m.note || "-"}</td>
                </tr>
              ))}
              {filteredMovements.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No stock movements found for selected filters.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
