"use client";
import { useEffect, useState } from 'react';
import { loadDemo, saveDemo, uid } from '@/lib/store';
import type { DemoDB } from '@/lib/store';
import { formatPKR, formatKG, todayISO } from '@/lib/format';
import { Plus, Pencil, X } from 'lucide-react';

const empty = { full_name: '', phone: '', role_title: '', default_shop_id: '', is_active: true };

export default function StaffPage() {
  const [db, setDb] = useState<DemoDB|null>(null);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string|null>(null);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  // performance filter
  const [month, setMonth] = useState(todayISO().slice(0,7)); // YYYY-MM

  useEffect(()=>{ setDb(loadDemo()); },[]);
  function persist(n:DemoDB){ setDb({...n}); saveDemo(n); }

  function openAdd(){ setForm(empty); setEditing(null); setShow(true); setErr(''); }
  function openEdit(s:any){ setForm({ full_name:s.full_name, phone:s.phone||'', role_title:s.role_title||'', default_shop_id:s.default_shop_id||'', is_active:s.is_active }); setEditing(s.id); setShow(true); setErr(''); }

  function save(e:React.FormEvent){
    e.preventDefault(); if(!db) return; setErr('');
    if(!form.full_name.trim()) return setErr('Name is required.');
    const next={...db};
    if(editing){
      next.staff = next.staff.map(s=> s.id===editing ? ({ ...s, ...form, full_name: form.full_name.trim(), default_shop_id: form.default_shop_id||null } as any) : s) as any;
    } else {
      next.staff.push({ id: uid(), full_name: form.full_name.trim(), phone: form.phone||null, role_title: form.role_title||null, default_shop_id: form.default_shop_id||null, is_active: form.is_active, created_at: todayISO() } as any);
    }
    persist(next); setShow(false);
  }
  function toggle(id:string){ if(!db) return; const next={...db, staff: db.staff.map(s=>s.id===id?{...s, is_active:!s.is_active}:s)}; persist(next); }

  if(!db) return <div>Loading...</div>;

  // performance
  const perf = db.staff.map(s => {
    const sales = db.sales.filter(sa => sa.staff_id===s.id && sa.sale_date.startsWith(month));
    const saleIds = new Set(sales.map(x=>x.id));
    const items = db.sale_items.filter(i=>saleIds.has(i.sale_id));
    const kg = items.reduce((a,i)=>a+Number(i.qty_kg),0);
    const total = sales.reduce((a,sa)=>a+Number(sa.total_amount),0);
    return { ...s, salesCount: sales.length, kg, total };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Staff</h1>
          <p className="text-sm text-slate-500">Manage staff and see who sold how much (KG and amount).</p>
        </div>
        <button onClick={openAdd} className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 rounded-lg text-sm font-medium"><Plus size={18}/>Add Staff</button>
      </div>

      {show && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex justify-between mb-3"><h2 className="font-semibold">{editing?'Edit Staff':'Add Staff'}</h2><button onClick={()=>setShow(false)}><X size={18} className="text-slate-400"/></button></div>
          <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Full Name *</label><input value={form.full_name} onChange={e=>setForm({...form, full_name:e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone</label><input value={form.phone} onChange={e=>setForm({...form, phone:e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Role / Title</label><input value={form.role_title} onChange={e=>setForm({...form, role_title:e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Salesman / Helper"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Default Shop</label><select value={form.default_shop_id} onChange={e=>setForm({...form, default_shop_id:e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">(none)</option>{db.shops.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div className="sm:col-span-2"><label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={e=>setForm({...form, is_active:e.target.checked})} /> Active</label></div>
            {err && <div className="sm:col-span-2 text-sm text-red-600 bg-red-50 border border-red-100 rounded p-2">{err}</div>}
            <div className="sm:col-span-2 flex gap-2"><button type="submit" className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium">Save</button><button type="button" onClick={()=>setShow(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
          </form>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Name</th><th className="text-left px-4 py-3">Phone</th><th className="text-left px-4 py-3">Role</th><th className="text-left px-4 py-3">Default Shop</th><th className="text-left px-4 py-3">Status</th><th className="text-right px-4 py-3">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {db.staff.map(s=>{ const shop=db.shops.find(sh=>sh.id===s.default_shop_id); return (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-medium text-slate-800">{s.full_name}</td>
                  <td className="px-4 py-3 text-slate-600">{s.phone||'-'}</td>
                  <td className="px-4 py-3 text-slate-600">{s.role_title||'-'}</td>
                  <td className="px-4 py-3 text-slate-600">{shop?.name||'-'}</td>
                  <td className="px-4 py-3"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs ${s.is_active?'bg-emerald-100 text-emerald-700':'bg-slate-200 text-slate-600'}`}>{s.is_active?'active':'inactive'}</span></td>
                  <td className="px-4 py-3 text-right"><div className="inline-flex gap-2"><button onClick={()=>openEdit(s)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 hover:bg-slate-50 text-xs"><Pencil size={14}/>Edit</button><button onClick={()=>toggle(s.id)} className="px-2.5 py-1.5 rounded border border-slate-300 hover:bg-slate-50 text-xs">{s.is_active?'Deactivate':'Activate'}</button></div></td>
                </tr>
              );})}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div><h2 className="font-semibold text-slate-800">Staff Performance</h2><p className="text-xs text-slate-500">Sales count, KG sold, and total amount for the selected month.</p></div>
          <div><label className="block text-xs text-slate-600 mb-1">Month</label><input type="month" value={month} onChange={e=>setMonth(e.target.value)} className="border rounded-lg px-3 py-2 text-sm"/></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Staff</th><th className="text-left px-4 py-3">Shop</th><th className="text-right px-4 py-3">Sales Count</th><th className="text-right px-4 py-3">KG Sold</th><th className="text-right px-4 py-3">Total Sales (Rs.)</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {perf.map(p=>{ const shop=db.shops.find(s=>s.id===p.default_shop_id); return (
                <tr key={p.id}><td className="px-4 py-3 font-medium text-slate-800">{p.full_name}</td><td className="px-4 py-3 text-slate-600">{shop?.name||'-'}</td><td className="px-4 py-3 text-right">{p.salesCount}</td><td className="px-4 py-3 text-right">{formatKG(p.kg)}</td><td className="px-4 py-3 text-right font-medium">{formatPKR(p.total)}</td></tr>
              );})}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
