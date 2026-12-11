"use client";
import { useEffect, useState } from 'react';
import { loadDemo, saveDemo, uid } from '@/lib/store';
import type { DemoDB } from '@/lib/store';
import { formatPKR, todayISO } from '@/lib/format';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/lib/types';
import { Plus, X } from 'lucide-react';

export default function ExpensesPage() {
  const [db, setDb] = useState<DemoDB|null>(null);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [date, setDate] = useState(todayISO());
  const [shopId, setShopId] = useState('');
  const [category, setCategory] = useState('ice');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [desc, setDesc] = useState('');
  // filters
  const [fFrom, setFFrom] = useState(''); const [fTo, setFTo] = useState(''); const [fShop, setFShop] = useState('all'); const [fCat, setFCat] = useState('all');

  useEffect(()=>{ setDb(loadDemo()); },[]);
  function persist(n:DemoDB){ setDb({...n}); saveDemo(n); }

  function save(e:React.FormEvent){
    e.preventDefault(); if(!db) return; setErr('');
    const amt = Number(amount);
    if(!shopId) return setErr('Select a shop.');
    const shop = db.shops.find(s=>s.id===shopId);
    if(!shop || shop.status!=='active') return setErr('Expenses can only be added to active shops.');
    if(!(amt>0)) return setErr('Amount must be greater than 0.');
    const next={...db};
    next.expenses.push({ id: uid(), shop_id: shopId, category, amount: amt, expense_date: date, payment_method: method as any, description: desc || '', notes: desc || '', created_at: new Date().toISOString() } as any);
    persist(next); setShow(false); setAmount(''); setDesc('');
  }

  if(!db) return <div>Loading...</div>;
  const activeShops = db.shops.filter(s=>s.status==='active');
  const rows = db.expenses
    .filter(e => (!fFrom || e.expense_date >= fFrom) && (!fTo || e.expense_date <= fTo) && (fShop==='all' || e.shop_id===fShop) && (fCat==='all' || e.category===fCat))
    .sort((a:any,b:any)=> ((b.expense_date||'') + (b.created_at||'')).localeCompare((a.expense_date||'') + (a.created_at||'')));

  const total = rows.reduce((s,e)=>s+Number(e.amount),0);
  const catSummary = EXPENSE_CATEGORIES.map(c => ({ cat:c, total: rows.filter(r=>r.category===c).reduce((s,r)=>s+Number(r.amount),0) })).filter(x=>x.total>0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Expenses</h1>
          <p className="text-sm text-slate-500">Record daily business expenses by shop and category. Every expense is saved in history.</p>
        </div>
        <button onClick={()=>{setShopId(activeShops[0]?.id||''); setDate(todayISO()); setShow(true); setErr('');}} className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 rounded-lg text-sm font-medium"><Plus size={18}/>Add Expense</button>
      </div>

      {show && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex justify-between mb-3"><h2 className="font-semibold">Add Expense</h2><button onClick={()=>setShow(false)}><X size={18} className="text-slate-400"/></button></div>
          <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Date *</label><input type="date" value={date} onChange={e=>setDate(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Shop * (active only)</label><select value={shopId} onChange={e=>setShopId(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select shop</option>{activeShops.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Category *</label><select value={category} onChange={e=>setCategory(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm capitalize">{EXPENSE_CATEGORIES.map(c=><option key={c} value={c} className="capitalize">{c}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Amount (Rs.) *</label><input type="number" step="0.01" min="0" value={amount} onChange={e=>setAmount(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Payment Method</label><select value={method} onChange={e=>setMethod(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">{PAYMENT_METHODS.filter(m=>m.value!=='udhar').map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Description / Notes</label><input value={desc} onChange={e=>setDesc(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="e.g. Ice for morning"/></div>
            {err && <div className="sm:col-span-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded p-2">{err}</div>}
            <div className="sm:col-span-3 flex gap-2"><button type="submit" className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium">Save Expense</button><button type="button" onClick={()=>setShow(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
          </form>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row gap-3 sm:items-end">
        <div><label className="block text-xs font-medium text-slate-600 mb-1">From</label><input type="date" value={fFrom} onChange={e=>setFFrom(e.target.value)} className="border rounded-lg px-3 py-2 text-sm"/></div>
        <div><label className="block text-xs font-medium text-slate-600 mb-1">To</label><input type="date" value={fTo} onChange={e=>setFTo(e.target.value)} className="border rounded-lg px-3 py-2 text-sm"/></div>
        <div><label className="block text-xs font-medium text-slate-600 mb-1">Shop</label><select value={fShop} onChange={e=>setFShop(e.target.value)} className="border rounded-lg px-3 py-2 text-sm"><option value="all">All Shops</option>{db.shops.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        <div><label className="block text-xs font-medium text-slate-600 mb-1">Category</label><select value={fCat} onChange={e=>setFCat(e.target.value)} className="border rounded-lg px-3 py-2 text-sm capitalize"><option value="all">All Categories</option>{EXPENSE_CATEGORIES.map(c=><option key={c} value={c} className="capitalize">{c}</option>)}</select></div>
        <div className="flex items-end"><button onClick={()=>{setFFrom('');setFTo('');setFShop('all');setFCat('all');}} className="px-3 py-2 text-sm border rounded-lg hover:bg-slate-50">Clear</button></div>
        <div className="text-sm text-slate-600 sm:ml-auto">Showing <strong>{rows.length}</strong> expense(s) • Total: <strong>{formatPKR(total)}</strong></div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center"><h2 className="font-semibold text-slate-800">Expense History (Saved)</h2><div className="text-sm text-slate-600">Total: <span className="font-semibold text-slate-900">{formatPKR(total)}</span></div></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[760px]">
              <thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Date</th><th className="text-left px-4 py-3">Shop</th><th className="text-left px-4 py-3">Category</th><th className="text-left px-4 py-3">Description / Notes</th><th className="text-left px-4 py-3">Method</th><th className="text-right px-4 py-3">Amount</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(r=>{ const shop=db.shops.find(s=>s.id===r.shop_id); return (
                  <tr key={r.id}><td className="px-4 py-3 text-slate-600">{r.expense_date}</td><td className="px-4 py-3">{shop?.name||'-'}</td><td className="px-4 py-3 capitalize">{r.category}</td><td className="px-4 py-3 text-slate-600">{r.description|| (r as any).notes ||'-'}</td><td className="px-4 py-3 capitalize">{String(r.payment_method).replace('_',' ')}</td><td className="px-4 py-3 text-right font-medium">{formatPKR(r.amount)}</td></tr>
                );})}
                {rows.length===0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No expenses found for the selected filters.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
          <h2 className="font-semibold text-slate-800 mb-3">Category Summary</h2>
          <div className="space-y-2">
            {catSummary.length===0 && <div className="text-sm text-slate-500">No data.</div>}
            {catSummary.map(c=> (
              <div key={c.cat} className="flex justify-between text-sm"><span className="capitalize text-slate-600">{c.cat}</span><span className="font-medium">{formatPKR(c.total)}</span></div>
            ))}
            <div className="pt-2 border-t flex justify-between text-sm font-semibold"><span>Total</span><span>{formatPKR(total)}</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
