import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, QrCode, ShieldAlert, XCircle } from 'lucide-react';
import type { TenantBootstrapResponse } from '@shared/types';
import { ApiClientError, apiFetch, toTenantHref } from '../lib/api';

export function ScannerPage({
  data,
  onAuthChange,
}: {
  data: TenantBootstrapResponse;
  onAuthChange: () => Promise<void>;
}) {
  const tenant = data.tenant!;
  const coupleUser = data.auth.coupleUser;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [passInput, setPassInput] = useState('');
  const [scanResult, setScanResult] = useState<{
    ok: boolean;
    status: string;
    message: string;
    pass?: any;
  } | null>(null);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    try {
      await apiFetch('/api/auth/couple/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await onAuthChange();
    } catch (err) {
      setLoginError(err instanceof ApiClientError ? err.message : 'Login failed');
    }
  }

  async function handleScan(e: FormEvent) {
    e.preventDefault();
    setScanResult(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; pass: any }>('/api/passes/scan', {
        method: 'POST',
        body: JSON.stringify({ passToken: passInput.trim() }),
      });
      setScanResult({
        ok: true,
        status: 'CHECKED_IN',
        message: res.message,
        pass: res.pass,
      });
      setPassInput('');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setScanResult({
          ok: false,
          status: err.error,
          message: err.message,
        });
      } else {
        setScanResult({
          ok: false,
          status: 'ERROR',
          message: 'Scan failed',
        });
      }
    }
  }

  return (
    <div className="min-h-screen bg-stone-50 px-6 py-12">
      <div className="mx-auto max-w-lg rounded-2xl border border-stone-200 bg-white p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-6 w-6 text-rose-800" />
            <div>
              <h1 className="text-lg font-bold text-stone-900">Entrance Pass Scanner</h1>
              <p className="text-xs text-stone-500">{tenant.title}</p>
            </div>
          </div>
          <Link to={toTenantHref('/')} className="text-sm font-medium text-rose-800 hover:underline">
            Back to Card
          </Link>
        </div>

        {!coupleUser ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <p className="text-sm text-stone-600">Sign in with your Scanner or Couple account to check in guests.</p>
            {loginError && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{loginError}</div>
            )}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={`scanner@${tenant.slug}.in`}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <button type="submit" className="w-full rounded-lg bg-rose-900 px-4 py-2.5 text-sm font-semibold text-white">
              Sign In to Scanner
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
              Active Gatekeeper: <strong>{coupleUser.name}</strong> ({coupleUser.role})
            </div>

            <form onSubmit={handleScan} className="space-y-3">
              <label className="block text-sm font-medium text-stone-700">
                Scan QR Token or Enter Pass Code (e.g. SL-...)
              </label>
              <input
                required
                value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
                placeholder="Paste QR token or pass code"
                className="w-full rounded-lg border border-stone-300 px-3 py-2.5 font-mono text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-rose-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800"
              >
                Verify &amp; Check In Guest
              </button>
            </form>

            {scanResult && (
              <div
                className={`rounded-xl border p-4 ${
                  scanResult.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : scanResult.status === 'ALREADY_CHECKED_IN'
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : 'border-red-300 bg-red-50 text-red-900'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {scanResult.ok ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  ) : scanResult.status === 'ALREADY_CHECKED_IN' ? (
                    <ShieldAlert className="h-5 w-5 text-amber-700" />
                  ) : (
                    <XCircle className="h-5 w-5 text-red-700" />
                  )}
                  <span>{scanResult.status}</span>
                </div>
                <p className="mt-1 text-sm">{scanResult.message}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
