"use client";
import { useEffect, useState } from 'react';
import { loadDemo, saveDemo, uid } from '@/lib/store';
import type { DemoDB } from '@/lib/store';
import { Plus, Pencil, X } from 'lucide-react';

const empty = { name: '', shop_type: 'regular' as 'small'|'regular', address: '', status: 'active' as 'active'|'inactive' };

export default function ShopsPage() {
  const [db, setDb] = useState<DemoDB | null>(null);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => { setDb(loadDemo()); }, []);
  function persist(next: DemoDB) { setDb({ ...next }); saveDemo(next); }

  function openAdd() { setEditing(null); setForm(empty); setShowForm(true); setErr(''); }
  function openEdit(s: any) { setEditing(s.id); setForm({ name: s.name, shop_type: s.shop_type, address: s.address || '', status: s.status }); setShowForm(true); setErr(''); }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!db) return;
    if (!form.name.trim()) { setErr('Shop name is required.'); return; }
    const dup = db.shops.find(s => s.name.toLowerCase() === form.name.trim().toLowerCase() && s.id !== editing);
    if (dup) { setErr('A shop with this name already exists.'); return; }
    const next = { ...db };
    if (editing) {
      next.shops = next.shops.map(s => s.id === editing ? { ...s, ...form, name: form.name.trim() } : s);
    } else {
      next.shops = [...next.shops, { id: uid(), name: form.name.trim(), shop_type: form.shop_type, address: form.address, status: form.status, created_at: new Date().toISOString().slice(0,10) }];
    }
    persist(next); setShowForm(false); setEditing(null);
  }

  function toggleStatus(id: string) {
    if (!db) return;
    const next = { ...db, shops: db.shops.map(s => s.id === id ? { ...s, status: s.status === 'active' ? 'inactive' : 'active' } : s) };
    persist(next);
  }

  if (!db) return <div>Loading...</div>;
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Shop Management</h1>
          <p className="text-sm text-slate-500">Add, edit, activate or deactivate shops. No fixed limit. Old records are always preserved.</p>
        </div>
        <button onClick={openAdd} className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 rounded-lg text-sm font-medium"><Plus size={18}/>Add New Shop</button>
      </div>

      {showForm && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-800">{editing ? 'Edit Shop' : 'Add New Shop'}</h2>
            <button onClick={()=>setShowForm(false)} className="text-slate-400 hover:text-slate-700"><X size={20}/></button>
          </div>
          <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Shop Name *</label>
              <input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="e.g. Shop 4 (Anarkali)" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Shop Type</label>
              <select value={form.shop_type} onChange={e=>setForm({...form, shop_type:e.target.value as any})} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
                <option value="regular">Regular</option>
                <option value="small">Small</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Address</label>
              <input value={form.address} onChange={e=>setForm({...form, address:e.target.value})} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Area, Lahore" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select value={form.status} onChange={e=>setForm({...form, status:e.target.value as any})} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
                <option value="active">Active (can receive sales)</option>
                <option value="inactive">Inactive (hidden from new sales)</option>
              </select>
            </div>
            {err && <div className="sm:col-span-2 text-sm text-red-600 bg-red-50 border border-red-100 rounded p-2">{err}</div>}
            <div className="sm:col-span-2 flex gap-2">
              <button type="submit" className="bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-lg text-sm font-medium">{editing ? 'Save Changes' : 'Add Shop'}</button>
              <button type="button" onClick={()=>setShowForm(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300 hover:bg-slate-50">Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Shop Name</th>
                <th className="text-left px-4 py-3 font-medium">Type</th>
                <th className="text-left px-4 py-3 font-medium">Address</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-left px-4 py-3 font-medium">Created</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {db.shops.map(s => (
                <tr key={s.id} className="hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium text-slate-800">{s.name}</td>
                  <td className="px-4 py-3 capitalize text-slate-600">{s.shop_type}</td>
                  <td className="px-4 py-3 text-slate-600">{s.address || '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${s.status==='active'?'bg-emerald-100 text-emerald-700':'bg-slate-200 text-slate-600'}`}>{s.status}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{s.created_at}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <button onClick={()=>openEdit(s)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 hover:bg-slate-50 text-xs"><Pencil size={14}/>Edit</button>
                      <button onClick={()=>toggleStatus(s.id)} className={`px-2.5 py-1.5 rounded border text-xs ${s.status==='active'?'border-amber-300 text-amber-700 hover:bg-amber-50':'border-emerald-300 text-emerald-700 hover:bg-emerald-50'}`}>
                        {s.status==='active'?'Deactivate':'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-slate-500">Note: Deactivated shops cannot receive new sales, but their old sales, stock and financial records remain in reports. Shops are never deleted.</p>
    </div>
  );
}
