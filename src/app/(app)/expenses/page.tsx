"use client";
import { useEffect, useState } from 'react';
import { getMode, loadDb, insertExpense } from '@/lib/db';
import { saveDemo, uid } from '@/lib/store';
import type { DemoDB } from '@/lib/store';
import { formatPKR, todayISO } from '@/lib/format';
import { Plus, X, RefreshCw } from 'lucide-react';

const CATS = ['Rent','Electricity','Gas','Water','Ice','Transport','Labor','Maintenance','Packaging','Misc'];
const PM = [['cash','Cash'],['jazzcash','JazzCash'],['easypaisa','Easypaisa'],['bank_transfer','Bank Transfer']] as const;

export default function ExpensesPage() {
  const [db, setDb] = useState<DemoDB | null>(null);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [shopId, setShopId] = useState(''); const [category, setCategory] = useState('Ice'); const [amount, setAmount] = useState(''); const [date, setDate] = useState(todayISO()); const [method, setMethod] = useState('cash'); const [notes, setNotes] = useState('');
  const mode = getMode();
  async function refresh(){ try { setDb(await loadDb()); } catch(e:any){ setErr(e?.message||'Failed to load'); } }
  useEffect(()=>{ refresh(); },[]);
  function persist(n: DemoDB){ setDb({...n}); saveDemo(n); }

  async function add(e:React.FormEvent){
    e.preventDefault(); if(!db) return; setErr('');
    const amt = Number(amount);
    if(!shopId) return setErr('Select a shop.');
    if(!category.trim()) return setErr('Category is required.');
    if(!(amt>0)) return setErr('Amount must be greater than 0.');
    setBusy(true);
    try {
      if (mode === 'supabase') {
        await insertExpense({ shop_id: shopId, category, amount: amt, expense_date: date, payment_method: method, description: notes || null });
        await refresh();
      } else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        next.expenses.push({ id: uid(), shop_id: shopId, category, amount: amt, expense_date: date, payment_method: method as any, description: notes || null, notes: notes || null, created_at: new Date().toISOString() } as any);
        persist(next);
      }
      setShow(false); setAmount(''); setNotes('');
    } catch(e:any){ setErr(e?.message||'Could not save expense.'); }
    finally { setBusy(false); }
  }

  if(!db) return <div className="text-slate-500">Loading...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-2xl font-bold text-slate-900">Expenses</h1><p className="text-sm text-slate-500">Track daily shop expenses. {mode==='supabase'?<span className="text-emerald-700">Synced via Supabase.</span>:<span className="text-amber-700">Demo/local mode.</span>}</p></div>
        <div className="flex gap-2"><button onClick={refresh} className="inline-flex items-center gap-2 bg-white border border-slate-300 px-3 py-2.5 rounded-lg text-sm"><RefreshCw size={16}/>Refresh</button><button onClick={()=>setShow(true)} className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 rounded-lg text-sm font-medium"><Plus size={18}/>Add Expense</button></div>
      </div>
      {err && <div className="text-sm text-red-700 bg-red-50 border border-red-100 rounded p-2.5">{err}</div>}
      {show && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex justify-between mb-3"><h2 className="font-semibold">Add Expense</h2><button onClick={()=>setShow(false)}><X size={18} className="text-slate-400"/></button></div>
          <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Shop *</label><select value={shopId} onChange={e=>setShopId(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select</option>{db.shops.filter(s=>s.status==='active').map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Category *</label><select value={category} onChange={e=>setCategory(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">{CATS.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Amount (Rs.) *</label><input type="number" step="0.01" min="0" value={amount} onChange={e=>setAmount(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Date *</label><input type="date" value={date} onChange={e=>setDate(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Payment Method</label><select value={method} onChange={e=>setMethod(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">{PM.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Notes</label><input value={notes} onChange={e=>setNotes(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="optional" /></div>
            <div className="sm:col-span-3 flex gap-2"><button disabled={busy} type="submit" className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?'Saving...':'Save Expense'}</button><button type="button" onClick={()=>setShow(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
          </form>
        </div>
      )}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Date</th><th className="text-left px-4 py-3">Shop</th><th className="text-left px-4 py-3">Category</th><th className="text-left px-4 py-3">Method</th><th className="text-left px-4 py-3">Notes</th><th className="text-right px-4 py-3">Amount</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {db.expenses.slice().sort((a:any,b:any)=>(b.expense_date+a.created_at).localeCompare(a.expense_date+b.created_at)).slice(0,200).map((e:any)=>(
                <tr key={e.id} className="hover:bg-slate-50/50">
                  <td className="px-4 py-3">{e.expense_date}</td>
                  <td className="px-4 py-3">{db.shops.find((s:any)=>s.id===e.shop_id)?.name||'-'}</td>
                  <td className="px-4 py-3">{e.category}</td>
                  <td className="px-4 py-3 capitalize">{String(e.payment_method||'').replace('_',' ')}</td>
                  <td className="px-4 py-3 text-slate-500">{e.description || e.notes || '-'}</td>
                  <td className="px-4 py-3 text-right font-medium">{formatPKR(e.amount)}</td>
                </tr>
              ))}
              {db.expenses.length===0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No expenses yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
