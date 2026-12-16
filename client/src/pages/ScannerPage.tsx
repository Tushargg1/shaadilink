import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CameraOff, CheckCircle2, QrCode, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import type { TenantBootstrapResponse } from '@shared/types';
import { ApiClientError, apiFetch, toTenantHref } from '../lib/api';

interface ScannerStats {
  totalPasses: number;
  checkedInPasses: number;
  remainingPasses: number;
  totalExpectedPlates: number;
  recentCheckIns: Array<{
    id: string;
    pass_code: string;
    holder_name: string;
    checked_in_at: string;
  }>;
}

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
  const [stats, setStats] = useState<ScannerStats | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<{ token: string; at: number }>({ token: '', at: 0 });
  const scanningLockRef = useRef(false);

  const loadStats = useCallback(async () => {
    if (!coupleUser) return;
    try {
      const res = await apiFetch<ScannerStats>('/api/passes/stats');
      setStats(res);
    } catch {
      // ignore
    }
  }, [coupleUser]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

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

  const verifyAndCheckIn = useCallback(
    async (rawCode: string) => {
      const trimmed = rawCode.trim();
      if (!trimmed || scanningLockRef.current) return;
      scanningLockRef.current = true;
      setScanResult(null);
      try {
        const res = await apiFetch<{ ok: boolean; message: string; pass: any }>('/api/passes/scan', {
          method: 'POST',
          body: JSON.stringify({ passToken: trimmed }),
        });
        setScanResult({
          ok: true,
          status: 'CHECKED_IN',
          message: res.message,
          pass: res.pass,
        });
        setPassInput('');
        await loadStats();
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
      } finally {
        scanningLockRef.current = false;
      }
    },
    [loadStats],
  );

  async function handleScan(e: FormEvent) {
    e.preventDefault();
    await verifyAndCheckIn(passInput);
  }

  async function startCamera() {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is unavailable in this browser. Use manual pass entry below.');
      return;
    }
    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) {
      setCameraError('Live QR camera detection is not supported in this browser. Use Chrome/Edge/Safari 17+ or enter the pass code below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('Unable to access camera. Please grant camera permission or use manual pass entry.');
      stopCamera();
    }
  }

  useEffect(() => {
    if (!cameraActive) return;
    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) return;
    const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
    let cancelled = false;

    const timer = window.setInterval(async () => {
      if (cancelled || !videoRef.current || videoRef.current.readyState < 2 || scanningLockRef.current) {
        return;
      }
      try {
        const codes = await detector.detect(videoRef.current);
        const value = codes?.[0]?.rawValue?.trim();
        if (!value) return;
        const now = Date.now();
        if (lastScannedRef.current.token === value && now - lastScannedRef.current.at < 3000) {
          return;
        }
        lastScannedRef.current = { token: value, at: now };
        setPassInput(value);
        await verifyAndCheckIn(value);
      } catch {
        // ignore frame decode glitches
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [cameraActive, verifyAndCheckIn]);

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
            <div className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
              <span>
                Active Gatekeeper: <strong>{coupleUser.name}</strong> ({coupleUser.role})
              </span>
              <button
                type="button"
                onClick={loadStats}
                className="inline-flex items-center gap-1 font-medium text-rose-800 hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Refresh
              </button>
            </div>

            {stats && (
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <div className="text-[11px] font-medium text-emerald-700">Checked In</div>
                  <div className="text-xl font-bold text-emerald-900">{stats.checkedInPasses}</div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <div className="text-[11px] font-medium text-amber-800">Remaining</div>
                  <div className="text-xl font-bold text-amber-950">{stats.remainingPasses}</div>
                </div>
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <div className="text-[11px] font-medium text-stone-600">Expected Plates</div>
                  <div className="text-xl font-bold text-stone-900">{stats.totalExpectedPlates}</div>
                </div>
              </div>
            )}

            {/* Mobile Camera QR Scanner */}
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-800">Phone Camera QR Scanner</span>
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
                  >
                    <Camera className="h-3.5 w-3.5" /> Start Camera
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <CameraOff className="h-3.5 w-3.5" /> Stop Camera
                  </button>
                )}
              </div>
              {cameraError && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                  {cameraError}
                </div>
              )}
              {cameraActive && (
                <div className="overflow-hidden rounded-xl border border-stone-300 bg-black">
                  <video ref={videoRef} playsInline muted className="h-56 w-full object-cover" />
                </div>
              )}
            </div>

            <form onSubmit={handleScan} className="space-y-3">
              <label className="block text-sm font-medium text-stone-700">
                Or Enter Pass Code / QR Token Manually (e.g. SL-...)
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

            {stats && stats.recentCheckIns.length > 0 && (
              <div className="space-y-2 border-t border-stone-100 pt-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Recent Check-Ins
                </div>
                <div className="space-y-1.5">
                  {stats.recentCheckIns.map((rc) => (
                    <div key={rc.id} className="flex items-center justify-between rounded-lg border border-stone-100 bg-stone-50 px-3 py-1.5 text-xs">
                      <span className="font-medium text-stone-900">{rc.holder_name}</span>
                      <span className="font-mono text-[11px] text-stone-500">{rc.pass_code}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
