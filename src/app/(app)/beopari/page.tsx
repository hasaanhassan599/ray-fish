"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getMode, loadDb, insertBeopariSupplier, insertBeopariEntry } from "@/lib/db";
import { saveDemo, uid, beopariBalance, totalBeopariPayable } from "@/lib/store";
import type { DemoDB } from "@/lib/store";
import { formatPKR, formatKG, todayISO } from "@/lib/format";
import { Plus, X, History, RefreshCw } from "lucide-react";

type Tab = "maal" | "payment";

export default function BeopariPage() {
  const [db, setDb] = useState<DemoDB | null>(null);
  const [err, setErr] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showEntry, setShowEntry] = useState(false);
  const [entryTab, setEntryTab] = useState<Tab>("maal");
  const [selected, setSelected] = useState<string | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const mode = getMode();

  const refresh = useCallback(async (initial = false) => {
    setLoading(true);
    try {
      const d = await loadDb();
      setDb(d);
      if (initial) {
        const s = d.shops.find((x: any) => x.status === "active")?.id || "";
        setMShop(s); setPShop(s);
        setMBeopari(d.beopari_suppliers[0]?.id || "");
        setPBeopari(d.beopari_suppliers[0]?.id || "");
        setSelected((prev) => prev || d.beopari_suppliers[0]?.id || null);
      }
      setErr("");
    } catch (e: any) { setErr(e?.message || "Failed to load"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(true); }, [refresh]);

  // supplier form
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [city, setCity] = useState(""); const [notes, setNotes] = useState("");

  // maal form
  const [mDate, setMDate] = useState(todayISO()); const [mShop, setMShop] = useState(""); const [mBeopari, setMBeopari] = useState("");
  const [mFish, setMFish] = useState(""); const [mPeti, setMPeti] = useState(""); const [mKg, setMKg] = useState(""); const [mRate, setMRate] = useState(""); const [mNotes, setMNotes] = useState("");
  // payment form
  const [pDate, setPDate] = useState(todayISO()); const [pShop, setPShop] = useState(""); const [pBeopari, setPBeopari] = useState("");
  const [pAmount, setPAmount] = useState(""); const [pMethod, setPMethod] = useState("cash"); const [pNotes, setPNotes] = useState("");

  function persist(next: DemoDB) { setDb({ ...next }); saveDemo(next); }

  const activeShops = useMemo(() => db?.shops.filter((s: any) => s.status === "active") || [], [db]);
  const fishTypes = useMemo(() => db?.fish_types.filter((f: any) => f.is_active) || [], [db]);

  async function addSupplier(e: React.FormEvent) {
    e.preventDefault(); if (!db) return; setErr("");
    if (!name.trim()) return setErr("Beopari / supplier name is required.");
    setBusy(true);
    try {
      const row:any = { id: uid(), name: name.trim(), phone: phone.trim() || null, city: city.trim() || null, notes: notes.trim() || null, is_active: true };
      if (mode === "supabase") { await insertBeopariSupplier(row); await refresh(); }
      else { const next = { ...db }; next.beopari_suppliers.push({ ...row, created_at: new Date().toISOString() } as any); persist(next); }
      setShowAdd(false); setName(""); setPhone(""); setCity(""); setNotes("");
    } catch(e:any){ setErr(e?.message||"Failed"); } finally { setBusy(false); }
  }

  function openEntry(tab: Tab, beopariId?: string) {
    if (!db) return; setErr(""); setEntryTab(tab);
    const b = beopariId || selected || db.beopari_suppliers[0]?.id || "";
    const s = db.shops.find((x: any) => x.status === "active")?.id || "";
    setMDate(todayISO()); setMShop(s); setMBeopari(b); setMFish(db.fish_types[0]?.id || ""); setMPeti(""); setMKg(""); setMRate(String(db.fish_types[0]?.default_purchase_price ?? "")); setMNotes("");
    setPDate(todayISO()); setPShop(s); setPBeopari(b); setPAmount(""); setPMethod("cash"); setPNotes("");
    setShowEntry(true);
  }

  async function saveMaal(e: React.FormEvent) {
    e.preventDefault(); if (!db) return; setErr("");
    if (!mBeopari) return setErr("Select a Beopari / supplier.");
    if (!mShop) return setErr("Select a shop.");
    if (!mFish) return setErr("Select fish variety.");
    const kg = Number(mKg); const rate = Number(mRate); const peti = Number(mPeti) || 0;
    if (!(kg > 0)) return setErr("Total KG must be greater than 0.");
    if (rate < 0) return setErr("Rate cannot be negative.");
    setBusy(true);
    try {
      const row:any = { id: uid(), entry_type: "maal", beopari_id: mBeopari, shop_id: mShop, fish_type_id: mFish, date: mDate, peti_count: peti, qty_kg: kg, rate_per_kg: rate, total_amount: kg * rate, amount: kg * rate, notes: mNotes || null, payment_method: null };
      if (mode === "supabase") { await insertBeopariEntry(row); await refresh(); }
      else { const next = { ...db }; next.beopari_entries.push({ ...row, created_at: new Date().toISOString() } as any); persist(next); }
      setShowEntry(false); setSelected(mBeopari);
    } catch(e:any){ setErr(e?.message||"Failed (run migration 005 for Supabase beopari tables)"); } finally { setBusy(false); }
  }

  async function savePayment(e: React.FormEvent) {
    e.preventDefault(); if (!db) return; setErr("");
    if (!pBeopari) return setErr("Select a Beopari / supplier.");
    if (!pShop) return setErr("Select a shop.");
    const amt = Number(pAmount);
    if (!(amt > 0)) return setErr("Amount paid must be greater than 0.");
    const bal = beopariBalance(db, pBeopari).balance;
    if (amt > bal + 0.01) return setErr(`Amount is more than remaining payable (${formatPKR(bal)}).`);
    setBusy(true);
    try {
      const row:any = { id: uid(), entry_type: "payment", beopari_id: pBeopari, shop_id: pShop, fish_type_id: null, date: pDate, peti_count: 0, qty_kg: 0, rate_per_kg: 0, total_amount: 0, amount: amt, payment_method: pMethod, notes: pNotes || null };
      if (mode === "supabase") { await insertBeopariEntry(row); await refresh(); }
      else { const next = { ...db }; next.beopari_entries.push({ ...row, created_at: new Date().toISOString() } as any); persist(next); }
      setShowEntry(false); setSelected(pBeopari);
    } catch(e:any){ setErr(e?.message||"Failed (run migration 005 for Supabase beopari tables)"); } finally { setBusy(false); }
  }

  const rows = useMemo(() => {
    if (!db) return [] as any[];
    return (db.beopari_suppliers || []).map((b: any) => ({ ...b, ...beopariBalance(db, b.id) }));
  }, [db]);

  const ledger = useMemo(() => {
    if (!db || !selected) return [] as any[];
    const entries = (db.beopari_entries || []).filter((e: any) => e.beopari_id === selected)
      .sort((a: any, b: any) => ((a.date || "") + (a.created_at || "") + a.id).localeCompare((b.date || "") + (b.created_at || "") + b.id));
    let running = 0;
    return entries.map((e: any) => {
      const debit = e.entry_type === "maal" ? Number(e.total_amount || 0) : 0; // payable increased
      const credit = e.entry_type === "payment" ? Number(e.amount || 0) : 0; // paid
      running = running + debit - credit;
      return { ...e, debit, credit, balance: running };
    }).filter((e: any) => (!from || e.date >= from) && (!to || e.date <= to));
  }, [db, selected, from, to]);

  if (!db) return <div>Loading...</div>;
  const selectedB = selected ? (db.beopari_suppliers || []).find((b: any) => b.id === selected) : null;
  const totals = {
    purchased: rows.reduce((a: number, r: any) => a + Number(r.purchased || 0), 0),
    paid: rows.reduce((a: number, r: any) => a + Number(r.paid || 0), 0),
    balance: rows.reduce((a: number, r: any) => a + Number(r.balance || 0), 0),
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Beopari / Supplier Khata</h1>
          <p className="text-sm text-slate-500">Separate supplier/mandi ledger. Completely independent from Customer Udhar. {mode==='supabase'?<span className="text-emerald-700">Synced via Supabase (requires migration 005).</span>:<span className="text-amber-700">Demo/local mode.</span>}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => refresh()} className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 px-4 py-2.5 rounded-lg text-sm"><RefreshCw size={16} className={loading?'animate-spin':''}/>Refresh</button>
          <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 px-4 py-2.5 rounded-lg text-sm font-medium"><Plus size={18} />Add Beopari</button>
          <button onClick={() => openEntry("maal")} className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 rounded-lg text-sm font-medium"><Plus size={18} />Maal / Payment Entry</button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5"><div className="text-sm text-slate-600 font-medium">Total Purchased (Maal)</div><div className="text-2xl font-bold text-slate-900 mt-1">{formatPKR(totals.purchased)}</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-5"><div className="text-sm text-slate-600 font-medium">Total Paid</div><div className="text-2xl font-bold text-emerald-700 mt-1">{formatPKR(totals.paid)}</div></div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5"><div className="text-sm text-amber-800 font-medium">Total Remaining Payable</div><div className="text-2xl font-bold text-amber-900 mt-1">{formatPKR(totals.balance || totalBeopariPayable(db))}</div></div>
      </div>

      {err && <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded p-2.5">{err}</div>}

      {showAdd && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex justify-between mb-3"><h2 className="font-semibold">Add Beopari / Fisherman / Mandi Supplier</h2><button onClick={() => setShowAdd(false)}><X size={18} className="text-slate-400" /></button></div>
          <form onSubmit={addSupplier} className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Name *</label><input value={name} onChange={e => setName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone (optional)</label><input value={phone} onChange={e => setPhone(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="03xx..." /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">City / Mandi</label><input value={city} onChange={e => setCity(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Notes</label><input value={notes} onChange={e => setNotes(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
            <div className="sm:col-span-4 flex gap-2"><button type="submit" disabled={busy} className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?"Saving...":"Save Beopari"}</button><button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
          </form>
        </div>
      )}

      {showEntry && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex justify-between mb-3"><h2 className="font-semibold">Beopari Entry</h2><button onClick={() => setShowEntry(false)}><X size={18} className="text-slate-400" /></button></div>
          <div className="flex gap-2 mb-4">
            <button onClick={() => setEntryTab("maal")} className={`px-3 py-2 rounded-lg text-sm border ${entryTab === 'maal' ? 'bg-teal-700 text-white border-teal-700' : 'border-slate-300'}`}>Maal / Chalan Received</button>
            <button onClick={() => setEntryTab("payment")} className={`px-3 py-2 rounded-lg text-sm border ${entryTab === 'payment' ? 'bg-teal-700 text-white border-teal-700' : 'border-slate-300'}`}>Payment Made to Beopari</button>
          </div>
          {entryTab === "maal" ? (
            <form onSubmit={saveMaal} className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Date *</label><input type="date" value={mDate} onChange={e => setMDate(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Shop *</label><select value={mShop} onChange={e => setMShop(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select</option>{activeShops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Beopari / Supplier *</label><select value={mBeopari} onChange={e => setMBeopari(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select</option>{(db.beopari_suppliers || []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Fish Variety *</label><select value={mFish} onChange={e => { setMFish(e.target.value); const ft = db.fish_types.find((f: any) => f.id === e.target.value); if (ft) setMRate(String(ft.default_purchase_price || "")); }} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select</option>{fishTypes.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Peti / Crate Count</label><input type="number" step="1" min="0" value={mPeti} onChange={e => setMPeti(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Total KG *</label><input type="number" step="0.001" min="0" value={mKg} onChange={e => setMKg(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Rate per KG (Rs.) *</label><input type="number" step="0.01" min="0" value={mRate} onChange={e => setMRate(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Total Payable</label><div className="w-full border rounded-lg px-3 py-2 text-sm bg-slate-50 font-medium">{formatPKR((Number(mKg) || 0) * (Number(mRate) || 0))}</div></div>
              <div className="sm:col-span-3 lg:col-span-4"><label className="block text-sm font-medium text-slate-700 mb-1">Notes</label><input value={mNotes} onChange={e => setMNotes(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="chalan no / details" /></div>
              <div className="sm:col-span-3 lg:col-span-4 flex gap-2"><button type="submit" disabled={busy} className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?"Saving...":"Save Maal / Chalan"}</button></div>
            </form>
          ) : (
            <form onSubmit={savePayment} className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Date *</label><input type="date" value={pDate} onChange={e => setPDate(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Shop *</label><select value={pShop} onChange={e => setPShop(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select</option>{activeShops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Beopari / Supplier *</label><select value={pBeopari} onChange={e => setPBeopari(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select</option>{(db.beopari_suppliers || []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Amount Paid (Rs.) *</label><input type="number" step="0.01" min="0" value={pAmount} onChange={e => setPAmount(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Payment Method</label><select value={pMethod} onChange={e => setPMethod(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="cash">Cash</option><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="bank_transfer">Bank Transfer</option></select></div>
              <div className="sm:col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Note (optional)</label><input value={pNotes} onChange={e => setPNotes(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
              {pBeopari && <div className="text-sm text-slate-600 flex items-end">Remaining payable: <span className="font-semibold text-amber-700 ml-1">{formatPKR(beopariBalance(db, pBeopari).balance)}</span></div>}
              <div className="sm:col-span-3 lg:col-span-4 flex gap-2"><button type="submit" disabled={busy} className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?"Saving...":"Save Payment"}</button></div>
            </form>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden xl:col-span-1">
          <div className="px-5 py-4 border-b border-slate-100"><h2 className="font-semibold text-slate-800">Beopari Accounts</h2><p className="text-xs text-slate-500">Separate from customer udhar. Click to open ledger.</p></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Beopari</th><th className="text-right px-4 py-3">Payable</th><th className="text-right px-4 py-3">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((b: any) => (
                  <tr key={b.id} className={selected === b.id ? "bg-teal-50/60" : ""}>
                    <td className="px-4 py-3"><button onClick={() => setSelected(b.id)} className="text-left font-medium text-slate-800 hover:text-teal-700 hover:underline underline-offset-2">{b.name}</button><div className="text-[11px] text-slate-500">{b.city || ""}{b.phone ? ` • ${b.phone}` : ""}</div></td>
                    <td className={`px-4 py-3 text-right font-semibold ${b.balance > 0 ? "text-amber-700" : "text-emerald-700"}`}>{formatPKR(b.balance)}</td>
                    <td className="px-4 py-3 text-right"><button onClick={() => openEntry("payment", b.id)} className="text-xs px-2.5 py-1.5 rounded border border-teal-300 text-teal-700 hover:bg-teal-50">Pay</button></td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-500">No beopari/supplier added yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden xl:col-span-2">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-800 flex items-center gap-2"><History size={18} className="text-teal-700" />Beopari Ledger / Khata History</h2>
              <p className="text-xs text-slate-500">{selectedB ? `${selectedB.name}${selectedB.city ? ` (${selectedB.city})` : ""} — full date-wise history` : "Click a beopari to view full history."}</p>
            </div>
            {selectedB && <div className="text-sm">Remaining Payable: <span className="font-bold text-amber-700">{formatPKR(beopariBalance(db, selectedB.id).balance)}</span></div>}
          </div>
          {selectedB && (
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
              <div><label className="block text-xs text-slate-500 mb-1">From</label><input type="date" value={from} onChange={e => setFrom(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs text-slate-500 mb-1">To</label><input type="date" value={to} onChange={e => setTo(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" /></div>
              <div className="flex items-end gap-2"><button onClick={() => { setFrom(""); setTo(""); }} className="px-3 py-2 text-sm border rounded-lg hover:bg-slate-50">Clear</button><button onClick={() => openEntry("maal", selectedB.id)} className="px-3 py-2 text-sm border border-teal-300 text-teal-700 rounded-lg hover:bg-teal-50">+ Maal</button><button onClick={() => openEntry("payment", selectedB.id)} className="px-3 py-2 text-sm bg-teal-700 text-white rounded-lg hover:bg-teal-800">+ Payment</button></div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[1050px]">
              <thead className="bg-slate-50 text-slate-600"><tr>
                <th className="text-left px-3 py-3">Date</th>
                <th className="text-left px-3 py-3">Type</th>
                <th className="text-left px-3 py-3">Shop</th>
                <th className="text-left px-3 py-3">Fish / Detail</th>
                <th className="text-right px-3 py-3">Peti</th>
                <th className="text-right px-3 py-3">KG</th>
                <th className="text-right px-3 py-3">Rate/KG</th>
                <th className="text-right px-3 py-3">Maal (Payable)</th>
                <th className="text-right px-3 py-3">Paid</th>
                <th className="text-right px-3 py-3">Balance</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {!selectedB && <tr><td colSpan={10} className="px-4 py-10 text-center text-slate-500">Select a beopari to see full khata history.</td></tr>}
                {selectedB && ledger.length === 0 && <tr><td colSpan={10} className="px-4 py-10 text-center text-slate-500">No maal/payment history for this beopari.</td></tr>}
                {selectedB && ledger.map((r: any) => {
                  const fish = db.fish_types.find((f: any) => f.id === r.fish_type_id)?.name;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/50">
                      <td className="px-3 py-2.5 text-slate-700">{r.date}</td>
                      <td className="px-3 py-2.5"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${r.entry_type === 'payment' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{r.entry_type === 'payment' ? 'Payment Made' : 'Maal / Chalan'}</span></td>
                      <td className="px-3 py-2.5">{db.shops.find((s: any) => s.id === r.shop_id)?.name || '-'}</td>
                      <td className="px-3 py-2.5 text-slate-700"><div>{r.entry_type === 'maal' ? (fish || '-') : (String(r.payment_method || '').replace('_', ' ') || 'Payment')}</div>{r.notes && <div className="text-[11px] text-slate-500">{r.notes}</div>}</td>
                      <td className="px-3 py-2.5 text-right">{r.peti_count ? Number(r.peti_count) : '-'}</td>
                      <td className="px-3 py-2.5 text-right">{r.qty_kg ? formatKG(r.qty_kg) : '-'}</td>
                      <td className="px-3 py-2.5 text-right">{r.rate_per_kg ? formatPKR(r.rate_per_kg) : '-'}</td>
                      <td className="px-3 py-2.5 text-right text-amber-700 font-medium">{r.debit ? formatPKR(r.debit) : '-'}</td>
                      <td className="px-3 py-2.5 text-right text-emerald-700 font-medium">{r.credit ? formatPKR(r.credit) : '-'}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">{formatPKR(r.balance)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
