"use client";
import { useEffect, useMemo, useState } from "react";
import { getMode, loadDb } from "@/lib/db";
import { calcProfitForRange, totalPaymentsReceived, totalOutstandingUdhar, customerBalance, combinedStockForFish, stockForShopFish } from "@/lib/store";
import type { DemoDB } from "@/lib/store";
import { formatPKR, formatKG, todayISO } from "@/lib/format";

function startOfWeek(d: string) { const dt = new Date(d + "T00:00:00"); const day = dt.getDay(); const diff = (day === 0 ? 6 : day - 1); dt.setDate(dt.getDate() - diff); return dt.toISOString().slice(0, 10); }
function startOfMonth(d: string) { return d.slice(0, 7) + "-01"; }

export default function ReportsPage() {
  const [db, setDb] = useState<DemoDB | null>(null);
  const [tab, setTab] = useState<"pnl" | "sales" | "stock" | "expenses" | "staff" | "udhar">("pnl");
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "custom">("daily");
  const [date, setDate] = useState(todayISO());
  const [start, setStart] = useState(todayISO());
  const [end, setEnd] = useState(todayISO());
  const [shopId, setShopId] = useState("all");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try { const d = await loadDb(); if (alive) { setDb(d); setErr(""); } }
      catch (e: any) { if (alive) setErr(e?.message || "Failed to load data"); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (period === "daily") { setStart(date); setEnd(date); }
    else if (period === "weekly") { setStart(startOfWeek(date)); setEnd(date); }
    else if (period === "monthly") { setStart(startOfMonth(date)); setEnd(date); }
  }, [period, date]);

  const r = useMemo(() => {
    if (!db) return null;
    const sid = shopId === "all" ? undefined : shopId;
    const p = calcProfitForRange(db, start, end, sid);
    const recv = totalPaymentsReceived(db, start, end, sid);
    const sales = db.sales.filter((s: any) => s.sale_date >= start && s.sale_date <= end && (!sid || s.shop_id === sid));
    const saleIds = new Set(sales.map((s: any) => s.id));
    const items = db.sale_items.filter((i: any) => saleIds.has(i.sale_id));
    const kgSold = items.reduce((a: number, i: any) => a + Number(i.qty_kg), 0);
    const shopRows = db.shops.map((sh: any) => {
      const ss = sales.filter((s: any) => s.shop_id === sh.id);
      const ids = new Set(ss.map((s: any) => s.id));
      const it = db.sale_items.filter((i: any) => ids.has(i.sale_id));
      const pp = calcProfitForRange(db, start, end, sh.id);
      return { name: sh.name, status: sh.status, sales: ss.reduce((a: number, b: any) => a + Number(b.total_amount), 0), kg: it.reduce((a: number, i: any) => a + Number(i.qty_kg), 0), profit: pp.net, count: ss.length };
    }).filter((x: any) => shopId === "all" ? true : x.name === db.shops.find((s: any) => s.id === shopId)?.name);
    const expenses = db.expenses.filter((e: any) => e.expense_date >= start && e.expense_date <= end && (!sid || e.shop_id === sid));
    const expByCat: Record<string, number> = {};
    expenses.forEach((e: any) => { expByCat[e.category] = (expByCat[e.category] || 0) + Number(e.amount); });
    const staffRows = db.staff.map((st: any) => {
      const ss = sales.filter((s: any) => s.staff_id === st.id);
      const ids = new Set(ss.map((s: any) => s.id));
      const it = db.sale_items.filter((i: any) => ids.has(i.sale_id));
      return { name: st.full_name, shop: db.shops.find((sh: any) => sh.id === st.default_shop_id)?.name || "-", count: ss.length, kg: it.reduce((a: number, i: any) => a + Number(i.qty_kg), 0), total: ss.reduce((a: number, b: any) => a + Number(b.total_amount), 0) };
    });
    const udharSales = sales.filter((s: any) => Number(s.amount_due) > 0);
    const collections = db.payments.filter((pmt: any) => pmt.payment_date >= start && pmt.payment_date <= end && !pmt.sale_id && (!sid || pmt.shop_id === sid));
    const customerRows = db.customers.filter((c: any) => !c.is_archived).map((c: any) => ({ name: c.name, phone: c.phone || "-", balance: customerBalance(db, c.id) }));
    const stockRows = db.fish_types.map((ft: any) => {
      const row: any = { fish: ft.name, combined: combinedStockForFish(db, ft.id) };
      db.shops.forEach((sh: any) => { row[sh.id] = stockForShopFish(db, sh.id, ft.id); });
      return row;
    });
    return { p, recv, sales, kgSold, shopRows, expenses, expByCat, staffRows, udharSales, collections, customerRows, stockRows };
  }, [db, start, end, shopId]);

  if (!db || !r) return <div className="text-slate-500">{err || (loading ? "Loading reports..." : "No data available.")}</div>;
  const tabs = [["pnl", "Profit / Loss"], ["sales", "Sales"], ["stock", "Stock"], ["expenses", "Expenses"], ["staff", "Staff Sales"], ["udhar", "Customer Udhar"]] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
          <p className="text-sm text-slate-500">Daily, weekly and monthly reports for Ray Fish. Filter by shop. Numbers come from real recorded data. {getMode() === "supabase" ? <span className="text-emerald-700">Synced via Supabase.</span> : <span className="text-amber-700">Demo/local mode.</span>}</p>
        </div>
        <button onClick={() => window.print()} className="no-print inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 px-4 py-2.5 rounded-lg text-sm font-medium">Print / Save PDF</button>
      </div>

      {err && <div className="text-sm text-red-700 bg-red-50 border border-red-100 rounded p-2.5">{err}</div>}

      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Period</label>
          <select value={period} onChange={e => setPeriod(e.target.value as any)} className="w-full border rounded-lg px-3 py-2 text-sm">
            <option value="daily">Daily</option>
            <option value="weekly">Weekly (Mon-selected date)</option>
            <option value="monthly">Monthly (month of date)</option>
            <option value="custom">Custom Range</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">{period === "daily" ? "Date" : "Reference Date"}</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Start</label>
          <input type="date" value={start} onChange={e => { setStart(e.target.value); setPeriod("custom"); }} className="w-full border rounded-lg px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">End</label>
          <input type="date" value={end} onChange={e => { setEnd(e.target.value); setPeriod("custom"); }} className="w-full border rounded-lg px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Shop</label>
          <select value={shopId} onChange={e => setShopId(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">
            <option value="all">All Shops (Combined)</option>
            {db.shops.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      </div>

      <div className="no-print flex flex-wrap gap-2">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-3 py-2 rounded-lg text-sm border ${tab === k ? "bg-teal-700 text-white border-teal-700" : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"}`}>{label}</button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 print-area">
        <div className="mb-4">
          <div className="text-lg font-semibold text-slate-900">Ray Fish Report — {tabs.find(t => t[0] === tab)?.[1]}</div>
          <div className="text-sm text-slate-500">Period: {start} to {end} • Shop: {shopId === "all" ? "All Shops (Combined)" : db.shops.find((s: any) => s.id === shopId)?.name}</div>
        </div>

        {tab === "pnl" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="p-4 rounded-lg bg-slate-50 border"><div className="text-xs text-slate-500">Sales Revenue</div><div className="text-xl font-bold">{formatPKR(r.p.revenue)}</div></div>
              <div className="p-4 rounded-lg bg-slate-50 border"><div className="text-xs text-slate-500">Cost of Fish Sold</div><div className="text-xl font-bold text-amber-700">{formatPKR(r.p.cogs)}</div></div>
              <div className="p-4 rounded-lg bg-slate-50 border"><div className="text-xs text-slate-500">Expenses</div><div className="text-xl font-bold text-amber-700">{formatPKR(r.p.expenseTotal)}</div></div>
              <div className="p-4 rounded-lg bg-slate-50 border"><div className="text-xs text-slate-500">Wastage Cost</div><div className="text-xl font-bold text-amber-700">{formatPKR(r.p.wastageCost)}</div></div>
              <div className={`p-4 rounded-lg border ${r.p.net >= 0 ? "bg-emerald-50 border-emerald-200" : "bg-rose-50 border-rose-200"}`}><div className="text-xs text-slate-500">Net Profit / Loss</div><div className={`text-xl font-bold ${r.p.net >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{formatPKR(r.p.net)}</div></div>
            </div>
            <div className="text-sm text-slate-600 bg-slate-50 border rounded-lg p-3">Formula: <span className="font-mono">Net Profit = Sales Revenue - Cost of Fish Sold - Expenses - Wastage</span></div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm"><thead className="bg-slate-50"><tr><th className="text-left px-3 py-2">Shop</th><th className="text-right px-3 py-2">Sales</th><th className="text-right px-3 py-2">KG Sold</th><th className="text-right px-3 py-2">Net Profit/Loss</th></tr></thead>
                <tbody className="divide-y">{r.shopRows.map((s: any) => <tr key={s.name}><td className="px-3 py-2">{s.name} {s.status === "inactive" && <span className="text-xs text-slate-400">(inactive)</span>}</td><td className="px-3 py-2 text-right">{formatPKR(s.sales)}</td><td className="px-3 py-2 text-right">{formatKG(s.kg)}</td><td className={`px-3 py-2 text-right font-medium ${s.profit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{formatPKR(s.profit)}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "sales" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-lg bg-slate-50 border"><div className="text-xs text-slate-500">Total Sales</div><div className="text-xl font-bold">{formatPKR(r.p.revenue)}</div></div>
              <div className="p-4 rounded-lg bg-slate-50 border"><div className="text-xs text-slate-500">KG Sold</div><div className="text-xl font-bold">{formatKG(r.kgSold)}</div></div>
              <div className="p-4 rounded-lg bg-slate-50 border"><div className="text-xs text-slate-500">Payments Received (non-udhar)</div><div className="text-xl font-bold text-emerald-700">{formatPKR(r.recv)}</div></div>
            </div>
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50"><tr><th className="text-left px-3 py-2">Shop</th><th className="text-right px-3 py-2">Sales Count</th><th className="text-right px-3 py-2">KG</th><th className="text-right px-3 py-2">Total Sales</th></tr></thead><tbody className="divide-y">{r.shopRows.map((s: any) => <tr key={s.name}><td className="px-3 py-2">{s.name}</td><td className="px-3 py-2 text-right">{s.count}</td><td className="px-3 py-2 text-right">{formatKG(s.kg)}</td><td className="px-3 py-2 text-right font-medium">{formatPKR(s.sales)}</td></tr>)}</tbody></table></div>
          </div>
        )}

        {tab === "stock" && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">Combined stock is calculated across <strong>active shops</strong>. Shop-wise columns show internal stock per shop. Transfers are not double-counted.</p>
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50"><tr><th className="text-left px-3 py-2">Fish</th>{db.shops.map((s: any) => <th key={s.id} className="text-right px-3 py-2">{s.name}</th>)}<th className="text-right px-3 py-2">Combined (Active)</th></tr></thead>
              <tbody className="divide-y">{r.stockRows.map((row: any) => (<tr key={row.fish}><td className="px-3 py-2 font-medium">{row.fish}</td>{db.shops.map((s: any) => <td key={s.id} className="px-3 py-2 text-right">{formatKG(row[s.id])}</td>)}<td className="px-3 py-2 text-right font-semibold">{formatKG(row.combined)}</td></tr>))}</tbody>
            </table></div>
          </div>
        )}

        {tab === "expenses" && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-slate-50 border inline-block"><div className="text-xs text-slate-500">Total Expenses</div><div className="text-xl font-bold">{formatPKR(r.p.expenseTotal)}</div></div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h3 className="font-medium mb-2">By Category</h3>
                <table className="w-full text-sm"><tbody className="divide-y">{Object.entries(r.expByCat).map(([k, v]) => (<tr key={k}><td className="px-3 py-2 capitalize">{k}</td><td className="px-3 py-2 text-right font-medium">{formatPKR(v as number)}</td></tr>))}{Object.keys(r.expByCat).length === 0 && <tr><td className="px-3 py-4 text-slate-500">No expenses in period.</td></tr>}</tbody></table>
              </div>
              <div>
                <h3 className="font-medium mb-2">By Shop</h3>
                <table className="w-full text-sm"><tbody className="divide-y">{db.shops.map((s: any) => { const total = r.expenses.filter((e: any) => e.shop_id === s.id).reduce((a: number, b: any) => a + Number(b.amount), 0); return <tr key={s.id}><td className="px-3 py-2">{s.name}</td><td className="px-3 py-2 text-right font-medium">{formatPKR(total)}</td></tr>; })}</tbody></table>
              </div>
            </div>
          </div>
        )}

        {tab === "staff" && (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50"><tr><th className="text-left px-3 py-2">Staff</th><th className="text-left px-3 py-2">Default Shop</th><th className="text-right px-3 py-2">Sales Count</th><th className="text-right px-3 py-2">KG Sold</th><th className="text-right px-3 py-2">Total Sales</th></tr></thead>
            <tbody className="divide-y">{r.staffRows.map((s: any) => <tr key={s.name}><td className="px-3 py-2 font-medium">{s.name}</td><td className="px-3 py-2">{s.shop}</td><td className="px-3 py-2 text-right">{s.count}</td><td className="px-3 py-2 text-right">{formatKG(s.kg)}</td><td className="px-3 py-2 text-right font-medium">{formatPKR(s.total)}</td></tr>)}</tbody></table></div>
        )}

        {tab === "udhar" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-lg bg-rose-50 border border-rose-200"><div className="text-xs text-slate-500">Total Outstanding Udhar (all time)</div><div className="text-xl font-bold text-rose-700">{formatPKR(totalOutstandingUdhar(db))}</div></div>
              <div className="p-4 rounded-lg bg-slate-50 border"><div className="text-xs text-slate-500">Credit Sales (period)</div><div className="text-xl font-bold">{formatPKR(r.udharSales.reduce((a: number, s: any) => a + Number(s.amount_due), 0))}</div></div>
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200"><div className="text-xs text-slate-500">Collections Received (period)</div><div className="text-xl font-bold text-emerald-700">{formatPKR(r.collections.reduce((a: number, pmt: any) => a + Number(pmt.amount), 0))}</div></div>
            </div>
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50"><tr><th className="text-left px-3 py-2">Customer</th><th className="text-left px-3 py-2">Phone</th><th className="text-right px-3 py-2">Outstanding Balance</th></tr></thead>
              <tbody className="divide-y">{r.customerRows.filter((c: any) => c.balance > 0.001).map((c: any) => <tr key={c.name + c.phone}><td className="px-3 py-2 font-medium">{c.name}</td><td className="px-3 py-2">{c.phone}</td><td className="px-3 py-2 text-right font-semibold text-rose-700">{formatPKR(c.balance)}</td></tr>)}{r.customerRows.filter((c: any) => c.balance > 0.001).length === 0 && <tr><td colSpan={3} className="px-3 py-4 text-slate-500">No outstanding udhar.</td></tr>}</tbody></table></div>
          </div>
        )}
      </div>
    </div>
  );
}
