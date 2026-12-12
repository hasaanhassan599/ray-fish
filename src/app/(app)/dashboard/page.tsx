"use client";
import { useEffect, useMemo, useState } from "react";
import StatCard from "@/components/StatCard";
import { getMode, loadDb } from "@/lib/db";
import { calcProfitForRange, totalPaymentsReceived, totalOutstandingUdhar, combinedStockForFish, dailyCashSummary, loadSettings } from "@/lib/store";
import { formatPKR, formatKG, todayISO } from "@/lib/format";
import type { DemoDB } from "@/lib/store";
import BrandLogo from "@/components/BrandLogo";
import { RefreshCw } from "lucide-react";

export default function DashboardPage() {
  const [db, setDb] = useState<DemoDB | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayISO());
  const [shopId, setShopId] = useState("all");
  const [actualCash, setActualCash] = useState("");
  const [fishId, setFishId] = useState("all");
  const [staffId, setStaffId] = useState("all");
  const [settingsName, setSettingsName] = useState("Ray International Fish Trader");
  const mode = getMode();

  async function refresh() { setLoading(true); try { setDb(await loadDb()); setErr(""); } catch(e:any){ setErr(e?.message||"Failed to load"); } finally { setLoading(false); } }
  useEffect(() => { refresh(); const sync = () => setSettingsName(loadSettings().businessName || "Ray International Fish Trader"); sync(); window.addEventListener("fishbiz-settings", sync as any); window.addEventListener("storage", sync); return () => { window.removeEventListener("fishbiz-settings", sync as any); window.removeEventListener("storage", sync); }; }, []);

  const stats = useMemo(() => {
    if (!db) return null;
    const sid = shopId === "all" ? undefined : shopId;
    const p = calcProfitForRange(db, date, date, sid);
    const received = totalPaymentsReceived(db, date, date, sid);
    const udhar = totalOutstandingUdhar(db); // overall business outstanding
    const fishTypes = db.fish_types.filter((f: any) => fishId === "all" ? true : f.id === fishId);
    const stock = fishTypes.map((ft: any) => ({ id: ft.id, name: ft.name, kg: combinedStockForFish(db, ft.id) }));

    const sales = db.sales.filter((s: any) =>
      s.sale_date === date &&
      (shopId === "all" || s.shop_id === shopId) &&
      (staffId === "all" || s.staff_id === staffId)
    );
    const salesTotal = sales.reduce((a: number, s: any) => a + Number(s.total_amount), 0);
    const cashSales = sales.filter((s: any) => s.payment_status !== "udhar").reduce((a: number, s: any) => a + Number(s.amount_paid || 0), 0);
    const udharSales = sales.filter((s: any) => s.payment_status !== "paid").reduce((a: number, s: any) => a + Number(s.amount_due || 0), 0);

    const expenses = db.expenses.filter((e: any) =>
      e.expense_date === date &&
      (shopId === "all" || e.shop_id === shopId)
    );
    const expenseTotal = expenses.reduce((a: number, e: any) => a + Number(e.amount), 0);

    const malmundeKg = (db.malmunde_entries || []).filter((m: any) => m.entry_date === date && (shopId === "all" || m.shop_id === shopId) && (fishId === "all" || m.fish_type_id === fishId)).reduce((a: number, m: any) => a + Number(m.qty_kg || 0), 0);
    const malmundeVal = (db.malmunde_entries || []).filter((m: any) => m.entry_date === date && (shopId === "all" || m.shop_id === shopId) && (fishId === "all" || m.fish_type_id === fishId)).reduce((a: number, m: any) => a + Number(m.estimated_value || 0), 0);
    const cash = dailyCashSummary(db, date, shopId);
    const actualCashNum = actualCash.trim() === "" ? null : Number(actualCash);
    const cashDiff = actualCashNum === null ? null : (actualCashNum - cash.expected);

    const shopBreakdown = db.shops.map((sh: any) => {
      const sp = calcProfitForRange(db, date, date, sh.id);
      return { name: sh.name, sales: sp.revenue + sp.arat, expense: sp.expenseTotal, net: sp.net };
    });

    return { p, received, udhar, stock, salesTotal, cashSales, udharSales, expenseTotal, shopBreakdown, salesCount: sales.length, malmundeKg, malmundeVal, cash, actualCashNum, cashDiff };
  }, [db, date, shopId, fishId, staffId, actualCash]);

  if (loading && !db) return <div className="text-slate-500">Loading...</div>;
  if (!db) return <div className="space-y-2"><div className="text-red-700 bg-red-50 border border-red-100 rounded p-3 text-sm">{err || 'Failed to load.'}</div><button onClick={refresh} className="px-3 py-2 border rounded text-sm">Retry</button></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BrandLogo className="w-8 h-8" />
            <span className="text-xs font-medium text-teal-700 bg-teal-50 border border-teal-100 rounded-full px-2 py-0.5">{settingsName}</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">Business overview (Pakistan / PKR)</p>
        </div>
        <div className="flex flex-wrap gap-2 items-end">
          <button onClick={refresh} className="inline-flex items-center gap-2 bg-white border border-slate-300 px-3 py-2 rounded-lg text-sm"><RefreshCw size={15} className={loading?'animate-spin':''}/>Refresh</button>
          <div><label className="block text-xs text-slate-500 mb-1">Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-xs text-slate-500 mb-1">Shop</label><select value={shopId} onChange={(e) => setShopId(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="all">All Shops</option>{db.shops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div><label className="block text-xs text-slate-500 mb-1">Fish (stock)</label><select value={fishId} onChange={(e) => setFishId(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="all">All Fish</option>{db.fish_types.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
          <div><label className="block text-xs text-slate-500 mb-1">Staff (sales)</label><select value={staffId} onChange={(e) => setStaffId(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm"><option value="all">All Staff</option>{db.staff.map((s: any) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select></div>
        </div>
      </div>
      {err && <div className="text-sm text-red-700 bg-red-50 border border-red-100 rounded p-2.5">{err}</div>}
      {mode === "demo" && (<div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><strong>Demo mode:</strong> data is stored in your browser only. Connect Supabase to store real business data and sync across devices.</div>)}
      {mode === "supabase" && (<div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"><strong>Supabase mode:</strong> data loads from Supabase. Changes made on other devices appear after Refresh/reload.</div>)}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Today's Sales" value={formatPKR(stats!.salesTotal)} sub={`${stats!.salesCount} sale(s)`} tone="blue" />
        <StatCard title="Total Expenses" value={formatPKR(stats!.expenseTotal)} sub="Selected date/shop" />
        <StatCard title="Net Profit / Loss" value={formatPKR(stats!.p.net)} sub="After fish cost, expenses, wastage" tone={stats!.p.net >= 0 ? "green" : "red"} />
        <StatCard title="Payments Received" value={formatPKR(stats!.received)} sub="Cash + JazzCash + Easypaisa + Bank" tone="blue" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Cash Sales" value={formatPKR(stats!.cashSales)} sub="Paid portion (selected date)" tone="green" />
        <StatCard title="Udhar Sales (Due)" value={formatPKR(stats!.udharSales)} sub="Unpaid portion (selected date)" tone="amber" />
        <StatCard title="Total Outstanding Udhar" value={formatPKR(stats!.udhar)} sub="All customers (overall)" tone="red" />
        <StatCard title="Fish Cost (COGS)" value={formatPKR(stats!.p.cogs)} sub="Cost of sold fish (avg cost)" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Malmunde (Leftover)" value={formatKG(stats!.malmundeKg)} sub="Not sold / not wasted (selected date)" tone="amber" />
        <StatCard title="Malmunde Est. Value" value={formatPKR(stats!.malmundeVal)} sub="Estimated value (manual/est. rate)" tone="amber" />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-3">
          <div><h2 className="font-semibold text-slate-800">Daily Cash Closing (Galla Check)</h2><p className="text-xs text-slate-500">Cash Sales In (+ cash only) + Cash Udhar Received (+ cash only) - Cash Expenses Out (- cash only) = Expected Galla. Udhar/Bank/Digital are not counted as cash-in-hand.</p></div>
          <div><label className="block text-xs text-slate-500 mb-1">Actual Cash Counted (optional)</label><input type="number" min="0" value={actualCash} onChange={(e) => setActualCash(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-48" placeholder="Rs." /></div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3"><div className="text-xs text-emerald-700">Cash Sales In</div><div className="text-lg font-semibold text-emerald-800">{formatPKR(stats!.cash.salesIn)}</div></div>
          <div className="rounded-lg border border-blue-100 bg-blue-50 p-3"><div className="text-xs text-blue-700">Cash Udhar Received</div><div className="text-lg font-semibold text-blue-800">{formatPKR(stats!.cash.udharReceived)}</div></div>
          <div className="rounded-lg border border-rose-100 bg-rose-50 p-3"><div className="text-xs text-rose-700">Cash Expenses Out</div><div className="text-lg font-semibold text-rose-800">{formatPKR(stats!.cash.expensesOut)}</div></div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3"><div className="text-xs text-slate-600">Expected Galla</div><div className="text-lg font-bold text-slate-900">{formatPKR(stats!.cash.expected)}</div></div>
          <div className={`rounded-lg border p-3 ${stats!.cashDiff === null ? "border-slate-200 bg-white" : stats!.cashDiff === 0 ? "border-emerald-200 bg-emerald-50" : stats!.cashDiff > 0 ? "border-amber-200 bg-amber-50" : "border-rose-200 bg-rose-50"}`}><div className="text-xs text-slate-600">Difference</div><div className={`text-lg font-bold ${stats!.cashDiff === null ? "text-slate-400" : stats!.cashDiff === 0 ? "text-emerald-700" : stats!.cashDiff > 0 ? "text-amber-700" : "text-rose-700"}`}>{stats!.cashDiff === null ? "-" : `${stats!.cashDiff === 0 ? "Balanced" : stats!.cashDiff > 0 ? "Extra " : "Short "}${formatPKR(Math.abs(stats!.cashDiff))}`}</div></div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <h2 className="font-semibold text-slate-800 mb-3">Shop-wise (Selected Date)</h2>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b"><th className="py-2 pr-2 font-medium">Shop</th><th className="py-2 pr-2 font-medium text-right">Sales</th><th className="py-2 pr-2 font-medium text-right">Expenses</th><th className="py-2 font-medium text-right">Net</th></tr></thead><tbody>{stats!.shopBreakdown.map((s: any) => (<tr key={s.name} className="border-b last:border-0"><td className="py-2 pr-2">{s.name}</td><td className="py-2 pr-2 text-right">{formatPKR(s.sales)}</td><td className="py-2 pr-2 text-right">{formatPKR(s.expense)}</td><td className={`py-2 text-right font-medium ${s.net >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{formatPKR(s.net)}</td></tr>))}{stats!.shopBreakdown.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-slate-400">No shops yet.</td></tr>}</tbody></table></div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <h2 className="font-semibold text-slate-800 mb-3">Remaining Stock (Combined)</h2>
          <div className="space-y-2">{stats!.stock.map((s: any) => (<div key={s.id} className="flex items-center justify-between py-2 border-b last:border-0"><span className="text-sm text-slate-700">{s.name}</span><span className="text-sm font-semibold text-slate-900">{formatKG(s.kg)}</span></div>))}{stats!.stock.length === 0 && <div className="py-4 text-center text-slate-400 text-sm">No fish types yet.</div>}</div>
          <p className="mt-3 text-xs text-slate-500">Manual stock ledger is optional; sales are not restricted by stock. Use the Stock page for auto unloaded/sold/malmunde summary.</p>
        </div>
      </div>
    </div>
  );
}
