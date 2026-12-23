"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from 'react';
import { getMode, loadDb, updateShop } from '@/lib/db';
import { resetDemo, loadDemo, saveDemo, loadSettings, saveSettings, defaultSettings } from '@/lib/store';
import type { DemoDB, AppSettings } from '@/lib/store';
import { isSupabaseConfigured } from '@/lib/supabase-browser';
import BrandLogo from '@/components/BrandLogo';
import DemoMigration from '@/components/DemoMigration';

export default function SettingsPage() {
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [settings, setSettings] = useState<AppSettings>(defaultSettings());
  const [db, setDb] = useState<DemoDB | null>(null);
  const [shop97, setShop97] = useState('');
  const [shop98, setShop98] = useState('');
  const mode = getMode();
  const configured = isSupabaseConfigured();

  useEffect(() => {
    setSettings(loadSettings());
    (async () => { try { const d = await loadDb(); setDb(d); setShop97(d.shops[0]?.name || 'Shop 97'); setShop98(d.shops[1]?.name || 'Shop 98'); } catch { const d = loadDemo(); setDb(d); setShop97(d.shops[0]?.name || 'Shop 97'); setShop98(d.shops[1]?.name || 'Shop 98'); } })();
  }, []);

  function handleResetDemo() {
    if (!confirm('Reset demo data? This will erase local demo sales/expenses/etc. and restore sample data. This does NOT affect Supabase.')) return;
    resetDemo();
    loadDemo();
    setMsg('Demo data was reset. Refresh pages to see sample data.');
    setErr('');
  }

  function exportDemo() {
    const data = localStorage.getItem('fishbiz_demo_v1') || '{}';
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `fishbiz-demo-backup-${new Date().toISOString().slice(0,10)}.json`; a.click();
    URL.revokeObjectURL(url);
  }

  function readImageFile(file: File, onLoad: (dataUrl: string) => void) {
    if (!file.type.startsWith('image/')) { setErr('Please select an image file.'); return; }
    if (file.size > 1024 * 1024 * 1.5) { setErr('Image is too large. Please use an image under 1.5 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => onLoad(String(reader.result || ''));
    reader.onerror = () => setErr('Could not read the image file.');
    reader.readAsDataURL(file);
  }

  async function saveAll(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setMsg('');
    const name = settings.businessName.trim() || 'Ray International Fish Trader';
    saveSettings({ ...settings, businessName: name });
    if (db) {
      const next: DemoDB = JSON.parse(JSON.stringify(db));
      const n1 = shop97.trim() || next.shops[0]?.name || 'Shop 97';
      const n2 = shop98.trim() || next.shops[1]?.name || 'Shop 98';
      try {
        if (mode === 'supabase') {
          if (next.shops[0]?.id) await updateShop(next.shops[0].id, { name: n1 });
          if (next.shops[1]?.id) await updateShop(next.shops[1].id, { name: n2 });
          const fresh = await loadDb(); setDb(fresh);
        } else {
          if (next.shops[0]) next.shops[0].name = n1;
          if (next.shops[1]) next.shops[1].name = n2;
          saveDemo(next); setDb(next);
        }
        setSettings(loadSettings());
        setMsg('Business & profile settings saved. Changes are live across the app.');
      } catch (e:any) {
        setErr(e?.message || 'Failed to save shop names.');
      }
    } else {
      setSettings(loadSettings());
      setMsg('Business & profile settings saved.');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Business &amp; Profile Settings</h1>
        <p className="text-sm text-slate-500">Customize your business name, logo, owner profile, and shop names. Changes apply across sidebar, header, and WhatsApp messages.</p>
      </div>

      {err && <div className="text-sm text-red-700 bg-red-50 border border-red-100 rounded p-2.5">{err}</div>}
      {msg && <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded p-2.5">{msg}</div>}

      <form onSubmit={saveAll} className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <h2 className="font-semibold text-slate-800">Business Identity</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Business Name</label>
              <input value={settings.businessName} onChange={e => setSettings({ ...settings, businessName: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Ray International Fish Trader" />
              <p className="text-xs text-slate-500 mt-1">Shown in sidebar, page title, and WhatsApp message header.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Shop 1 Name</label>
                <input value={shop97} onChange={e => setShop97(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Shop 97" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Shop 2 Name</label>
                <input value={shop98} onChange={e => setShop98(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Shop 98" />
              </div>
              <p className="col-span-2 text-xs text-slate-500">Renames existing shops (keeps all history/sales/stock linked).</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <h2 className="font-semibold text-slate-800">Business Logo</h2>
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                {settings.logoDataUrl ? <img src={settings.logoDataUrl} alt="Business logo" className="w-full h-full object-cover" /> : <BrandLogo className="w-16 h-16" />}
              </div>
              <div className="space-y-2">
                <label className="inline-block px-3 py-2 rounded-lg text-sm border border-slate-300 hover:bg-slate-50 cursor-pointer">
                  Upload Logo
                  <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) readImageFile(f, (d) => setSettings(s => ({ ...s, logoDataUrl: d }))); e.target.value=''; }} />
                </label>
                <div>
                  <button type="button" onClick={() => setSettings(s => ({ ...s, logoDataUrl: null }))} className="text-xs text-slate-600 hover:text-slate-900 underline">Reset to default logo</button>
                </div>
                <p className="text-xs text-slate-500">PNG/JPG/SVG image, under 1.5 MB. Saved locally.</p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <h2 className="font-semibold text-slate-800">Owner / User Profile</h2>
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-full border border-slate-200 bg-slate-100 flex items-center justify-center overflow-hidden">
                {settings.avatarDataUrl ? <img src={settings.avatarDataUrl} alt="Owner avatar" className="w-full h-full object-cover" /> : <span className="text-2xl font-semibold text-teal-700">{(settings.ownerName || 'O').slice(0,1).toUpperCase()}</span>}
              </div>
              <div className="space-y-2">
                <label className="inline-block px-3 py-2 rounded-lg text-sm border border-slate-300 hover:bg-slate-50 cursor-pointer">
                  Upload Photo
                  <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) readImageFile(f, (d) => setSettings(s => ({ ...s, avatarDataUrl: d }))); e.target.value=''; }} />
                </label>
                <div>
                  <button type="button" onClick={() => setSettings(s => ({ ...s, avatarDataUrl: null }))} className="text-xs text-slate-600 hover:text-slate-900 underline">Remove photo</button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Owner / User Name</label>
                <input value={settings.ownerName} onChange={e => setSettings({ ...settings, ownerName: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Owner name" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Role / Title</label>
                <input value={settings.ownerTitle} onChange={e => setSettings({ ...settings, ownerTitle: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Manager / Admin" />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button type="submit" className="bg-teal-700 hover:bg-teal-800 text-white px-5 py-2.5 rounded-lg text-sm font-medium">Save Settings</button>
          <button type="button" onClick={() => { setSettings(loadSettings()); const d=loadDemo(); setDb(d); setShop97(d.shops[0]?.name||'Shop 97'); setShop98(d.shops[1]?.name||'Shop 98'); setMsg(''); setErr(''); }} className="px-4 py-2.5 rounded-lg text-sm border border-slate-300 hover:bg-slate-50">Reload</button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <h2 className="font-semibold text-slate-800">Connection Status</h2>
        <div className="text-sm"><span className="text-slate-600">Mode:</span> <span className="font-medium">{mode === 'supabase' ? 'Supabase (live database)' : 'Demo Mode (local browser data)'}</span></div>
        <div className="text-sm"><span className="text-slate-600">Supabase configured:</span> <span className="font-medium">{configured ? 'Yes' : 'No (using .env.local placeholders missing)'}</span></div>
        {!configured && (
          <div className="text-sm text-slate-600 bg-slate-50 border rounded-lg p-3">
            <div className="font-medium text-slate-800 mb-1">To connect real database:</div>
            <ol className="list-decimal pl-5 space-y-1">
              <li>Create a free Supabase project.</li>
              <li>Copy <code>.env.example</code> to <code>.env.local</code> and fill in your project URL and anon key.</li>
              <li>Run SQL migrations from <code>supabase/migrations/</code> in Supabase SQL Editor (001-006).</li>
              <li>Create a user in Supabase Auth, then add a matching row in <code>app_users</code> table with role <code>admin</code>.</li>
              <li>Restart the app (<code>npm run dev</code>).</li>
            </ol>
          </div>
        )}
      </div>

      <DemoMigration onDone={() => { loadDb().then(setDb).catch(() => {}); }} />

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <h2 className="font-semibold text-slate-800">Demo Data (safe)</h2>
        <p className="text-sm text-slate-500">Demo mode stores data in your browser localStorage only. It is for testing, not real business records.</p>
        <div className="flex gap-2">
          <button onClick={exportDemo} className="px-4 py-2 rounded-lg text-sm border border-slate-300 hover:bg-slate-50">Export Demo Data (JSON)</button>
          <button onClick={handleResetDemo} className="px-4 py-2 rounded-lg text-sm border border-amber-300 text-amber-700 hover:bg-amber-50">Reset Demo Data</button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-2">
        <h2 className="font-semibold text-slate-800">Business Rules (built-in)</h2>
        <ul className="list-disc pl-5 text-sm text-slate-600 space-y-1">
          <li>No fixed shop limit. Shops can be activated/deactivated anytime (names editable here).</li>
          <li>Inactive shops cannot receive new sales, but historical records remain.</li>
          <li>Financial history is preserved by default; explicit Delete actions in Shops and Register remove only the chosen record (with stock and udhar recalculation).</li>
          <li>Udhar (credit) is counted as due, not as received cash.</li>
          <li>Stock selling is not restricted; Stock page shows auto-calculated unloaded/sold/malmunde summary.</li>
        </ul>
      </div>
    </div>
  );
}
