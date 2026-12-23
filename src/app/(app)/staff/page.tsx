"use client";
import { useEffect, useState } from 'react';
import { getMode, loadDb, insertStaff, updateStaff } from '@/lib/db';
import { saveDemo, uid } from '@/lib/store';
import type { DemoDB } from '@/lib/store';
import { formatPKR } from '@/lib/format';
import { Plus, Pencil, X, RefreshCw } from 'lucide-react';

const empty = { full_name: '', phone: '', role_title: '', default_shop_id: '', is_active: true };

export default function StaffPage() {
  const [db, setDb] = useState<DemoDB | null>(null);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const mode = getMode();
  async function refresh(){ try { setDb(await loadDb()); } catch(e:any){ setErr(e?.message||'Failed to load'); } }
  useEffect(()=>{ refresh(); },[]);
  function persist(n:DemoDB){ setDb({...n}); saveDemo(n); }
  function openAdd(){ setEditing(null); setForm(empty); setShowForm(true); setErr(''); }
  function openEdit(s:any){ setEditing(s.id); setForm({ full_name:s.full_name, phone:s.phone||'', role_title:s.role_title||'', default_shop_id:s.default_shop_id||'', is_active: !!s.is_active }); setShowForm(true); }

  async function save(e:React.FormEvent){
    e.preventDefault(); if(!db) return; setErr('');
    if(!form.full_name.trim()) return setErr('Name is required.');
    setBusy(true);
    try {
      const payload = { full_name: form.full_name.trim(), phone: form.phone||null, role_title: form.role_title||null, default_shop_id: form.default_shop_id||null, is_active: form.is_active };
      if (mode==='supabase') { if(editing) await updateStaff(editing, payload); else await insertStaff(payload); await refresh(); }
      else { const next = JSON.parse(JSON.stringify(db)) as DemoDB; if(editing) next.staff = next.staff.map((s:any)=>s.id===editing?{...s,...payload}:s) as any; else next.staff.push({id:uid(), ...payload, created_at:new Date().toISOString()} as any); persist(next); }
      setShowForm(false);
    } catch(e:any){ setErr(e?.message||'Could not save.'); } finally { setBusy(false); }
  }
  async function toggle(id:string){ if(!db) return; const s:any=db.staff.find((x:any)=>x.id===id); if(!s) return; setBusy(true); try { if(mode==='supabase'){ await updateStaff(id,{is_active:!s.is_active}); await refresh(); } else { const next=JSON.parse(JSON.stringify(db)) as DemoDB; const t:any=next.staff.find((x:any)=>x.id===id); if(t) t.is_active=!t.is_active; persist(next);} } catch(e:any){ setErr(e?.message||'Failed'); } finally { setBusy(false);} }

  if(!db) return <div className="text-slate-500">Loading...</div>;

  function salesByStaff(id:string){ return (db as DemoDB).sales.filter((s:any)=>s.staff_id===id); }
  function totalSales(id:string){ return salesByStaff(id).reduce((a:number,s:any)=>a+Number(s.total_amount||0),0); }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-2xl font-bold text-slate-900">Staff</h1><p className="text-sm text-slate-500">Track staff and sales performance. {mode==='supabase'?<span className="text-emerald-700">Synced via Supabase.</span>:<span className="text-amber-700">Demo/local mode.</span>}</p></div>
        <div className="flex gap-2"><button onClick={refresh} className="inline-flex items-center gap-2 bg-white border border-slate-300 px-3 py-2.5 rounded-lg text-sm"><RefreshCw size={16}/>Refresh</button><button onClick={openAdd} className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 rounded-lg text-sm font-medium"><Plus size={18}/>Add Staff</button></div>
      </div>
      {err && <div className="text-sm text-red-700 bg-red-50 border border-red-100 rounded p-2.5">{err}</div>}
      {showForm && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex justify-between mb-3"><h2 className="font-semibold">{editing?'Edit Staff':'Add Staff'}</h2><button onClick={()=>setShowForm(false)}><X size={18} className="text-slate-400"/></button></div>
          <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Full Name *</label><input value={form.full_name} onChange={e=>setForm({...form, full_name:e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone</label><input value={form.phone} onChange={e=>setForm({...form, phone:e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Role</label><input value={form.role_title} onChange={e=>setForm({...form, role_title:e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Salesman / Helper"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Default Shop</label><select value={form.default_shop_id} onChange={e=>setForm({...form, default_shop_id:e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">None</option>{db.shops.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={form.is_active?'active':'inactive'} onChange={e=>setForm({...form, is_active:e.target.value==='active'})} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
            <div className="sm:col-span-2 flex gap-2"><button disabled={busy} type="submit" className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?'Saving...':(editing?'Update Staff':'Save Staff')}</button><button type="button" onClick={()=>setShowForm(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
          </form>
        </div>
      )}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Name</th><th className="text-left px-4 py-3">Role</th><th className="text-left px-4 py-3">Phone</th><th className="text-left px-4 py-3">Default Shop</th><th className="text-right px-4 py-3">Sales Count</th><th className="text-right px-4 py-3">Total Sales</th><th className="text-left px-4 py-3">Status</th><th className="text-right px-4 py-3">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {db.staff.map((s:any)=>(
                <tr key={s.id} className="hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium text-slate-800">{s.full_name}</td>
                  <td className="px-4 py-3 text-slate-600">{s.role_title||'-'}</td>
                  <td className="px-4 py-3 text-slate-600">{s.phone||'-'}</td>
                  <td className="px-4 py-3 text-slate-600">{db.shops.find((sh:any)=>sh.id===s.default_shop_id)?.name||'-'}</td>
                  <td className="px-4 py-3 text-right">{salesByStaff(s.id).length}</td>
                  <td className="px-4 py-3 text-right font-medium">{formatPKR(totalSales(s.id))}</td>
                  <td className="px-4 py-3"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${s.is_active?'bg-emerald-100 text-emerald-700':'bg-slate-200 text-slate-600'}`}>{s.is_active?'active':'inactive'}</span></td>
                  <td className="px-4 py-3 text-right"><div className="inline-flex gap-2"><button onClick={()=>openEdit(s)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 hover:bg-slate-50 text-xs"><Pencil size={14}/>Edit</button><button onClick={()=>toggle(s.id)} className="px-2.5 py-1.5 rounded border border-slate-300 hover:bg-slate-50 text-xs">{s.is_active?'Deactivate':'Activate'}</button></div></td>
                </tr>
              ))}
              {db.staff.length===0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500">No staff yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
