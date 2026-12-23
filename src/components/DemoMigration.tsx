"use client";
import { useEffect, useState } from "react";
import { getMode, migrateDemoToSupabase } from "@/lib/db";
import { loadDemo, resetDemo } from "@/lib/store";
import { UploadCloud } from "lucide-react";

export const DEMO_STORAGE_KEY = "fishbiz_demo_v1";

export function hasLocalDemoData() {
  if (typeof window === "undefined") return false;
  return Boolean(localStorage.getItem(DEMO_STORAGE_KEY));
}

export default function DemoMigration({ compact = false, onDone }: { compact?: boolean; onDone?: () => void }) {
  const [available, setAvailable] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [cleanImport, setCleanImport] = useState(false);
  const mode = getMode();

  useEffect(() => {
    if (mode !== "supabase" || !hasLocalDemoData()) return;
    try {
      const d = loadDemo();
      setCounts({
        shops: (d.shops || []).length,
        customers: (d.customers || []).filter((c: any) => c.id !== "c_walkin" && String(c.name || "").trim().toLowerCase() !== "walk-in customer").length,
        sales: (d.sales || []).length,
        payments: (d.payments || []).length,
        expenses: (d.expenses || []).length,
        stock: (d.stock_movements || []).length,
      });
      setAvailable(true);
    } catch { setAvailable(false); }
  }, [mode]);

  async function run() {
    if (!hasLocalDemoData()) { setAvailable(false); return; }
    if (!confirm("Migrate / Import Local Demo Data to Supabase?\n\nLocal shops, customers, sales, payments, expenses, stock and register entries will be uploaded with demo IDs mapped to real Supabase UUIDs. Existing records are matched to avoid duplicates; nothing in Supabase is deleted.")) return;
    setBusy(true); setMsg(""); setErr(""); setCleanImport(false);
    try {
      const res = await migrateDemoToSupabase(loadDemo());
      const added = Object.entries(res.created).filter(([, v]) => v > 0);
      const total = added.reduce((a, [, v]) => a + v, 0);
      setMsg(total > 0
        ? `Import complete: ${total} record(s) added (${added.map(([k, v]) => `${k}: ${v}`).join(", ")}). ${res.skipped} already existed and were skipped.`
        : `Nothing new to import — all local demo records already exist in Supabase (${res.skipped} matched).`);
      if (res.errors.length) setErr(`Some rows could not be imported (${res.errors.length}): ${res.errors.slice(0, 3).join(" | ")}`);
      else setCleanImport(true);
      onDone?.();
    } catch (e: any) {
      setErr(e?.message || "Could not import local demo data.");
    } finally { setBusy(false); }
  }

  function clearBackup() {
    if (!confirm("Remove the local Demo backup from this browser? Supabase data is unaffected.")) return;
    resetDemo();
    setAvailable(false);
    setMsg("Local demo backup removed.");
  }

  if (mode !== "supabase" || !available) return null;

  return (
    <div className={compact
      ? "rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      : "bg-white border border-sky-200 rounded-xl p-5 shadow-sm space-y-3"}>
      <div>
        <div className="font-semibold flex items-center gap-2"><UploadCloud size={17} />Migrate / Import Local Demo Data to Supabase</div>
        <p className="text-xs text-slate-600 mt-1">Local demo data found in this browser: {counts.shops || 0} shops, {counts.customers || 0} customers, {counts.sales || 0} sales, {counts.payments || 0} payments, {counts.expenses || 0} expenses, {counts.stock || 0} stock entries. Demo IDs are mapped to real UUIDs and walk-in becomes null; duplicates are skipped.</p>
        {msg && <p className="text-xs text-emerald-700 mt-2 font-medium">{msg}</p>}
        {err && <p className="text-xs text-red-700 mt-2">{err}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        <button type="button" disabled={busy} onClick={run} className="inline-flex items-center gap-1.5 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">
          <UploadCloud size={15} />{busy ? "Importing..." : "Migrate / Import Local Demo Data to Supabase"}
        </button>
        {cleanImport && <button type="button" onClick={clearBackup} className="text-xs text-slate-600 hover:text-slate-900 underline">Remove local backup</button>}
      </div>
    </div>
  );
}
