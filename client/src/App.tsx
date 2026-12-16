import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import type { TenantBootstrapResponse } from '@shared/types';
import { ApiClientError, apiFetch, getPathTenantSlug } from './lib/api';
import { WeddingLoader } from './components/WeddingLoader';

const PlatformLanding = lazy(() =>
  import('./pages/PlatformLanding').then((m) => ({ default: m.PlatformLanding })),
);
const AdminPortal = lazy(() =>
  import('./pages/AdminPortal').then((m) => ({ default: m.AdminPortal })),
);
const CouplePortal = lazy(() =>
  import('./pages/CouplePortal').then((m) => ({ default: m.CouplePortal })),
);
const WeddingSite = lazy(() =>
  import('./pages/WeddingSite').then((m) => ({ default: m.WeddingSite })),
);
const ScannerPage = lazy(() =>
  import('./pages/ScannerPage').then((m) => ({ default: m.ScannerPage })),
);

export default function App() {
  const location = useLocation();
  const pathSlug = getPathTenantSlug(location.pathname);

  const [bootstrap, setBootstrap] = useState<TenantBootstrapResponse | null>(null);
  const [errorState, setErrorState] = useState<{
    status: number;
    error: string;
    message: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadBootstrap = useCallback(async () => {
    setErrorState(null);
    try {
      const res = await apiFetch<TenantBootstrapResponse>('/api/tenant/bootstrap');
      setBootstrap(res);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorState({
          status: err.status,
          error: err.error,
          message: err.message,
        });
      } else {
        setErrorState({
          status: 500,
          error: 'BOOTSTRAP_ERROR',
          message: 'Unable to load site configuration',
        });
      }
      setBootstrap(null);
    } finally {
      setLoading(false);
    }
  }, [pathSlug]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const isSyncingTenantSwitch =
    (pathSlug && bootstrap?.tenant?.slug !== pathSlug) ||
    (!pathSlug && bootstrap?.mode === 'TENANT' && location.pathname.startsWith('/admin'));

  if (((!bootstrap && loading) || isSyncingTenantSwitch) && !errorState) {
    return (
      <WeddingLoader
        label={pathSlug ? pathSlug.replace(/-/g, ' ') : 'ShaadiLink'}
        subtitle={pathSlug ? 'Unveiling your invitation' : 'Preparing your celebration'}
      />
    );
  }

  if (errorState) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 px-6">
        <div className="max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-widest text-rose-700">
            Error {errorState.status}
          </div>
          <h1 className="mt-2 text-xl font-bold text-stone-900">
            {errorState.error.replace(/_/g, ' ')}
          </h1>
          <p className="mt-2 text-sm text-stone-600">{errorState.message}</p>
        </div>
      </div>
    );
  }

  if (!bootstrap) {
    return null;
  }

  // Apex domain / Platform mode
  const routeFallback = (
    <WeddingLoader
      label={bootstrap.tenant?.title || 'ShaadiLink'}
      subtitle="Opening experience"
    />
  );

  if (bootstrap.mode === 'PLATFORM') {
    return (
      <Suspense fallback={routeFallback}>
        <Routes>
          <Route path="/" element={<PlatformLanding />} />
          <Route
            path="/couple/*"
            element={<CouplePortal data={bootstrap} onAuthChange={loadBootstrap} />}
          />
          <Route
            path="/admin/*"
            element={
              <AdminPortal
                platformUser={bootstrap.auth.platformUser}
                onAuthChange={loadBootstrap}
              />
            }
          />
          <Route path="*" element={<PlatformLanding />} />
        </Routes>
      </Suspense>
    );
  }

  // Tenant mode (resolved via Subdomain or /t/:slug fallback)
  return (
    <Suspense fallback={routeFallback}>
      <Routes>
        <Route
          path="/couple/*"
          element={<CouplePortal data={bootstrap} onAuthChange={loadBootstrap} />}
        />
        <Route
          path="/t/:slug/couple/*"
          element={<CouplePortal data={bootstrap} onAuthChange={loadBootstrap} />}
        />
        <Route
          path="/scanner"
          element={<ScannerPage data={bootstrap} onAuthChange={loadBootstrap} />}
        />
        <Route
          path="/t/:slug/scanner"
          element={<ScannerPage data={bootstrap} onAuthChange={loadBootstrap} />}
        />
        <Route
          path="/t/:slug/*"
          element={<WeddingSite data={bootstrap} onAuthChange={loadBootstrap} />}
        />
        <Route
          path="/*"
          element={<WeddingSite data={bootstrap} onAuthChange={loadBootstrap} />}
        />
      </Routes>
    </Suspense>
  );
}
