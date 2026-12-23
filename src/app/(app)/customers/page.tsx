"use client";
import { useEffect, useMemo, useState } from 'react';
import { getMode, loadDb, insertCustomer, updateCustomer, recordUdharPayment, deleteCustomerPermanently } from '@/lib/db';
import { saveDemo, uid, totalOutstandingUdhar, customerBalance, recomputeDuesDemo, waLink, normalizeWaPhone, loadSettings, findCustomerByName, buildUdharWhatsAppMessage, defaultUdharWaParts } from '@/lib/store';
import type { DemoDB } from '@/lib/store';
import { formatPKR, todayISO } from '@/lib/format';
import { Plus, X, Wallet, History, Search, Copy, MessageCircle, RefreshCw, Pencil, Trash2, Archive, RotateCcw } from 'lucide-react';
import CustomerSearch from '@/components/CustomerSearch';

function cleanKg(n: number) {
  const v = Number(n || 0);
  if (!Number.isFinite(v)) return '0';
  return String(parseFloat(v.toFixed(3)));
}
function money(n: number) {
  const v = Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
  return v.toLocaleString('en-PK', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
}

type LedgerRow = {
  key: string;
  date: string;
  type: 'Udhar Purchase' | 'Payment Received';
  shop: string;
  fish: string;
  fishLines: { name: string; kg: number; rate: number }[];
  kg: number;
  rate: number;
  arat: number;
  debit: number;
  credit: number;
  note: string;
  balance: number;
};

export default function CustomersPage() {
  const [db, setDb] = useState<DemoDB|null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [edId, setEdId] = useState('');
  const [edName, setEdName] = useState(''); const [edPhone, setEdPhone] = useState(''); const [edAddress, setEdAddress] = useState(''); const [edNotes, setEdNotes] = useState('');
  const [showPay, setShowPay] = useState(false);
  const [err, setErr] = useState('');
  const [dupCustomerId, setDupCustomerId] = useState<string | null>(null);
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [address, setAddress] = useState('');
  const [pCustomer, setPCustomer] = useState(''); const [pAmount, setPAmount] = useState(''); const [pDate, setPDate] = useState(todayISO()); const [pMethod, setPMethod] = useState('cash'); const [pShop, setPShop] = useState(''); const [pRef, setPRef] = useState(''); const [pNote, setPNote] = useState('');
  const [selected, setSelected] = useState<string|null>(null);
  const [ledgerFrom, setLedgerFrom] = useState('');
  const [ledgerTo, setLedgerTo] = useState('');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [waMode, setWaMode] = useState<'recent'|'selected'>('recent');
  const [waRecentCount, setWaRecentCount] = useState<number>(3);
  const [waSelectedKeys, setWaSelectedKeys] = useState<string[]>([]);
  const [waEdited, setWaEdited] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null);
  const mode = getMode();

  async function refresh() {
    setLoading(true);
    try { setDb(await loadDb()); setErr(''); }
    catch (e: any) { setErr(e?.message || 'Could not load data.'); }
    finally { setLoading(false); }
  }
  useEffect(()=>{ refresh(); },[]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true); };
  }, [menu]);
  function persist(n:DemoDB){ setDb({...n}); saveDemo(n); }

  function toggleMenu(id: string, e: React.MouseEvent<HTMLButtonElement>) {
    if (menu?.id === id) { setMenu(null); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const width = 224, height = 220;
    const left = Math.max(8, Math.min(r.right - width, (typeof window !== 'undefined' ? window.innerWidth : 1200) - width - 8));
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const top = r.bottom + height + 8 > vh ? Math.max(8, r.top - height - 4) : r.bottom + 4;
    setMenu({ id, top, left });
  }

  async function addCustomer(e:React.FormEvent){
    e.preventDefault(); if(!db) return; setErr(''); setDupCustomerId(null);
    if(!name.trim()) return setErr('Customer name is required.');
    const existing = findCustomerByName(db, name);
    if (existing) { setDupCustomerId(existing.id); return setErr(existing.is_archived ? 'This member already exists (archived). Restore the existing customer instead of adding a duplicate.' : 'This member is already added.'); }
    setBusy(true);
    try {
      if (mode === 'supabase') {
        await insertCustomer({ name: name.trim(), phone: phone.trim()||null, address: address||null, notes: null, is_active: true, is_archived: false });
        await refresh();
      } else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        next.customers.push({ id: uid(), name: name.trim(), phone: phone.trim()||null, address: address||null, notes: null, is_active: true, is_archived: false } as any);
        persist(next);
      }
      setShowAdd(false); setName(''); setPhone(''); setAddress('');
    } catch (e:any) { setErr(e?.message || 'Could not save customer.'); }
    finally { setBusy(false); }
  }

  function openEdit(c: any) {
    setErr('');
    setEdId(c.id);
    setEdName(c.name || '');
    setEdPhone(c.phone || '');
    setEdAddress(c.address || '');
    setEdNotes(c.notes || '');
    setShowEdit(true);
  }
  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!db || !edId) return;
    setErr('');
    const nm = edName.trim();
    if (!nm) return setErr('Customer name is required.');
    const dup = db.customers.find((c: any) => c.id !== edId && String(c.name || '').trim().toLowerCase() === nm.toLowerCase());
    if (dup) return setErr(`Another customer named "${dup.name}" already exists.`);
    setBusy(true);
    try {
      const patch = { name: nm, phone: edPhone.trim() || null, address: edAddress.trim() || null, notes: edNotes.trim() || null };
      if (mode === 'supabase') { await updateCustomer(edId, patch); await refresh(); }
      else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        const c: any = next.customers.find((x: any) => x.id === edId);
        if (c) Object.assign(c, patch);
        persist(next);
      }
      setShowEdit(false); setEdId('');
    } catch (e: any) { setErr(e?.message || 'Could not update customer.'); }
    finally { setBusy(false); }
  }

  async function deleteCustomer(id: string) {
    if (!db) return;
    const c = db.customers.find((x: any) => x.id === id);
    if (!c) return;
    const bal = customerBalance(db, id);
    if (bal > 0.01) { alert(`Cannot delete "${c.name}" permanently because outstanding balance is ${formatPKR(bal)}. Clear the balance first.`); return; }
    if (!confirm(`PERMANENTLY DELETE "${c.name}"?\n\nThis removes the customer record. Their balance is 0. Historical sales and payments are kept but unlinked from this customer (customer_id = null); closed udhar ledger rows for this customer will be removed. This cannot be undone — use Archive instead if you only want to hide them.`)) return;
    setBusy(true);
    try {
      if (mode === 'supabase') { await deleteCustomerPermanently(id); await refresh(); }
      else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        next.customers = next.customers.filter((x: any) => x.id !== id);
        next.customer_dues = (next.customer_dues || []).filter((d: any) => d.customer_id !== id);
        for (const s of next.sales) if (s.customer_id === id) s.customer_id = null;
        for (const p of next.payments) if (p.customer_id === id) p.customer_id = null;
        persist(next);
      }
      if (selected === id) setSelected(null);
      setErr('');
    } catch (e: any) { alert(e?.message || 'Could not delete customer.'); }
    finally { setBusy(false); }
  }

  async function archiveCustomer(id: string) {
    if (!db) return;
    const c = db.customers.find((x: any) => x.id === id);
    if (!c) return;
    const bal = customerBalance(db, id);
    if (bal > 0.01) { alert(`Cannot archive "${c.name}" because outstanding balance is ${formatPKR(bal)}. Clear the balance first.`); return; }
    if (!confirm(`Archive "${c.name}"? This will hide them from the default list. Financial/ledger history will NOT be deleted and can be restored later.`)) return;
    setBusy(true);
    try {
      if (mode === 'supabase') { await updateCustomer(id, { is_archived: true }); await refresh(); }
      else { const next: DemoDB = JSON.parse(JSON.stringify(db)); const t:any = next.customers.find((x:any)=>x.id===id); if(t) t.is_archived = true; persist(next); }
    } catch(e:any) { alert(e?.message || 'Could not archive customer.'); }
    finally { setBusy(false); }
  }

  async function restoreCustomer(id: string) {
    if (!db) return;
    setBusy(true);
    try {
      if (mode === 'supabase') { await updateCustomer(id, { is_archived: false }); await refresh(); }
      else { const next: DemoDB = JSON.parse(JSON.stringify(db)); const t:any = next.customers.find((x:any)=>x.id===id); if(t) t.is_archived = false; persist(next); }
    } catch(e:any) { alert(e?.message || 'Could not restore customer.'); }
    finally { setBusy(false); }
  }

  function openPay(customerId?: string){
    if(!db) return; setErr(''); setPCustomer(customerId||''); setPAmount(''); setPDate(todayISO()); setPMethod('cash'); setPShop(db.shops.find(s=>s.status==='active')?.id||''); setPRef(''); setPNote(''); setShowPay(true);
  }
  async function recordPayment(e:React.FormEvent){
    e.preventDefault(); if(!db) return; setErr('');
    const amt = Number(pAmount);
    if(!pCustomer) return setErr('Select a customer.');
    if(!pShop) return setErr('Select a shop.');
    if(!(amt>0)) return setErr('Amount must be greater than 0.');
    const balance = customerBalance(db, pCustomer);
    if(amt > balance + 0.01) return setErr(`Amount is more than outstanding balance (${formatPKR(balance)}).`);
    setBusy(true);
    try {
      if (mode === 'supabase') {
        await recordUdharPayment({ customer_id: pCustomer, shop_id: pShop, payment_date: pDate, method: pMethod, amount: amt, reference: pRef || null, notes: pNote || 'Udhar payment received' });
        await refresh();
      } else {
        const next: DemoDB = JSON.parse(JSON.stringify(db));
        next.payments.push({ id: uid(), sale_id: null, customer_id: pCustomer, shop_id: pShop, payment_date: pDate, method: pMethod as any, amount: amt, reference: pRef||null, notes: pNote || 'Udhar payment received', created_at: new Date().toISOString() } as any);
        recomputeDuesDemo(next, [pCustomer]);
        persist(next);
      }
      setShowPay(false); setSelected(pCustomer);
    } catch (e:any) { setErr(e?.message || 'Could not save payment.'); }
    finally { setBusy(false); }
  }

  const ledgerRows = useMemo(() => {
    if (!db || !selected) return [] as LedgerRow[];
    const custDues = db.customer_dues.filter((d: any) => d.customer_id === selected);
    const entries: any[] = [];
    for (const d of custDues) {
      const sale = db.sales.find((s: any) => s.id === d.sale_id);
      const items = db.sale_items.filter((i: any) => i.sale_id === d.sale_id);
      const fishLines = items.map((i: any) => {
        const fish = db.fish_types.find((f: any) => f.id === i.fish_type_id);
        return { name: fish?.name || 'Fish', kg: Number(i.qty_kg || 0), rate: Number(i.rate_per_kg || 0) };
      });
      const fishParts = fishLines.map((fl: any) => `${fl.name} KG Rs./kg`);
      const totalKg = fishLines.reduce((a: number, i: any) => a + Number(i.kg), 0);
      const avgRate = totalKg > 0 ? fishLines.reduce((a: number, i: any) => a + Number(i.kg) * Number(i.rate), 0) / totalKg : 0;
      entries.push({
        key: `due_${d.id}`,
        date: sale?.sale_date || (d.opened_at || '').slice(0,10),
        created_at: d.opened_at || d.created_at || '',
        type: 'Udhar Purchase',
        shop: db.shops.find((s: any) => s.id === (sale?.shop_id || d.shop_id))?.name || '-',
        fish: fishParts.join(' | ') || '-',
        fishLines,
        kg: totalKg,
        rate: avgRate,
        arat: Number((sale as any)?.arat_amount ?? 0),
        debit: Number(d.original_due || 0),
        credit: 0,
        note: sale?.notes || '',
      });
    }
    const payments = db.payments.filter((p: any) => p.customer_id === selected && !p.sale_id);
    for (const p of payments) {
      const methodLabel = String(p.method || '').replace(/_/g, ' ');
      const cleanNotes = p.notes && p.notes !== 'Udhar payment received' ? p.notes : '';
      const noteParts = [cleanNotes || methodLabel || 'cash', p.reference ? `Ref: ${p.reference}` : ''].filter(Boolean);
      entries.push({
        key: `pay_${p.id}`,
        date: p.payment_date,
        created_at: (p as any).created_at || p.payment_date,
        type: 'Payment Received',
        shop: db.shops.find((s: any) => s.id === p.shop_id)?.name || '-',
        fish: '-',
        fishLines: [], kg: 0, rate: 0, arat: 0, debit: 0, credit: Number(p.amount || 0),
        note: noteParts.join(' ').trim(),
      });
    }
    entries.sort((a,b) => (a.date + a.created_at + a.key).localeCompare(b.date + b.created_at + b.key));
    let running = 0;
    const withBalance = entries.map(e => { running = running + e.debit - e.credit; return { ...e, balance: running } as LedgerRow; });
    return withBalance.filter(e => (!ledgerFrom || e.date >= ledgerFrom) && (!ledgerTo || e.date <= ledgerTo));
  }, [db, selected, ledgerFrom, ledgerTo]);

  useEffect(() => { setWaSelectedKeys([]); setWaEdited(null); setWaMode('recent'); setWaRecentCount(3); }, [selected]);
  useEffect(() => { setWaEdited(null); }, [waMode, waRecentCount, waSelectedKeys]);

  const selectedRows = useMemo(() => {
    if (waMode === 'selected') { const set = new Set(waSelectedKeys); return ledgerRows.filter(r => set.has(r.key)); }
    const n = Math.max(0, Number(waRecentCount) || 0);
    return n === 0 ? [] : ledgerRows.slice(-n);
  }, [ledgerRows, waMode, waRecentCount, waSelectedKeys]);

  function buildMessage(rows: LedgerRow[]) {
    if (!db || !selectedCustomer) return '';
    const settings = loadSettings();
    const bal = customerBalance(db, selectedCustomer.id);
    const latestRow = rows[rows.length - 1];
    const shopName = latestRow?.shop && latestRow.shop !== '-' ? latestRow.shop : (db.shops.map((s: any) => s.name).join(' / ') || 'All Shops');
    const mapped = rows.map((r) => {
      if (r.type === 'Udhar Purchase') {
        const fishText = r.fishLines.length ? r.fishLines.map(fl => `${fl.name} KG Rs./kg`).join(' | ') : (r.fish || 'Fish');
        const totalKg = r.fishLines.length ? r.fishLines.reduce((a, fl) => a + (Number(fl.kg) || 0), 0) : (Number(r.kg) || 0);
        const avgRate = r.fishLines.length ? (totalKg > 0 ? r.fishLines.reduce((a, fl) => a + ((Number(fl.kg) || 0) * (Number(fl.rate) || 0)), 0) / totalKg : (Number(r.rate) || 0)) : (Number(r.rate) || 0);
        return { type: 'sale' as const, date: r.date || '', shop: r.shop && r.shop !== '-' ? r.shop : '', fish: fishText, kg: cleanKg(totalKg), rate: money(avgRate), amount: money(r.debit), method: '', note: (r.note || '').trim(), balance: money(r.balance) };
      }
      const method = (r.note || 'cash').replace(/\s+/g, ' ').trim();
      return { type: 'payment' as const, date: r.date || '', shop: r.shop && r.shop !== '-' ? r.shop : '', fish: '', kg: '', rate: '', amount: money(r.credit), method: method || 'cash', note: method || 'cash', balance: money(r.balance) };
    });
    const parts = settings.udharWaParts || defaultUdharWaParts();
    return buildUdharWhatsAppMessage(parts, { businessName: settings.businessName || 'Ray International Fish Trader', customerName: selectedCustomer.name || '', balance: money(bal), date: latestRow?.date || todayISO(), shop: shopName, closing: 'Thank you.' }, mapped);
  }

  function refreshPreview() { setWaEdited(null); }
  function sendCustomerWhatsApp() {
    if (!db || !selectedCustomer) return;
    const text = waMessage;
    const phone = (selectedCustomer.phone || '').trim();
    if (normalizeWaPhone(phone)) { window.open(waLink(phone, text), '_blank'); return; }
    const entered = window.prompt('No phone number saved for this customer. Enter WhatsApp number (e.g. 923001234567) to open WhatsApp, or leave empty to copy the message:');
    if (entered && entered.trim()) { const link = waLink(entered.trim(), text); if (link) window.open(link, '_blank'); else alert('Invalid phone number.'); return; }
    navigator.clipboard.writeText(text).then(()=>alert('No number entered. Udhar message copied to clipboard.'));
  }
  function copyPreview() { navigator.clipboard.writeText(waMessage).then(()=>alert('WhatsApp message copied.')); }

  if (loading && !db) return <div className="text-slate-500">Loading...</div>;
  if (!db) return <div className="space-y-3"><div className="text-red-700 bg-red-50 border border-red-100 rounded p-3 text-sm">{err || 'No data loaded.'}</div><button onClick={refresh} className="px-3 py-2 border rounded-lg text-sm">Retry</button></div>;
  const totalUdhar = totalOutstandingUdhar(db);
  const customers = db.customers.map(c => ({ ...c, balance: customerBalance(db, c.id), is_archived: !!(c as any).is_archived }));
  const q = search.trim().toLowerCase();
  const filteredCustomers = customers.filter(c => {
    if (!showArchived && c.is_archived) return false;
    if (!q) return true;
    const hay = `${c.name} ${c.phone || ''} ${c.balance}`.toLowerCase();
    return hay.includes(q);
  }).sort((a,b)=> (Number(a.is_archived) - Number(b.is_archived)) || (b.balance - a.balance) || a.name.localeCompare(b.name));
  const selectedCustomer = selected ? db.customers.find(c=>c.id===selected) : null;
  const selectedBalance = selectedCustomer ? customerBalance(db, selectedCustomer.id) : 0;
  const waMessage = selectedCustomer ? (waEdited ?? buildMessage(selectedRows)) : '';
  const menuCustomer = menu ? customers.find(c => c.id === menu.id) || null : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customer Udhar (Khata)</h1>
          <p className="text-sm text-slate-500">Fast search for 400-500 customers. Open any khata, select entries, preview, then send manually on WhatsApp. {mode==='supabase' ? <span className="text-emerald-700 font-medium">Synced via Supabase (cross-device).</span> : <span className="text-amber-700 font-medium">Demo mode (local browser only).</span>}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={refresh} className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 px-3 py-2 rounded-lg text-sm"><RefreshCw size={16} className={busy||loading?'animate-spin':''}/>Refresh</button>
          <button onClick={()=>setShowAdd(true)} className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 px-3.5 py-2 rounded-lg text-sm font-medium"><Plus size={18}/>Add Customer</button>
          <button onClick={()=>openPay()} className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-2 rounded-lg text-sm font-medium"><Wallet size={18}/>Receive Payment</button>
        </div>
      </div>
      {err && <div className="text-sm text-red-700 bg-red-50 border border-red-100 rounded p-2.5">{err}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-5"><div className="text-sm text-rose-700 font-medium">Total Outstanding Udhar</div><div className="text-2xl font-bold text-rose-800 mt-1">{formatPKR(totalUdhar)}</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-5"><div className="text-sm text-slate-600 font-medium">Customers with Balance</div><div className="text-2xl font-bold text-slate-900 mt-1">{customers.filter(c=>c.balance>0.01).length}</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-5"><div className="text-sm text-slate-600 font-medium">Total Customers</div><div className="text-2xl font-bold text-slate-900 mt-1">{db.customers.length}</div></div>
      </div>
      {showAdd && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex justify-between mb-3"><h2 className="font-semibold">Add Customer</h2><button onClick={()=>setShowAdd(false)}><X size={18} className="text-slate-400"/></button></div>
          <form onSubmit={addCustomer} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Name *</label><input value={name} onChange={e=>setName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone (optional)</label><input value={phone} onChange={e=>setPhone(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="03xx-xxxxxxx"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Address</label><input value={address} onChange={e=>setAddress(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div className="sm:col-span-3 flex gap-2 items-center flex-wrap"><button disabled={busy} type="submit" className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?'Saving...':'Save Customer'}</button><button type="button" onClick={()=>{setShowAdd(false); setErr(''); setDupCustomerId(null);}} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button>{dupCustomerId && <button type="button" onClick={() => { setSelected(dupCustomerId); setShowAdd(false); setErr(''); setDupCustomerId(null); }} className="text-sm underline text-teal-700">Open existing customer</button>}</div>
          </form>
        </div>
      )}
      {showEdit && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex justify-between mb-3"><h2 className="font-semibold">Edit Customer (fix spelling / phone / notes)</h2><button onClick={()=>setShowEdit(false)}><X size={18} className="text-slate-400"/></button></div>
          <form onSubmit={saveEdit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Name *</label><input value={edName} onChange={e=>setEdName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" autoFocus /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Phone (optional)</label><input value={edPhone} onChange={e=>setEdPhone(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="03xx-xxxxxxx" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Address (optional)</label><input value={edAddress} onChange={e=>setEdAddress(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Notes (optional)</label><input value={edNotes} onChange={e=>setEdNotes(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
            <div className="sm:col-span-2 lg:col-span-4 flex gap-2 items-center flex-wrap">
              <button disabled={busy} type="submit" className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?'Saving...':'Save Changes'}</button>
              <button type="button" onClick={()=>{setShowEdit(false); setErr('');}} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button>
              <span className="text-xs text-slate-500">Changes apply immediately across sales, register, khata, and reports.</span>
            </div>
          </form>
        </div>
      )}
      {showPay && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex justify-between mb-3"><h2 className="font-semibold">Receive Udhar Payment</h2><button onClick={()=>setShowPay(false)}><X size={18} className="text-slate-400"/></button></div>
          <form onSubmit={recordPayment} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Customer * (type to search)</label><CustomerSearch customers={customers.filter((c:any)=>c.balance>0.001 && !c.is_archived) as any} value={pCustomer} onChange={setPCustomer} allowWalkIn={false} placeholder="Type customer name or phone..." />{pCustomer && <div className="text-xs text-rose-600 mt-1">Outstanding due: {formatPKR(customerBalance(db, pCustomer))}</div>}</div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Amount (Rs.) *</label><input type="number" step="0.01" min="0" inputMode="decimal" value={pAmount} onChange={e=>setPAmount(e.target.value)} className="w-full border rounded-lg px-3 py-2.5 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Date *</label><input type="date" value={pDate} onChange={e=>setPDate(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Payment Method</label><select value={pMethod} onChange={e=>setPMethod(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="cash">Cash</option><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="bank_transfer">Bank Transfer</option></select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Shop *</label><select value={pShop} onChange={e=>setPShop(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select</option>{db.shops.filter(s=>s.status==='active').map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Reference</label><input value={pRef} onChange={e=>setPRef(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="optional"/></div>
            <div className="sm:col-span-3"><label className="block text-sm font-medium text-slate-700 mb-1">Note (optional)</label><input value={pNote} onChange={e=>setPNote(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="e.g. Received by Ali"/></div>
            <div className="sm:col-span-3 flex gap-2"><button disabled={busy} type="submit" className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60">{busy?'Saving...':'Save Payment'}</button><button type="button" onClick={()=>setShowPay(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
          </form>
          <p className="text-xs text-slate-500 mt-2">Payments are applied to oldest open udhar first. Balance updates automatically and is saved in history. {mode==='supabase' ? 'Saved to Supabase (syncs across devices).' : 'Saved locally in demo mode.'}</p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden xl:col-span-1">
          <div className="px-5 py-4 border-b border-slate-100">
            <div className="flex items-center justify-between gap-2"><div><h2 className="font-semibold text-slate-800">Customers & Balances</h2><p className="text-xs text-slate-500">Type to filter instantly; press Enter to open the first match.</p></div><div className="text-xs text-slate-500">{filteredCustomers.length}/{customers.filter(c=>showArchived || !c.is_archived).length}</div></div>
            <div className="mt-3 relative"><Search size={15} className="absolute left-3 top-2.5 text-slate-400" /><input value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={(e)=>{ if(e.key==='Enter'){ e.preventDefault(); const first=filteredCustomers[0]; if(first) setSelected(first.id);} }} className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm" placeholder="Search name / phone / balance..."/></div>
            <div className="mt-2 flex items-center justify-between gap-2"><div className="text-[11px] text-slate-500">Archived customers are hidden by default.</div><label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none"><input type="checkbox" checked={showArchived} onChange={e=>setShowArchived(e.target.checked)} />Show Archived</label></div>
          </div>
          <div className="overflow-auto max-h-[560px]">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 sticky top-0"><tr><th className="text-left px-3 py-2.5">Customer</th><th className="text-right px-3 py-2.5 whitespace-nowrap">Outstanding</th><th className="w-10 px-2 py-2.5"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.map(c => (
                  <tr key={c.id} className={(selected===c.id?'bg-teal-50/60 ':'hover:bg-slate-50/60 ') + (c.is_archived ? 'opacity-75' : '')}>
                    <td className="px-3 py-2.5 min-w-0">
                      <button onClick={()=>setSelected(c.id)} className="block max-w-[190px] truncate text-left font-medium text-slate-800 hover:text-teal-700 underline-offset-2 hover:underline">{c.name}</button>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="truncate max-w-[150px]">{c.phone || 'No phone'}</span>
                        {c.is_archived && <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">Archived</span>}
                      </div>
                    </td>
                    <td className={"px-3 py-2.5 text-right font-semibold whitespace-nowrap " + (c.balance>0?'text-rose-700':'text-emerald-700')}>{formatPKR(c.balance)}</td>
                    <td className="px-2 py-2.5 text-right">
                      <button type="button" aria-label={`Actions for ${c.name}`} aria-haspopup="menu" aria-expanded={menu?.id===c.id} onClick={(e)=>toggleMenu(c.id, e)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent hover:border-slate-200 text-lg leading-none">⋮</button>
                    </td>
                  </tr>
                ))}
                {filteredCustomers.length === 0 && <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-500">{q ? <>No customer found for &quot;{search}&quot;.</> : (showArchived ? 'No customers found.' : 'No active customers found.')}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden xl:col-span-2">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="font-semibold text-slate-800 flex items-center gap-2"><History size={18} className="text-teal-700"/>Customer Ledger / Khata History</h2><p className="text-xs text-slate-500">{selectedCustomer ? (selectedCustomer.name + (selectedCustomer.phone ? ' ('+selectedCustomer.phone+')' : '') + (selectedCustomer.address ? ' • ' + selectedCustomer.address : '') + (selectedCustomer.notes ? ' • ' + selectedCustomer.notes : '') + ' — full date-wise history') : 'Click a customer name to view full history.'}</p></div>
            {selectedCustomer && (<div className="flex items-center gap-2 flex-wrap"><div className="text-sm">Outstanding: <span className="font-bold text-rose-700">{formatPKR(selectedBalance)}</span></div>{waEdited !== null && <button onClick={refreshPreview} className="px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">Reset preview</button>}<button onClick={sendCustomerWhatsApp} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm border border-green-300 text-green-700 rounded-lg hover:bg-green-50"><MessageCircle size={15}/>Send on WhatsApp</button></div>)}
          </div>
          {selectedCustomer && (<div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3"><div><label className="block text-xs text-slate-500 mb-1">From</label><input type="date" value={ledgerFrom} onChange={e=>setLedgerFrom(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" /></div><div><label className="block text-xs text-slate-500 mb-1">To</label><input type="date" value={ledgerTo} onChange={e=>setLedgerTo(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" /></div><div className="flex items-end"><button onClick={()=>{setLedgerFrom(''); setLedgerTo('');}} className="px-3 py-2 text-sm border rounded-lg hover:bg-slate-50">Clear</button></div></div>)}
          {selectedCustomer && (
            <div className="p-4 border-b border-slate-100 bg-slate-50/60 space-y-3">
              <div className="flex flex-col lg:flex-row gap-3 lg:items-end lg:justify-between">
                <div><div className="text-sm font-medium text-slate-800">WhatsApp message entries (select what to send)</div><div className="text-xs text-slate-500">Choose recent entries or manually tick specific rows. Message uses this selected customer only.</div></div>
                <div className="flex flex-wrap gap-2 items-center">
                  <label className="text-xs text-slate-600 inline-flex items-center gap-2"><input type="radio" checked={waMode==='recent'} onChange={()=>setWaMode('recent')} />Recent</label>
                  <select value={waRecentCount} onChange={e=>setWaRecentCount(Number(e.target.value))} disabled={waMode!=='recent'} className="border rounded-lg px-2 py-1.5 text-sm disabled:opacity-50">{[1,2,3,5,8,10].map(n => <option key={n} value={n}>Last {n}</option>)}</select>
                  <label className="text-xs text-slate-600 inline-flex items-center gap-2 ml-2"><input type="radio" checked={waMode==='selected'} onChange={()=>setWaMode('selected')} />Manually selected</label>
                  <button onClick={()=>{setWaMode('selected'); setWaSelectedKeys(ledgerRows.map(r=>r.key));}} className="px-2.5 py-1.5 text-xs border rounded-lg hover:bg-white">Select all (filtered)</button>
                  <button onClick={()=>{setWaMode('selected'); setWaSelectedKeys([]);}} className="px-2.5 py-1.5 text-xs border rounded-lg hover:bg-white">Clear</button>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1"><div className="text-xs font-medium text-slate-700">Live WhatsApp preview (updates with selection)</div><button onClick={copyPreview} className="inline-flex items-center gap-1 text-xs px-2 py-1 border rounded hover:bg-white"><Copy size={12}/>Copy message</button></div>
                  <textarea value={waMessage} onChange={e=>setWaEdited(e.target.value)} rows={10} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono bg-white" />
                  <div className="text-[11px] text-slate-500 mt-1">You can edit the text before sending. Sending is manual only (button click).</div>
                </div>
                <div className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg p-3"><div className="font-medium text-slate-800 mb-1">Will include ({selectedRows.length} entries)</div><div className="max-h-44 overflow-auto space-y-1">{selectedRows.map(r => (<div key={r.key} className="truncate"><span className="text-slate-400">•</span> {r.date} — {r.type === 'Udhar Purchase' ? ('Udhar Rs. ' + money(r.debit)) : ('Payment Rs. ' + money(r.credit))}</div>))}{selectedRows.length === 0 && <div className="text-slate-500">No entries selected.</div>}</div></div>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[1040px]">
              <thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-3 py-3">WA</th><th className="text-left px-3 py-3">Date</th><th className="text-left px-3 py-3">Type</th><th className="text-left px-3 py-3">Shop</th><th className="text-left px-3 py-3">Fish / Detail</th><th className="text-right px-3 py-3">KG</th><th className="text-right px-3 py-3">Rate</th><th className="text-right px-3 py-3">Udhar Added</th><th className="text-right px-3 py-3">Payment Received</th><th className="text-right px-3 py-3">Balance</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {!selectedCustomer && <tr><td colSpan={10} className="px-4 py-10 text-center text-slate-500">Select a customer to see full khata history.</td></tr>}
                {selectedCustomer && ledgerRows.length === 0 && <tr><td colSpan={10} className="px-4 py-10 text-center text-slate-500">No udhar/purchase/payment history for this customer.</td></tr>}
                {selectedCustomer && ledgerRows.map((r) => {
                  const checked = waMode === 'selected' ? waSelectedKeys.includes(r.key) : selectedRows.some(x=>x.key===r.key);
                  return (<tr key={r.key} className="hover:bg-slate-50/50"><td className="px-3 py-2.5"><input type="checkbox" checked={checked} onChange={(e) => { const current = waMode === 'selected' ? waSelectedKeys : selectedRows.map(x => x.key); setWaMode('selected'); setWaSelectedKeys(e.target.checked ? Array.from(new Set([...current, r.key])) : current.filter(k => k !== r.key)); }} title="Include this entry in WhatsApp message" /></td><td className="px-3 py-2.5 text-slate-700">{r.date}</td><td className="px-3 py-2.5"><span className={"inline-flex px-2 py-0.5 rounded-full text-xs font-medium " + (r.type==='Payment Received' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700')}>{r.type}</span></td><td className="px-3 py-2.5">{r.shop}</td><td className="px-3 py-2.5 text-slate-700"><div>{r.fish}</div>{r.note && <div className="text-[11px] text-slate-500">{r.note}</div>}</td><td className="px-3 py-2.5 text-right">{r.kg ? (cleanKg(r.kg) + ' KG') : '-'}</td><td className="px-3 py-2.5 text-right">{r.rate ? ('Rs.' + money(r.rate) + '/kg') : '-'}</td><td className="px-3 py-2.5 text-right text-rose-700 font-medium">{r.debit ? ('Rs. ' + money(r.debit)) : '-'}</td><td className="px-3 py-2.5 text-right text-emerald-700 font-medium">{r.credit ? ('Rs. ' + money(r.credit)) : '-'}</td><td className="px-3 py-2.5 text-right font-semibold">Rs. {money(r.balance)}</td></tr>);
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {menu && menuCustomer && (
        <>
          <div className="fixed inset-0 z-40" onClick={()=>setMenu(null)} />
          <div role="menu" aria-label={`Actions for ${menuCustomer.name}`} className="fixed z-50 w-56 rounded-xl border border-slate-200 bg-white shadow-xl py-1.5 text-sm" style={{ left: menu.left, top: menu.top }}>
            <div className="px-3 py-1.5 text-xs font-semibold text-slate-600 truncate border-b border-slate-100 mb-1">{menuCustomer.name}</div>
            <button type="button" role="menuitem" disabled={busy || menuCustomer.balance <= 0.01 || menuCustomer.is_archived} onClick={()=>{ setMenu(null); openPay(menuCustomer.id); }} className="w-full flex items-center gap-2 px-3 py-2 text-left text-slate-700 hover:bg-teal-50 hover:text-teal-800 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-transparent">
              <Wallet size={15}/>Receive Payment
            </button>
            <button type="button" role="menuitem" disabled={busy} onClick={()=>{ setMenu(null); openEdit(menuCustomer); }} className="w-full flex items-center gap-2 px-3 py-2 text-left text-slate-700 hover:bg-slate-50 disabled:opacity-45">
              <Pencil size={15}/>Edit Details
            </button>
            {menuCustomer.is_archived ? (
              <button type="button" role="menuitem" disabled={busy} onClick={()=>{ setMenu(null); restoreCustomer(menuCustomer.id); }} className="w-full flex items-center gap-2 px-3 py-2 text-left text-emerald-700 hover:bg-emerald-50 disabled:opacity-45">
                <RotateCcw size={15}/>Restore
              </button>
            ) : (
              <div>
                <button type="button" role="menuitem" disabled={busy || menuCustomer.balance > 0.01} onClick={()=>{ setMenu(null); archiveCustomer(menuCustomer.id); }} className="w-full flex items-center gap-2 px-3 py-2 text-left text-amber-700 hover:bg-amber-50 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-transparent">
                  <Archive size={15}/>Archive
                </button>
                {menuCustomer.balance > 0.01 && <div className="px-9 pb-1.5 text-[10px] text-slate-400">Clear balance to archive</div>}
              </div>
            )}
            <div className="border-t border-slate-100 mt-1 pt-1">
              <button type="button" role="menuitem" disabled={busy} onClick={()=>{ setMenu(null); deleteCustomer(menuCustomer.id); }} className="w-full flex items-center gap-2 px-3 py-2 text-left text-rose-700 hover:bg-rose-50 font-medium disabled:opacity-45">
                <Trash2 size={15}/>Delete Permanently
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
