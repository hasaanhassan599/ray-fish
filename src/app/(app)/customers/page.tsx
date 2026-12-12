"use client";
import { useEffect, useMemo, useState } from 'react';
import { loadDemo, saveDemo, uid, totalOutstandingUdhar, customerBalance, waLink, normalizeWaPhone, loadSettings, findCustomerByName, buildUdharWhatsAppMessage, defaultUdharWaParts } from '@/lib/store';
import type { DemoDB } from '@/lib/store';
import { formatPKR, todayISO } from '@/lib/format';
import { Plus, X, Wallet, History, Search, Copy, MessageCircle } from 'lucide-react';

function cleanKg(n: number) {
  const v = Number(n || 0);
  if (!Number.isFinite(v)) return '0';
  // remove trailing zeros (13.000 -> 13, 13.500 -> 13.5)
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
  const [showAdd, setShowAdd] = useState(false);
  const [showPay, setShowPay] = useState(false);
  const [err, setErr] = useState('');
  const [dupCustomerId, setDupCustomerId] = useState<string | null>(null);
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [address, setAddress] = useState('');
  const [pCustomer, setPCustomer] = useState(''); const [pAmount, setPAmount] = useState(''); const [pDate, setPDate] = useState(todayISO()); const [pMethod, setPMethod] = useState('cash'); const [pShop, setPShop] = useState(''); const [pRef, setPRef] = useState(''); const [pNote, setPNote] = useState('');
  const [selected, setSelected] = useState<string|null>(null);
  const [ledgerFrom, setLedgerFrom] = useState('');
  const [ledgerTo, setLedgerTo] = useState('');

  // for 400-500 customers
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  // WhatsApp selection/preview
  const [waMode, setWaMode] = useState<'recent'|'selected'>('recent');
  const [waRecentCount, setWaRecentCount] = useState<number>(3);
  const [waSelectedKeys, setWaSelectedKeys] = useState<string[]>([]);
  // null = auto-generated from current selection; a string = user edited preview text
  const [waEdited, setWaEdited] = useState<string | null>(null);

  useEffect(()=>{ setDb(loadDemo()); },[]);
  function persist(n:DemoDB){ setDb({...n}); saveDemo(n); }

  function addCustomer(e:React.FormEvent){
    e.preventDefault(); if(!db) return; setErr(''); setDupCustomerId(null);
    if(!name.trim()) return setErr('Customer name is required.');
    const existing = findCustomerByName(db, name);
    if (existing) { setDupCustomerId(existing.id); return setErr(existing.is_archived ? 'This member already exists (archived). Restore the existing customer instead of adding a duplicate.' : 'This member is already added.'); }
    const next: DemoDB = JSON.parse(JSON.stringify(db));
    next.customers.push({ id: uid(), name: name.trim(), phone: phone.trim()||null, address: address||null, notes: null, is_active: true, is_archived: false } as any);
    persist(next); setShowAdd(false); setName(''); setPhone(''); setAddress('');
  }

  function archiveCustomer(id: string) {
    if (!db) return;
    const c = db.customers.find((x: any) => x.id === id);
    if (!c) return;
    const bal = customerBalance(db, id);
    if (bal > 0.01) {
      alert(`Cannot archive "${c.name}" because outstanding balance is ${formatPKR(bal)}. Clear the balance first.`);
      return;
    }
    if (!confirm(`Archive "${c.name}"? This will hide them from the default list. Financial/ledger history will NOT be deleted and can be restored later.`)) return;
    const next: DemoDB = JSON.parse(JSON.stringify(db));
    const target = next.customers.find((x: any) => x.id === id);
    if (!target) return;
    target.is_archived = true;
    persist(next);
  }

  function restoreCustomer(id: string) {
    if (!db) return;
    const next: DemoDB = JSON.parse(JSON.stringify(db));
    const target = next.customers.find((x: any) => x.id === id);
    if (!target) return;
    target.is_archived = false;
    persist(next);
  }

  function openPay(customerId?: string){
    if(!db) return; setErr(''); setPCustomer(customerId||''); setPAmount(''); setPDate(todayISO()); setPMethod('cash'); setPShop(db.shops.find(s=>s.status==='active')?.id||''); setPRef(''); setPNote(''); setShowPay(true);
  }

  function recordPayment(e:React.FormEvent){
    e.preventDefault(); if(!db) return; setErr('');
    const amt = Number(pAmount);
    if(!pCustomer) return setErr('Select a customer.');
    if(!pShop) return setErr('Select a shop.');
    if(!(amt>0)) return setErr('Amount must be greater than 0.');
    const balance = customerBalance(db, pCustomer);
    if(amt > balance + 0.01) return setErr(`Amount is more than outstanding balance (${formatPKR(balance)}).`);
    const next: DemoDB = JSON.parse(JSON.stringify(db));
    next.payments.push({ id: uid(), sale_id: null, customer_id: pCustomer, shop_id: pShop, payment_date: pDate, method: pMethod as any, amount: amt, reference: pRef||null, notes: pNote || 'Udhar payment received', created_at: new Date().toISOString() } as any);
    let remaining = amt;
    const dues = next.customer_dues.filter((d:any) => d.customer_id===pCustomer && Number(d.balance_due) > 0).sort((a:any,b:any)=> (a.opened_at||a.created_at||'').localeCompare(b.opened_at||b.created_at||''));
    for(const d of dues as any[]){
      if(remaining <= 0.001) break;
      const pay = Math.min(remaining, Number(d.balance_due));
      d.amount_paid = Number(d.amount_paid) + pay;
      d.balance_due = Number(d.balance_due) - pay;
      if(d.balance_due <= 0.01){ d.balance_due = 0; d.status = 'closed'; d.closed_at = new Date().toISOString(); }
      remaining -= pay;
    }
    persist(next); setShowPay(false); setSelected(pCustomer);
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
      const fishParts = fishLines.map((fl: any) => `${fl.name} ${cleanKg(fl.kg)}KG Rs.${money(fl.rate)}/kg`);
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
        arat: Number(sale?.arat_amount ?? 0),
        debit: Number(d.original_due || 0),
        credit: 0,
        note: sale?.notes || '',
      });
    }
    const payments = db.payments.filter((p: any) => p.customer_id === selected && !p.sale_id);
    for (const p of payments) {
      const methodLabel = String(p.method || '').replace(/_/g, ' ');
      const cleanNotes = p.notes && p.notes !== 'Udhar payment received' ? p.notes : '';
      const noteParts = [cleanNotes || methodLabel || 'cash', p.reference ? `ref:${p.reference}` : ''].filter(Boolean);
      entries.push({
        key: `pay_${p.id}`,
        date: p.payment_date,
        created_at: (p as any).created_at || p.payment_date,
        type: 'Payment Received',
        shop: db.shops.find((s: any) => s.id === p.shop_id)?.name || '-',
        fish: '-',
        fishLines: [],
        kg: 0,
        rate: 0,
        arat: 0,
        debit: 0,
        credit: Number(p.amount || 0),
        note: noteParts.join(' ').trim(),
      });
    }
    entries.sort((a,b) => (a.date + a.created_at + a.key).localeCompare(b.date + b.created_at + b.key));
    let running = 0;
    const withBalance = entries.map(e => {
      running = running + e.debit - e.credit;
      return { ...e, balance: running } as LedgerRow;
    });
    return withBalance.filter(e => (!ledgerFrom || e.date >= ledgerFrom) && (!ledgerTo || e.date <= ledgerTo));
  }, [db, selected, ledgerFrom, ledgerTo]);

  // reset selection when customer changes
  useEffect(() => {
    setWaSelectedKeys([]);
    setWaEdited(null);
    setWaMode('recent');
    setWaRecentCount(3);
  }, [selected]);

  // discard manual edits whenever the chosen entries change, so the preview always reflects reality
  useEffect(() => {
    setWaEdited(null);
  }, [waMode, waRecentCount, waSelectedKeys]);

  const selectedRows = useMemo(() => {
    if (waMode === 'selected') {
      const set = new Set(waSelectedKeys);
      return ledgerRows.filter(r => set.has(r.key));
    }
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
        const fishText = r.fishLines.length
          ? r.fishLines.map(fl => `${fl.name} ${cleanKg(fl.kg)}KG Rs.${money(fl.rate)}/kg`).join(' | ')
          : (r.fish || 'Fish');
        const totalKg = r.fishLines.length ? r.fishLines.reduce((a, fl) => a + (Number(fl.kg) || 0), 0) : (Number(r.kg) || 0);
        const avgRate = r.fishLines.length
          ? (totalKg > 0 ? r.fishLines.reduce((a, fl) => a + ((Number(fl.kg) || 0) * (Number(fl.rate) || 0)), 0) / totalKg : (Number(r.rate) || 0))
          : (Number(r.rate) || 0);
        return {
          type: 'sale' as const,
          date: r.date || '',
          shop: r.shop && r.shop !== '-' ? r.shop : '',
          fish: fishText,
          kg: cleanKg(totalKg),
          rate: money(avgRate),
          amount: money(r.debit),
          method: '',
          note: (r.note || '').trim(),
          balance: money(r.balance),
        };
      }
      const method = (r.note || 'cash').replace(/\s+/g, ' ').trim();
      return {
        type: 'payment' as const,
        date: r.date || '',
        shop: r.shop && r.shop !== '-' ? r.shop : '',
        fish: '',
        kg: '',
        rate: '',
        amount: money(r.credit),
        method: method || 'cash',
        note: method || 'cash',
        balance: money(r.balance),
      };
    });

    const parts = settings.udharWaParts || defaultUdharWaParts();
    return buildUdharWhatsAppMessage(parts, {
      businessName: settings.businessName || 'Ray International Fish Trader',
      customerName: selectedCustomer.name || '',
      balance: money(bal),
      date: latestRow?.date || todayISO(),
      shop: shopName,
      closing: 'Thank you.',
    }, mapped);
  }

  function refreshPreview() {
    setWaEdited(null);
  }

  function sendCustomerWhatsApp() {
    if (!db || !selectedCustomer) return;
    const text = waMessage;
    const phone = (selectedCustomer.phone || '').trim();
    if (normalizeWaPhone(phone)) { window.open(waLink(phone, text), '_blank'); return; }
    const entered = window.prompt('No phone number saved for this customer. Enter WhatsApp number (e.g. 923001234567) to open WhatsApp, or leave empty to copy the message:');
    if (entered && entered.trim()) {
      const link = waLink(entered.trim(), text);
      if (link) window.open(link, '_blank'); else alert('Invalid phone number.');
      return;
    }
    navigator.clipboard.writeText(text).then(()=>alert('No number entered. Udhar message copied to clipboard.'));
  }

  function copyPreview() {
    navigator.clipboard.writeText(waMessage).then(()=>alert('WhatsApp message copied.'));
  }

  if(!db) return <div>Loading...</div>;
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customer Udhar (Khata)</h1>
          <p className="text-sm text-slate-500">Fast search for 400-500 customers. Open any khata, select entries, preview, then send manually on WhatsApp.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={()=>setShowAdd(true)} className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 px-4 py-2.5 rounded-lg text-sm font-medium"><Plus size={18}/>Add Customer</button>
          <button onClick={()=>openPay()} className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 rounded-lg text-sm font-medium"><Wallet size={18}/>Receive Payment</button>
        </div>
      </div>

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
            {err && (
              <div className="sm:col-span-3 text-sm text-red-700 bg-red-50 border border-red-100 rounded p-2 flex flex-wrap items-center gap-2">
                <span>{err}</span>
                {dupCustomerId && <button type="button" onClick={() => { setSelected(dupCustomerId); setShowAdd(false); setErr(''); setDupCustomerId(null); }} className="underline font-medium">Open existing customer</button>}
              </div>
            )}
            <div className="sm:col-span-3 flex gap-2"><button type="submit" className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium">Save Customer</button><button type="button" onClick={()=>{setShowAdd(false); setErr(''); setDupCustomerId(null);}} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
          </form>
        </div>
      )}

      {showPay && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex justify-between mb-3"><h2 className="font-semibold">Receive Udhar Payment</h2><button onClick={()=>setShowPay(false)}><X size={18} className="text-slate-400"/></button></div>
          <form onSubmit={recordPayment} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Customer *</label><select value={pCustomer} onChange={e=>setPCustomer(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select customer</option>{customers.filter(c=>c.balance>0.001 && !c.is_archived).sort((a,b)=>a.name.localeCompare(b.name)).map(c=><option key={c.id} value={c.id}>{c.name} (Due: {formatPKR(c.balance)})</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Amount (Rs.) *</label><input type="number" step="0.01" min="0" value={pAmount} onChange={e=>setPAmount(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Date *</label><input type="date" value={pDate} onChange={e=>setPDate(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"/></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Payment Method</label><select value={pMethod} onChange={e=>setPMethod(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="cash">Cash</option><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="bank_transfer">Bank Transfer</option></select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Shop *</label><select value={pShop} onChange={e=>setPShop(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select</option>{db.shops.filter(s=>s.status==='active').map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Reference</label><input value={pRef} onChange={e=>setPRef(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="optional"/></div>
            <div className="sm:col-span-3"><label className="block text-sm font-medium text-slate-700 mb-1">Note (optional)</label><input value={pNote} onChange={e=>setPNote(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="e.g. Received by Ali"/></div>
            {err && <div className="sm:col-span-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded p-2">{err}</div>}
            <div className="sm:col-span-3 flex gap-2"><button type="submit" className="bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium">Save Payment</button><button type="button" onClick={()=>setShowPay(false)} className="px-4 py-2 rounded-lg text-sm border border-slate-300">Cancel</button></div>
          </form>
          <p className="text-xs text-slate-500 mt-2">Payments are applied to oldest open udhar first. Balance updates automatically and is saved in history.</p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden xl:col-span-1">
          <div className="px-5 py-4 border-b border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold text-slate-800">Customers & Balances</h2>
                <p className="text-xs text-slate-500">Type to filter instantly; press Enter to open the first match.</p>
              </div>
              <div className="text-xs text-slate-500">{filteredCustomers.length}/{customers.filter(c=>showArchived || !c.is_archived).length}</div>
            </div>
            <div className="mt-3 relative">
              <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                value={search}
                onChange={e=>setSearch(e.target.value)}
                onKeyDown={(e)=>{
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const first = filteredCustomers[0];
                    if (first) setSelected(first.id);
                  }
                }}
                autoFocus
                className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm"
                placeholder="Search name / phone / balance..."
              />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="text-[11px] text-slate-500">Archived customers are hidden by default.</div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input type="checkbox" checked={showArchived} onChange={e=>setShowArchived(e.target.checked)} />
                Show Archived
              </label>
            </div>
          </div>
          <div className="overflow-auto max-h-[560px]">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 sticky top-0"><tr><th className="text-left px-4 py-3">Customer</th><th className="text-right px-4 py-3">Outstanding</th><th className="text-right px-4 py-3">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.map(c => (
                  <tr key={c.id} className={`${selected===c.id?'bg-teal-50/60':''} ${c.is_archived ? 'opacity-75' : ''}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button onClick={()=>setSelected(c.id)} className="text-left font-medium text-slate-800 hover:text-teal-700 underline-offset-2 hover:underline">{c.name}</button>
                        {c.is_archived && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">Archived</span>}
                      </div>
                      <div className="text-[11px] text-slate-500">{c.phone||''}</div>
                    </td>
                    <td className={`px-4 py-3 text-right font-semibold ${c.balance>0?'text-rose-700':'text-emerald-700'}`}>{formatPKR(c.balance)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1.5 flex-wrap">
                        {c.balance>0.01 && !c.is_archived && <button onClick={()=>openPay(c.id)} className="text-xs px-2.5 py-1.5 rounded border border-teal-300 text-teal-700 hover:bg-teal-50">Receive</button>}
                        {c.is_archived ? (
                          <button onClick={()=>restoreCustomer(c.id)} className="text-xs px-2.5 py-1.5 rounded border border-emerald-300 text-emerald-700 hover:bg-emerald-50">Restore</button>
                        ) : (
                          c.balance > 0.01 ? (
                            <span className="text-[11px] px-2 py-1.5 rounded border border-slate-200 text-slate-500 bg-slate-50" title="Outstanding balance must be 0 before archiving">Clear balance to archive</span>
                          ) : (
                            <button
                              onClick={()=>archiveCustomer(c.id)}
                              title="Archive customer (history will be kept)"
                              className="text-xs px-2.5 py-1.5 rounded border border-amber-300 text-amber-700 hover:bg-amber-50"
                            >Archive</button>
                          )
                        )}
                      </div>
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
            <div>
              <h2 className="font-semibold text-slate-800 flex items-center gap-2"><History size={18} className="text-teal-700"/>Customer Ledger / Khata History</h2>
              <p className="text-xs text-slate-500">{selectedCustomer ? `${selectedCustomer.name} ${selectedCustomer.phone?`(${selectedCustomer.phone})`:''} — full date-wise history` : 'Click a customer name to view full history.'}</p>
            </div>
            {selectedCustomer && (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="text-sm">Outstanding: <span className="font-bold text-rose-700">{formatPKR(selectedBalance)}</span></div>
                {waEdited !== null && <button onClick={refreshPreview} className="px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">Reset preview</button>}
                <button onClick={sendCustomerWhatsApp} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm border border-green-300 text-green-700 rounded-lg hover:bg-green-50"><MessageCircle size={15}/>Send on WhatsApp</button>
              </div>
            )}
          </div>

          {selectedCustomer && (
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
              <div><label className="block text-xs text-slate-500 mb-1">From</label><input type="date" value={ledgerFrom} onChange={e=>setLedgerFrom(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs text-slate-500 mb-1">To</label><input type="date" value={ledgerTo} onChange={e=>setLedgerTo(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" /></div>
              <div className="flex items-end"><button onClick={()=>{setLedgerFrom(''); setLedgerTo('');}} className="px-3 py-2 text-sm border rounded-lg hover:bg-slate-50">Clear</button></div>
            </div>
          )}

          {selectedCustomer && (
            <div className="p-4 border-b border-slate-100 bg-slate-50/60 space-y-3">
              <div className="flex flex-col lg:flex-row gap-3 lg:items-end lg:justify-between">
                <div>
                  <div className="text-sm font-medium text-slate-800">WhatsApp message entries (select what to send)</div>
                  <div className="text-xs text-slate-500">Choose recent entries or manually tick specific rows. Message uses this selected customer only.</div>
                </div>
                <div className="flex flex-wrap gap-2 items-center">
                  <label className="text-xs text-slate-600 inline-flex items-center gap-2"><input type="radio" checked={waMode==='recent'} onChange={()=>setWaMode('recent')} />Recent</label>
                  <select value={waRecentCount} onChange={e=>setWaRecentCount(Number(e.target.value))} disabled={waMode!=='recent'} className="border rounded-lg px-2 py-1.5 text-sm disabled:opacity-50">
                    {[1,2,3,5,8,10].map(n => <option key={n} value={n}>Last {n}</option>)}
                  </select>
                  <label className="text-xs text-slate-600 inline-flex items-center gap-2 ml-2"><input type="radio" checked={waMode==='selected'} onChange={()=>setWaMode('selected')} />Manually selected</label>
                  <button onClick={()=>{setWaMode('selected'); setWaSelectedKeys(ledgerRows.map(r=>r.key));}} className="px-2.5 py-1.5 text-xs border rounded-lg hover:bg-white">Select all (filtered)</button>
                  <button onClick={()=>{setWaMode('selected'); setWaSelectedKeys([]);}} className="px-2.5 py-1.5 text-xs border rounded-lg hover:bg-white">Clear</button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <div className="text-xs font-medium text-slate-700">Live WhatsApp preview (updates with selection)</div>
                    <button onClick={copyPreview} className="inline-flex items-center gap-1 text-xs px-2 py-1 border rounded hover:bg-white"><Copy size={12}/>Copy message</button>
                  </div>
                  <textarea value={waMessage} onChange={e=>setWaEdited(e.target.value)} rows={10} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono bg-white" />
                  <div className="text-[11px] text-slate-500 mt-1">You can edit the text before sending. Sending is manual only (button click).</div>
                </div>
                <div className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg p-3">
                  <div className="font-medium text-slate-800 mb-1">Will include ({selectedRows.length} entries)</div>
                  <div className="max-h-44 overflow-auto space-y-1">
                    {selectedRows.map(r => (
                      <div key={r.key} className="truncate"><span className="text-slate-400">•</span> {r.date} — {r.type === 'Udhar Purchase' ? `Udhar Rs. ${money(r.debit)}` : `Payment Rs. ${money(r.credit)}`}</div>
                    ))}
                    {selectedRows.length === 0 && <div className="text-slate-500">No entries selected.</div>}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[1040px]">
              <thead className="bg-slate-50 text-slate-600"><tr>
                <th className="text-left px-3 py-3">WA</th>
                <th className="text-left px-3 py-3">Date</th>
                <th className="text-left px-3 py-3">Type</th>
                <th className="text-left px-3 py-3">Shop</th>
                <th className="text-left px-3 py-3">Fish / Detail</th>
                <th className="text-right px-3 py-3">KG</th>
                <th className="text-right px-3 py-3">Rate</th>
                <th className="text-right px-3 py-3">Udhar Added</th>
                <th className="text-right px-3 py-3">Payment Received</th>
                <th className="text-right px-3 py-3">Balance</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {!selectedCustomer && <tr><td colSpan={10} className="px-4 py-10 text-center text-slate-500">Select a customer to see full khata history.</td></tr>}
                {selectedCustomer && ledgerRows.length === 0 && <tr><td colSpan={10} className="px-4 py-10 text-center text-slate-500">No udhar/purchase/payment history for this customer.</td></tr>}
                {selectedCustomer && ledgerRows.map((r) => {
                  const checked = waMode === 'selected' ? waSelectedKeys.includes(r.key) : selectedRows.some(x=>x.key===r.key);
                  return (
                  <tr key={r.key} className="hover:bg-slate-50/50">
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const current = waMode === 'selected' ? waSelectedKeys : selectedRows.map(x => x.key);
                          setWaMode('selected');
                          setWaSelectedKeys(e.target.checked ? Array.from(new Set([...current, r.key])) : current.filter(k => k !== r.key));
                        }}
                        title="Include this entry in WhatsApp message"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{r.date}</td>
                    <td className="px-3 py-2.5"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${r.type==='Payment Received' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{r.type}</span></td>
                    <td className="px-3 py-2.5">{r.shop}</td>
                    <td className="px-3 py-2.5 text-slate-700"><div>{r.fish}</div>{r.note && <div className="text-[11px] text-slate-500">{r.note}</div>}</td>
                    <td className="px-3 py-2.5 text-right">{r.kg ? `${cleanKg(r.kg)} KG` : '-'}</td>
                    <td className="px-3 py-2.5 text-right">{r.rate ? `Rs.${money(r.rate)}/kg` : '-'}</td>
                    <td className="px-3 py-2.5 text-right text-rose-700 font-medium">{r.debit ? `Rs. ${money(r.debit)}` : '-'}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-700 font-medium">{r.credit ? `Rs. ${money(r.credit)}` : '-'}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">Rs. {money(r.balance)}</td>
                  </tr>
                );})}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
