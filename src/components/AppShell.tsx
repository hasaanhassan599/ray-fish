"use client";
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  LayoutDashboard, Store, ShoppingCart, Fish, Receipt, Users, Wallet, 
  BarChart3, MessageCircle, Settings, LogOut, Menu, X, BookOpen, Truck
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getMode, loadSettings, defaultSettings } from '@/lib/store';
import type { AppSettings } from '@/lib/store';
import { createClient, isSupabaseConfigured } from '@/lib/supabase-browser';
import { useRouter } from 'next/navigation';
import BrandLogo from '@/components/BrandLogo';

const nav = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/shops', label: 'Shop Management', icon: Store },
  { href: '/sales', label: 'Sales', icon: ShoppingCart },
  { href: '/register', label: 'Register / Roznamcha', icon: BookOpen },
  { href: '/stock', label: 'Fish Stock', icon: Fish },
  { href: '/expenses', label: 'Expenses', icon: Receipt },
  { href: '/staff', label: 'Staff', icon: Users },
  { href: '/customers', label: 'Customer Udhar', icon: Wallet },
  { href: '/beopari', label: 'Beopari / Supplier Khata', icon: Truck },
  { href: '/reports', label: 'Reports', icon: BarChart3 },
  { href: '/whatsapp-settings', label: 'WhatsApp Settings', icon: MessageCircle },
  { href: '/settings', label: 'Business & Profile Settings', icon: Settings },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const mode = getMode();
  const [settings, setSettings] = useState<AppSettings>(() => defaultSettings());

  useEffect(() => {
    const sync = () => setSettings(loadSettings());
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('fishbiz-settings', sync as any);
    return () => { window.removeEventListener('storage', sync); window.removeEventListener('fishbiz-settings', sync as any); };
  }, []);

  async function handleLogout() {
    if (isSupabaseConfigured()) {
      const sb = createClient();
      await sb.auth.signOut();
      router.push('/login');
    } else {
      router.push('/login');
    }
  }

  const Logo = () => settings.logoDataUrl
    ? <img src={settings.logoDataUrl} alt={settings.businessName} className="w-10 h-10 rounded-full object-cover border border-teal-300/40 bg-white" />
    : <BrandLogo className="w-10 h-10 shrink-0" />;

  const Avatar = () => settings.avatarDataUrl
    ? <img src={settings.avatarDataUrl} alt={settings.ownerName} className="w-8 h-8 rounded-full object-cover border border-slate-500" />
    : <div className="w-8 h-8 rounded-full bg-teal-700 text-white flex items-center justify-center text-xs font-semibold">{(settings.ownerName || 'O').slice(0,1).toUpperCase()}</div>;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Mobile top bar */}
      <div className="no-print lg:hidden flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
        <div className="flex items-center gap-2 font-semibold min-w-0">
          {settings.logoDataUrl ? <img src={settings.logoDataUrl} alt={settings.businessName} className="w-8 h-8 rounded-full object-cover border border-teal-300/40 bg-white" /> : <BrandLogo className="w-8 h-8" />}
          <span className="truncate">{settings.businessName}</span>
        </div>
        <button onClick={() => setOpen(!open)} className="p-1 rounded hover:bg-slate-800">
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      <div className="flex">
        {/* Sidebar */}
        <aside className={`no-print fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-100 transform transition-transform lg:translate-x-0 lg:static lg:flex lg:flex-col ${open ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="px-5 py-5 border-b border-slate-700">
            <div className="flex items-center gap-3 text-lg font-bold text-white">
              <Logo />
              <div className="min-w-0">
                <div className="leading-tight truncate" title={settings.businessName}>{settings.businessName}</div>
                <div className="text-xs font-normal text-slate-400">Wholesale Manager &amp; Accounts</div>
              </div>
            </div>
            <div className="mt-2 text-[11px] text-slate-400">Lahore, Pakistan • PKR</div>
            {mode === 'demo' && <div className="mt-2 inline-block rounded bg-amber-500/20 text-amber-300 text-[11px] px-2 py-0.5">Demo Mode (local data)</div>}
          </div>
          <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5">
            {nav.map(item => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link key={item.href} href={item.href} onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${active ? 'bg-teal-700 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}>
                  <Icon size={18} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="p-3 border-t border-slate-700 space-y-2">
            <div className="flex items-center gap-3 px-2 py-2">
              <Avatar />
              <div className="min-w-0">
                <div className="text-sm text-white truncate">{settings.ownerName || 'Owner'}</div>
                <div className="text-[11px] text-slate-400 truncate">{settings.ownerTitle || 'Manager / Admin'}</div>
              </div>
            </div>
            <button onClick={handleLogout} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white">
              <LogOut size={18} /> <span>{mode === 'demo' ? 'Exit / Login' : 'Logout'}</span>
            </button>
          </div>
        </aside>
        {open && <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setOpen(false)} />}

        {/* Main */}
        <main className="flex-1 min-w-0 lg:ml-0">
          <div className="p-4 sm:p-6 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
