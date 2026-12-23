"use client";
import { useEffect, useState } from 'react';
import { getMode, loadDb, insertShop, updateShop, deleteShop } from '@/lib/db';
import { saveDemo, uid } from '@/lib/store';
import type { DemoDB } from '@/lib/store';
import { Plus, Pencil, Trash2, X, RefreshCw } from 'lucide-react';

const empty = { name: '', shop_type: 'regular' as 'small'|'regular', address: '', status: 'active' as 'active'|'inactive' };

export default function ShopsPage() {
  const [db, setDb] = useState<DemoDB | null>(null);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const mode = getMode();

  async function refresh(){ try { setDb(await loadDb()); } catch(e:any){ setErr(e?.message||'Failed to load'); } }
  useEffect(() => { refresh(); }, []);
  function persist(next: DemoDB) { setDb({ ...next }); saveDemo(next); }

  function openAdd() { setEditing(null); setForm(empty); setShowForm(true); setErr(''); }
  function openEdit(s: any) { setEditing(s.id); setForm({ name: s.name, shop_type: s.shop_type, address: s.address || '', status: s.status }); setShowForm(true); setErr(''); }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!db) return;
    if (!form.name.trim()) { setErr('Shop name is required.'); return; }
    const dup = db.shops.find(s => s.name.toLowerCase() === form.name.trim().toLowerCase() && s.id !== editing);
    if (dup) { setErr('A shop with this name already exists.'); return; }
    setBusy(true); setErr('');
    try {
      if (mode === 'supabase') {
        const payload = { name: form.name.trim(), shop_type: form.shop_type, address: form.address || null, status: form.status };
        if (editing) await updateShop(editing, payload); else await insertShop(payload);
        await refresh();
      } else {
        const next = { ...db };
        if (editing) next.shops = next.shops.map(s => s.id === editing ? { ...s, ...form, name: form.name.trim() } : s) as any;
        else next.shops.push({ id: uid(), name: form.name.trim(), shop_type: form.shop_type, address: form.address || null, status: form.status, created_at: new Date().toISOString() } as any);
        persist(next);
      }
      setShowForm(false);
    } catch (e:any) { setErr(e?.message || 'Could not save shop.'); }
    finally { setBusy(false); }
  }

  async function toggleStatus(id: string) {
    if (!db) return;
    const s = db.shops.find(x => x.id === id); if (!s) return;
    const status = s.status === 'active' ? 'inactive' : 'active';
    setBusy(true);
    try { if (mode==='supabase') { await updateShop(id,{status}); await refresh(); } else { const next = { ...db, shops: db.shops.map(x => x.id === id ? { ...x, status } : x) }; persist(next as any); } }
    catch(e:any){ setErr(e?.message||'Failed'); } finally { setBusy(false); }
  }

  async function removeShop(s: any) {
    if (!db) return;
    if (!confirm(`DELETE "${s.name}"?\n\nThe shop itself will be removed permanently. Linked sales, expenses, stock, purchases, payments, udhar and staff are preserved with their shop left blank (shop_id = null). This cannot be undone.`)) return;
    setBusy(true); setErr('');
    try {
      if (mode === 'supabase') {
        await deleteShop(s.id);
        await refresh();
      } else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        next.shops = next.shops.filter(x => x.id !== s.id);
        for (const key of ['sales', 'expenses', 'stock_movements', 'payments', 'customer_dues', 'purchases', 'malmunde_entries', 'beopari_entries'] as const) {
          for (const row of (next[key] || []) as any[]) {
            if (row.shop_id === s.id) row.shop_id = null;
            if (row.related_shop_id === s.id) row.related_shop_id = null;
          }
        }
        for (const st of next.staff as any[]) if (st.default_shop_id === s.id) st.default_shop_id = null;
        persist(next);
      }
    } catch (e: any) { setErr(e?.message || 'Could not delete shop.'); }
    finally { setBusy(false); }
  }

  if (!db) return <div className="text-slate-500">Loading...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Shop Management</h1>
          <p className="text-sm text-slate-500">Add new shops anytime. No fixed limit. {mode==='supabase'? <span className="text-emerald-700">Synced via Supabase.</span>: <span className="text-amber-700">Demo/local mode.</span>}</p>
        </div>
        <div className="flex gap-2"><button onClick={refresh} className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg text-sm"><RefreshCw size={16}/>Refresh</button><button onClick={openAdd} className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-lg text-sm font-medium"><Plus size={18} />Add Shop</button></div>
      </div>

      {err && !showForm && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">{err}</div>}

      {showForm && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-800">{editing ? 'Edit Shop' : 'Add New Shop'}</h2>
            <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-700"><X size={20} /></button>
          </div>
          <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Shop Name *</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="e.g. Shop 99" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Shop Type</label>
              <select value={form.shop_type} onChange={e => setForm({ ...form, shop_type: e.target.value as any })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
                <option value="regular">Regular</option>
                <option value="small">Small</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Address</label>
              <input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Lahore" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as any })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            {err && <div className="sm:col-span-2 text-sm text-red-600 bg-red-50 border border-red-100 rounded p-2">{err}</div>}
            <div className="sm:col-span-2 flex gap-2">
              <button disabled={busy} type="submit" className="bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?'Saving...':(editing ? 'Update Shop' : 'Save Shop')}</button>
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300 hover:bg-slate-50">Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Name</th>
                <th className="text-left px-4 py-3 font-medium">Type</th>
                <th className="text-left px-4 py-3 font-medium">Address</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {db.shops.map((s: any) => (
                <tr key={s.id} className="hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{s.name}</td>
                  <td className="px-4 py-3 capitalize text-slate-600">{s.shop_type}</td>
                  <td className="px-4 py-3 text-slate-600">{s.address || '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${s.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{s.status}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                      <button disabled={busy} onClick={() => openEdit(s)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-50"><Pencil size={13} />Edit</button>
                      <button disabled={busy} onClick={() => toggleStatus(s.id)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-50 whitespace-nowrap">{s.status === 'active' ? 'Deactivate' : 'Activate'}</button>
                      <button disabled={busy} onClick={() => removeShop(s)} title={`Delete ${s.name}`} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-medium disabled:opacity-50"><Trash2 size={13} />Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
              {db.shops.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No shops yet. Add your first shop.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
