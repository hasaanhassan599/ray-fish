"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, Info } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase-browser';
import BrandLogo from '@/components/BrandLogo';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const router = useRouter();
  const configured = isSupabaseConfigured();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setMsg('');
    if (!configured) {
      // Demo mode: no real auth, just enter the app
      router.push('/dashboard');
      return;
    }
    setLoading(true);
    const sb = createClient();
    const { error } = await sb.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) { setError(error.message); return; }
    router.push('/dashboard');
    router.refresh();
  }

  async function handleSignUp() {
    if (!configured) { router.push('/dashboard'); return; }
    if (!email || !password) { setError('Enter email and password first.'); return; }
    setLoading(true);
    const sb = createClient();
    const { error } = await sb.auth.signUp({ email, password, options: { data: { full_name: email.split('@')[0] } } });
    setLoading(false);
    if (error) setError(error.message);
    else setMsg('Account created. If email confirmation is enabled in Supabase, check your email. Then login.');
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center mb-4 shadow-lg rounded-2xl">
            <BrandLogo className="w-16 h-16" />
          </div>
          <h1 className="text-2xl font-bold text-white">Ray Fish</h1>
          <p className="text-teal-200 mt-1 text-sm">Lahore, Pakistan • Business & Accounts Manager</p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-slate-800 mb-1">Sign in</h2>
          <p className="text-sm text-slate-500 mb-5">Manage sales, stock, expenses and udhar.</p>

          {!configured && (
            <div className="mb-4 flex gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
              <Info size={18} className="shrink-0 mt-0.5" />
              <div>
                <div className="font-medium">Demo Mode (no Supabase connected)</div>
                <div className="text-xs mt-1">You can use the full app with sample local data. To use real database, add Supabase keys in <code className="bg-amber-100 px-1 rounded">.env.local</code> (see .env.example) and run the SQL migrations.</div>
              </div>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <div className="relative">
                <Mail size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder={configured ? "you@example.com" : "demo (any value)"}
                  className="w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <div className="relative">
                <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                  placeholder={configured ? "Your password" : "demo (any value)"}
                  className="w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
              </div>
            </div>
            {error && <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg p-2.5">{error}</div>}
            {msg && <div className="text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg p-2.5">{msg}</div>}
            <button type="submit" disabled={loading}
              className="w-full bg-teal-700 hover:bg-teal-800 text-white font-medium py-2.5 rounded-lg transition-colors disabled:opacity-60">
              {loading ? 'Please wait...' : (configured ? 'Sign In' : 'Enter Demo Dashboard')}
            </button>
          </form>

          {configured && (
            <div className="mt-4 text-center">
              <button onClick={handleSignUp} disabled={loading} className="text-sm text-teal-700 hover:underline">
                Create new account
              </button>
            </div>
          )}

          <p className="mt-5 text-[11px] text-slate-400 text-center">For business use. Keep your login private.</p>
        </div>
      </div>
    </div>
  );
}
