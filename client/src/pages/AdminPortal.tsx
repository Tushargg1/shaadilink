import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Crown,
  ExternalLink,
  LayoutGrid,
  LogOut,
  Plus,
  Power,
  Search,
  Settings,
  ShieldCheck,
  Ticket,
  Trash2,
  Users,
  Utensils,
} from 'lucide-react';
import {
  ALL_FEATURE_KEYS,
  type AuthUserDto,
  type FeatureKey,
  type GatingConfig,
} from '@shared/types';
import { ApiClientError, apiFetch, getUrlParam, setUrlParams } from '../lib/api';
import {
  TEMPLATES_DATA,
  SECTION_TABS,
  getTemplateSection,
  type TemplateSection,
} from '../components/TemplateShowcase';

interface PlanRow {
  id: string;
  slug: string;
  name: string;
  price_inr: number;
  max_events: number;
  max_guests: number;
  max_photos: number;
  features_json: string;
}

interface TenantRow {
  id: string;
  slug: string;
  title: string;
  groom_name: string;
  bride_name: string;
  wedding_date: string;
  city: string;
  plan_id: string;
  plan_name: string;
  plan_slug: string;
  theme_preset?: string;
  plan_purchased?: number;
  plan_price_inr?: number;
  status: 'PENDING' | 'ACTIVE' | 'SUSPENDED';
  requested_slug?: string | null;
  couple_paused?: number;
  go_live_at?: string | null;
  expires_at?: string | null;
  created_at?: string;
  plan_purchased_at?: string | null;
  plan_base_price_inr?: number;
  storage_provider?: string;
  storage_account_email?: string;
  storage_link?: string;
  admin_feature_overrides_json: string;
  couple_feature_toggles_json: string;
  gating_config_json: string;
}

interface StatsDto {
  tenantCount: number;
  guestCount: number;
  rsvpCount: number;
  totalPlates: number;
}

const FEATURE_LABELS: Record<FeatureKey, string> = {
  extra_festivals: 'Extra Festivals (Haldi / Mehendi / Sangeet)',
  family_details: 'Both Family Details & Designations',
  prewedding_gallery: 'Pre-Wedding Photo Gallery',
  live_updates: 'Live Baraat / Dinner Updates & SSE',
  guest_gating: 'Guest Name+Phone List Gating',
  main_gallery: 'Main Wedding Photo Gallery',
  visitor_gallery: 'Visitor Photo Gallery & Uploads',
  rsvp_passes: 'RSVP Plate Count & QR Passes',
};

const GATING_LABELS: Record<keyof GatingConfig, string> = {
  invitationCard: 'Gate Invitation Card',
  liveUpdates: 'Gate Live Updates',
  preweddingGallery: 'Gate Pre-Wedding Gallery',
  mainGallery: 'Gate Main Gallery',
  visitorGallery: 'Gate Visitor Gallery',
  visitorUpload: 'Gate Visitor Photo Uploads',
  rsvpPasses: 'Gate RSVP & Entrance Passes',
};

type ClientStage = 'ALL' | 'ACTIVE' | 'FUTURE' | 'PREVIOUS';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function diffDays(fromIso: string, toIso: string): number {
  const a = new Date(fromIso.slice(0, 10) + 'T00:00:00Z').getTime();
  const b = new Date(toIso.slice(0, 10) + 'T00:00:00Z').getTime();
  return Math.round((b - a) / 86400000);
}

function classifyClientStage(t: TenantRow): Exclude<ClientStage, 'ALL'> {
  const today = todayIsoDate();
  if (t.status === 'PENDING') return 'FUTURE';
  if (t.status === 'SUSPENDED') return 'PREVIOUS';
  if (t.go_live_at && t.go_live_at > today) return 'FUTURE';
  if (t.plan_slug === 'normal') {
    const startRef = t.go_live_at || (t.created_at ? t.created_at.slice(0, 10) : today);
    const maxDt = new Date(startRef + 'T00:00:00Z');
    maxDt.setUTCDate(maxDt.getUTCDate() + 30);
    const maxIso = maxDt.toISOString().slice(0, 10);
    const effectiveExpiry = t.expires_at && t.expires_at < maxIso ? t.expires_at : maxIso;
    if (today > effectiveExpiry) return 'PREVIOUS';
  } else if (t.expires_at && t.expires_at < today) {
    return 'PREVIOUS';
  }
  return 'ACTIVE';
}

function formatClientTiming(t: TenantRow): { badge: string; detail: string } {
  const today = todayIsoDate();
  const stage = classifyClientStage(t);
  const startRef = t.go_live_at || (t.created_at ? t.created_at.slice(0, 10) : today);
  const isNormal = t.plan_slug === 'normal';
  if (stage === 'FUTURE') {
    if (t.go_live_at && t.go_live_at > today) {
      const daysUntil = diffDays(today, t.go_live_at);
      return {
        badge: `Go-Live in ${daysUntil}d`,
        detail: `Wants live on ${t.go_live_at}${isNormal ? ' (1 Month Max)' : ' (Never-Ending Link)'}`,
      };
    }
    return {
      badge: 'Pending Approval',
      detail: t.go_live_at ? `Requested live: ${t.go_live_at}` : 'Awaiting admin go-live approval',
    };
  }
  if (stage === 'PREVIOUS') {
    const endRef = t.expires_at || t.wedding_date || today;
    const endedDays = Math.max(0, diffDays(endRef, today));
    return {
      badge: t.status === 'SUSPENDED' ? 'Suspended' : `Inactive (${endedDays}d ago)`,
      detail: `Expired ${endRef}${t.wedding_date ? ` • Wedding ${t.wedding_date}` : ''}`,
    };
  }
  const liveDays = Math.max(0, diffDays(startRef, today));
  if (isNormal) {
    const maxDt = new Date(startRef + 'T00:00:00Z');
    maxDt.setUTCDate(maxDt.getUTCDate() + 30);
    const maxIso = maxDt.toISOString().slice(0, 10);
    const effectiveExpiry = t.expires_at && t.expires_at < maxIso ? t.expires_at : maxIso;
    const left = Math.max(0, diffDays(today, effectiveExpiry));
    return {
      badge: liveDays === 0 ? 'Live Today' : `Live ${liveDays}d`,
      detail: `Live since ${startRef} • ${left}d left (1 Month Max)`,
    };
  }
  return {
    badge: liveDays === 0 ? 'Live Today' : `Live ${liveDays}d`,
    detail: `Live since ${startRef} • Never-Ending Link`,
  };
}

export function AdminPortal({
  platformUser,
  onAuthChange,
}: {
  platformUser: AuthUserDto | null;
  onAuthChange: () => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [adminTab, setAdminTabState] = useState<'sites' | 'templates'>(() =>
    getUrlParam('tab') === 'templates' ? 'templates' : 'sites',
  );
  const [templateStatuses, setTemplateStatuses] = useState<Record<string, string>>({});
  const [templateCategories, setTemplateCategories] = useState<Record<string, string>>({});
  const [tplSection, setTplSectionState] = useState<TemplateSection>(() => {
    const raw = getUrlParam('section') as TemplateSection | null;
    return raw && SECTION_TABS.some((s) => s.id === raw) ? raw : 'all';
  });
  const [tplSearch, setTplSearch] = useState('');
  const [tplFilter, setTplFilterState] = useState<'all' | 'ACTIVE' | 'DEACTIVATED'>(() => {
    const raw = getUrlParam('status');
    return raw === 'ACTIVE' || raw === 'DEACTIVATED' ? raw : 'all';
  });

  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [tenants, setTenants] = useState<TenantRow[]>([]);
  const [stats, setStats] = useState<StatsDto | null>(null);
  const [selectedTenantId, setSelectedTenantIdState] = useState<string | null>(() => getUrlParam('site'));

  const setAdminTab = (next: 'sites' | 'templates') => {
    setAdminTabState(next);
    setUrlParams({ tab: next === 'sites' ? null : next });
  };
  const setSelectedTenantId = (next: string | null) => {
    setSelectedTenantIdState(next);
    setUrlParams({ site: next });
  };
  const setTplSection = (next: TemplateSection) => {
    setTplSectionState(next);
    setUrlParams({ section: next === 'all' ? null : next });
  };
  const setTplFilter = (next: 'all' | 'ACTIVE' | 'DEACTIVATED') => {
    setTplFilterState(next);
    setUrlParams({ status: next === 'all' ? null : next });
  };
  const [rsvpSummary, setRsvpSummary] = useState<any>(null);
  const [passes, setPasses] = useState<any[]>([]);
  const [accessRequests, setAccessRequests] = useState<any[]>([]);
  const [storageProvider, setStorageProvider] = useState<'PLATFORM_DEFAULT' | 'VERCEL_BLOB' | 'CLOUDINARY' | 'SUPABASE_STORAGE'>('PLATFORM_DEFAULT');
  const [storageEmail, setStorageEmail] = useState('');
  const [storageLink, setStorageLink] = useState('');
  const [storageBucket, setStorageBucket] = useState('');
  const [storageToken, setStorageToken] = useState('');
  const [storageTokenPreview, setStorageTokenPreview] = useState('');
  const [storageNotes, setStorageNotes] = useState('');
  const [storageSaving, setStorageSaving] = useState(false);
  const [clientStageFilter, setClientStageFilter] = useState<ClientStage>('ALL');
  const [schedGoLive, setSchedGoLive] = useState('');
  const [schedExpires, setSchedExpires] = useState('');
  const [schedSaving, setSchedSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [newSlug, setNewSlug] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newGroomName, setNewGroomName] = useState('');
  const [newBrideName, setNewBrideName] = useState('');
  const [newDate, setNewDate] = useState('2026-12-20');
  const [newCity, setNewCity] = useState('Udaipur');
  const [newPlanId, setNewPlanId] = useState('plan_all_features');
  const [newGroomEmail, setNewGroomEmail] = useState('');
  const [newGroomPassword, setNewGroomPassword] = useState('Couple@1234');
  const [newBrideEmail, setNewBrideEmail] = useState('');
  const [newBridePassword, setNewBridePassword] = useState('Couple@1234');
  const [clientSearch, setClientSearch] = useState('');

  const loadAdminData = useCallback(async () => {
    if (!platformUser) return;
    try {
      const [pRes, tRes, sRes, tplRes] = await Promise.all([
        apiFetch<{ plans: PlanRow[] }>('/api/admin/plans'),
        apiFetch<{ tenants: TenantRow[] }>('/api/admin/tenants'),
        apiFetch<StatsDto>('/api/admin/stats'),
        apiFetch<{ statuses: Record<string, string>; categories?: Record<string, string> }>('/api/admin/templates'),
      ]);
      setPlans(pRes.plans);
      setTenants(tRes.tenants);
      setStats(sRes);
      setTemplateStatuses(tplRes.statuses || {});
      setTemplateCategories(tplRes.categories || {});
      if (tRes.tenants.length > 0 && (!selectedTenantId || !tRes.tenants.some((t) => t.id === selectedTenantId))) {
        setSelectedTenantIdState(tRes.tenants[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load admin data');
    }
  }, [platformUser, selectedTenantId]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const loadTenantDetails = useCallback(async () => {
    if (!platformUser || !selectedTenantId) return;
    try {
      const [rRes, pRes, aRes, sRes] = await Promise.all([
        apiFetch<{ summary: any }>(`/api/admin/tenants/${selectedTenantId}/rsvp-summary`),
        apiFetch<{ passes: any[] }>(`/api/admin/tenants/${selectedTenantId}/passes`),
        apiFetch<{ accessRequests: any[] }>(`/api/admin/tenants/${selectedTenantId}/access-requests`),
        apiFetch<{ storage: any }>(`/api/admin/tenants/${selectedTenantId}/storage`),
      ]);
      setRsvpSummary(rRes.summary);
      setPasses(pRes.passes);
      setAccessRequests(aRes.accessRequests);
      if (sRes?.storage) {
        setStorageProvider(sRes.storage.provider || 'PLATFORM_DEFAULT');
        setStorageEmail(sRes.storage.accountEmail || '');
        setStorageLink(sRes.storage.storageLink || '');
        setStorageBucket(sRes.storage.bucketOrCloud || '');
        setStorageTokenPreview(sRes.storage.tokenPreview || '');
        setStorageNotes(sRes.storage.notes || '');
        setStorageToken('');
      }
    } catch {
      // ignore
    }
  }, [platformUser, selectedTenantId]);

  useEffect(() => {
    void loadTenantDetails();
  }, [loadTenantDetails]);

  useEffect(() => {
    const sel = tenants.find((t) => t.id === selectedTenantId);
    if (sel) {
      setSchedGoLive(sel.go_live_at || '');
      setSchedExpires(sel.expires_at || '');
    }
  }, [selectedTenantId, tenants]);

  async function handleSaveStorage(e: FormEvent) {
    e.preventDefault();
    if (!selectedTenantId) return;
    setError(null);
    setFeedback(null);
    setStorageSaving(true);
    try {
      const res = await apiFetch<{ ok: boolean; storage: any }>(`/api/admin/tenants/${selectedTenantId}/storage`, {
        method: 'PUT',
        body: JSON.stringify({
          provider: storageProvider,
          accountEmail: storageEmail,
          storageLink,
          bucketOrCloud: storageBucket,
          token: storageToken.trim() || undefined,
          notes: storageNotes,
        }),
      });
      setStorageToken('');
      setStorageTokenPreview(res.storage?.tokenPreview || '');
      setFeedback('Couple blob storage & account info saved.');
      await loadAdminData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save storage config');
    } finally {
      setStorageSaving(false);
    }
  }

  async function handleSaveSchedule(e: FormEvent) {
    e.preventDefault();
    if (!selectedTenantId) return;
    setError(null);
    setFeedback(null);
    setSchedSaving(true);
    try {
      await apiFetch(`/api/admin/tenants/${selectedTenantId}/schedule`, {
        method: 'PATCH',
        body: JSON.stringify({
          goLiveAt: schedGoLive.trim() || null,
          expiresAt: schedExpires.trim() || null,
        }),
      });
      setFeedback('Client go-live schedule & duration updated.');
      await loadAdminData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update schedule');
    } finally {
      setSchedSaving(false);
    }
  }

  function applyPlanDurationPreset(days: number) {
    const base = schedGoLive.trim() || todayIsoDate();
    if (!schedGoLive.trim()) setSchedGoLive(base);
    const dt = new Date(base + 'T00:00:00Z');
    dt.setUTCDate(dt.getUTCDate() + days);
    setSchedExpires(dt.toISOString().slice(0, 10));
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setSubmitting(true);
    try {
      await apiFetch<{ user: AuthUserDto }>('/api/auth/platform/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setPassword('');
      await onAuthChange();
    } catch (err) {
      setLoginError(err instanceof ApiClientError ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ scope: 'PLATFORM' }),
    });
    await onAuthChange();
  }

  async function handleCreateTenant(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ tenant: TenantRow }>('/api/admin/tenants', {
        method: 'POST',
        body: JSON.stringify({
          slug: newSlug.trim().toLowerCase(),
          title: newTitle.trim(),
          groomName: newGroomName.trim(),
          brideName: newBrideName.trim(),
          weddingDate: newDate,
          city: newCity.trim(),
          planId: newPlanId,
          groomEmail: newGroomEmail.trim(),
          groomPassword: newGroomPassword,
          brideEmail: newBrideEmail.trim(),
          bridePassword: newBridePassword,
        }),
      });
      setShowCreate(false);
      setNewSlug('');
      setNewTitle('');
      setNewGroomName('');
      setNewBrideName('');
      setNewGroomEmail('');
      setNewBrideEmail('');
      setFeedback(`Created wedding site ${res.tenant.slug}.wedding.com`);
      setSelectedTenantId(res.tenant.id);
      await loadAdminData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create wedding');
    }
  }

  async function handlePlanChange(tenantId: string, planId: string) {
    setError(null);
    await apiFetch(`/api/admin/tenants/${tenantId}/plan`, {
      method: 'PATCH',
      body: JSON.stringify({ planId }),
    });
    setFeedback('Subscription plan updated');
    await loadAdminData();
  }

  async function handleSetStatus(tenant: TenantRow, nextStatus: 'ACTIVE' | 'SUSPENDED') {
    await apiFetch(`/api/admin/tenants/${tenant.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    setFeedback(`Site ${tenant.slug} is now ${nextStatus}`);
    await loadAdminData();
  }

  async function handleStatusToggle(tenant: TenantRow) {
    const nextStatus = tenant.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    await handleSetStatus(tenant, nextStatus);
  }

  async function handleSlugApproval(tenant: TenantRow, action: 'APPROVE' | 'REJECT') {
    await apiFetch(`/api/admin/tenants/${tenant.id}/slug-approval`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    setFeedback(
      action === 'APPROVE'
        ? `Approved custom link /t/${tenant.requested_slug}`
        : `Rejected custom link request for ${tenant.slug}`,
    );
    await loadAdminData();
  }

  async function handleOverrideFeature(tenant: TenantRow, key: FeatureKey, value: boolean | null) {
    await apiFetch(`/api/admin/tenants/${tenant.id}/feature-overrides`, {
      method: 'PATCH',
      body: JSON.stringify({ overrides: { [key]: value } }),
    });
    setFeedback(`Updated override for ${key}`);
    await loadAdminData();
  }

  async function handleGatingToggle(tenant: TenantRow, key: keyof GatingConfig, value: boolean) {
    await apiFetch(`/api/admin/tenants/${tenant.id}/gating`, {
      method: 'PATCH',
      body: JSON.stringify({ gatingConfig: { [key]: value } }),
    });
    setFeedback(`Updated gating for ${key}`);
    await loadAdminData();
  }

  async function handleVoidPass(tenantId: string, passId: string) {
    await apiFetch(`/api/admin/tenants/${tenantId}/passes/${passId}/void`, {
      method: 'PATCH',
    });
    setFeedback('Entrance pass voided');
    await loadTenantDetails();
  }

  async function handleDeleteTenant(tenant: TenantRow) {
    if (!window.confirm(`Delete wedding site "${tenant.title}" (${tenant.slug}) permanently?`)) return;
    await apiFetch(`/api/admin/tenants/${tenant.id}`, { method: 'DELETE' });
    setFeedback(`Deleted wedding site ${tenant.slug}`);
    if (selectedTenantId === tenant.id) setSelectedTenantId(null);
    await loadAdminData();
  }

  async function handleTenantThemeChange(tenantId: string, themePreset: string) {
    await apiFetch(`/api/admin/tenants/${tenantId}`, {
      method: 'PATCH',
      body: JSON.stringify({ themePreset }),
    });
    setFeedback(`Updated site template to ${themePreset}`);
    await loadAdminData();
  }

  async function handleTemplateStatus(slug: string, status: 'ACTIVE' | 'DEACTIVATED' | 'DELETED') {
    await apiFetch(`/api/admin/templates/${encodeURIComponent(slug)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setTemplateStatuses((prev) => {
      const next = { ...prev };
      if (status === 'ACTIVE') delete next[slug];
      else next[slug] = status;
      return next;
    });
    setFeedback(`Template "${slug}" is now ${status}`);
  }

  async function handleTemplateCategory(slug: string, category: string) {
    await apiFetch(`/api/admin/templates/${encodeURIComponent(slug)}`, {
      method: 'PATCH',
      body: JSON.stringify({ category }),
    });
    setTemplateCategories((prev) => ({ ...prev, [slug]: category }));
    const label = SECTION_TABS.find((s) => s.id === category)?.label || category;
    setFeedback(`Moved "${slug}" to ${label}`);
  }

  if (!platformUser) {
    return (
      <div className="min-h-screen bg-stone-50 px-6 py-12">
        <div className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-6 w-6 text-rose-800" />
              <h1 className="text-xl font-bold text-stone-900">Platform Admin Login</h1>
            </div>
            <Link to="/" className="text-sm font-medium text-rose-800 hover:underline">
              Home
            </Link>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            {loginError && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {loginError}
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-stone-700">Admin Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tushar7323@gmail.com"
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-rose-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In to Admin Portal'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const selectedTenant = tenants.find((t) => t.id === selectedTenantId) ?? null;
  const overrides = selectedTenant ? JSON.parse(selectedTenant.admin_feature_overrides_json || '{}') : {};
  const gating = selectedTenant ? JSON.parse(selectedTenant.gating_config_json || '{}') : {};
  const selectedPlan = selectedTenant ? plans.find((p) => p.id === selectedTenant.plan_id) : null;
  const planFeatures = selectedPlan ? JSON.parse(selectedPlan.features_json || '{}') : {};

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Crown className="h-6 w-6 text-rose-800" />
            <div>
              <h1 className="text-lg font-bold text-stone-900">ShaadiLink Admin Console</h1>
              <p className="text-xs text-stone-500">Signed in as {platformUser.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAdminTab('sites')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                  adminTab === 'sites' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" /> Wedding Sites
              </button>
              <button
                type="button"
                onClick={() => setAdminTab('templates')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                  adminTab === 'templates' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Templates ({TEMPLATES_DATA.filter((t) => templateStatuses[t.slug] !== 'DELETED').length})
              </button>
            </div>
            <button
              onClick={() => { setAdminTab('sites'); setShowCreate((v) => !v); }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-rose-800"
            >
              <Plus className="h-4 w-4" />
              New Wedding Site
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        {feedback && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            {feedback}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {stats && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
                <Building2 className="h-4 w-4 text-rose-700" /> Wedding Sites
              </div>
              <div className="mt-1 text-2xl font-bold text-stone-900">{stats.tenantCount}</div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
                <Users className="h-4 w-4 text-rose-700" /> Approved Guests
              </div>
              <div className="mt-1 text-2xl font-bold text-stone-900">{stats.guestCount}</div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
                <Ticket className="h-4 w-4 text-rose-700" /> Total RSVPs
              </div>
              <div className="mt-1 text-2xl font-bold text-stone-900">{stats.rsvpCount}</div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
                <Utensils className="h-4 w-4 text-rose-700" /> Total Plate Count
              </div>
              <div className="mt-1 text-2xl font-bold text-stone-900">{stats.totalPlates}</div>
            </div>
          </div>
        )}

        {tenants.some((t) => t.status === 'PENDING' || Boolean(t.requested_slug)) && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-amber-950">
                Pending Approvals ({tenants.filter((t) => t.status === 'PENDING' || Boolean(t.requested_slug)).length})
              </h2>
              <span className="text-xs text-amber-800">
                Approve new wedding links and custom link change requests before they go live.
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {tenants
                .filter((t) => t.status === 'PENDING' || Boolean(t.requested_slug))
                .map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-stone-900">{t.title}</span>
                        {t.requested_slug && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            Link Change: /t/{t.slug} → /t/{t.requested_slug}
                          </span>
                        )}
                        {t.plan_purchased === 1 ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            Plan Purchased (₹{(t.plan_price_inr ?? 1999).toLocaleString('en-IN')})
                          </span>
                        ) : (
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                            Plan Selected
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-500">
                        {t.groom_name} &amp; {t.bride_name} • /t/{t.slug} • Template: {t.theme_preset || 'ROYAL_MAROON'}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {t.requested_slug && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSlugApproval(t, 'APPROVE')}
                            className="rounded-lg bg-rose-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                          >
                            Approve Custom Link
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSlugApproval(t, 'REJECT')}
                            className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                          >
                            Reject Link
                          </button>
                        </>
                      )}
                      {t.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSetStatus(t, 'ACTIVE')}
                            className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            Approve Link
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetStatus(t, 'SUSPENDED')}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {showCreate && (
          <form onSubmit={handleCreateTenant} className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-stone-900">Create New Couple Wedding Site</h2>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">Subdomain Slug</label>
                <input required value={newSlug} onChange={(e) => setNewSlug(e.target.value)} placeholder="riya-kabir" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                <p className="mt-1 text-[11px] text-stone-500">{newSlug || 'slug'}.wedding.com</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Wedding Title</label>
                <input required value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Riya & Kabir — Shubh Vivah" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Subscription Plan</label>
                <select value={newPlanId} onChange={(e) => setNewPlanId(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm">
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} (₹{p.price_inr})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Groom Name</label>
                <input required value={newGroomName} onChange={(e) => setNewGroomName(e.target.value)} placeholder="Kabir Malhotra" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Bride Name</label>
                <input required value={newBrideName} onChange={(e) => setNewBrideName(e.target.value)} placeholder="Riya Kapoor" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">Date</label>
                  <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">City</label>
                  <input value={newCity} onChange={(e) => setNewCity(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Groom Login Email</label>
                <input type="email" required value={newGroomEmail} onChange={(e) => setNewGroomEmail(e.target.value)} placeholder="groom@riya-kabir.in" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Bride Login Email</label>
                <input type="email" required value={newBrideEmail} onChange={(e) => setNewBrideEmail(e.target.value)} placeholder="bride@riya-kabir.in" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">Couple Password</label>
                <input type="text" required value={newGroomPassword} onChange={(e) => { setNewGroomPassword(e.target.value); setNewBridePassword(e.target.value); }} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg border border-stone-300 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-rose-900 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800">Create Wedding Site</button>
            </div>
          </form>
        )}

        {adminTab === 'templates' ? (() => {
          const nonDeletedTemplates = TEMPLATES_DATA.filter((t) => templateStatuses[t.slug] !== 'DELETED');
          const sectionCounts: Record<TemplateSection, number> = {
            all: nonDeletedTemplates.length,
            'indian-sacred': 0,
            'royal-luxury': 0,
            'save-the-date': 0,
            bridesmaid: 0,
            birthdays: 0,
            'baby-shower': 0,
          };
          for (const t of nonDeletedTemplates) {
            sectionCounts[getTemplateSection(t, templateCategories[t.slug])]++;
          }

          return (
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-stone-900">Manage Wedding Templates</h2>
                <p className="text-xs text-stone-500">
                  Filter by user category, click a template to preview, change its category, or deactivate/delete it.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-stone-400" />
                  <input
                    value={tplSearch}
                    onChange={(e) => setTplSearch(e.target.value)}
                    placeholder="Search templates..."
                    className="rounded-lg border border-stone-300 pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={tplFilter}
                  onChange={(e) => setTplFilter(e.target.value as any)}
                  className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="all">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="DEACTIVATED">Deactivated</option>
                </select>
              </div>
            </div>

            {/* User-facing Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 border-b border-stone-100 pb-4">
              {SECTION_TABS.map((sec) => {
                const isSelected = tplSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setTplSection(sec.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-rose-900 text-white shadow-sm'
                        : 'border border-stone-200 bg-stone-50 text-stone-700 hover:border-rose-300'
                    }`}
                  >
                    {sec.label} ({sectionCounts[sec.id]})
                  </button>
                );
              })}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {nonDeletedTemplates.filter((tpl) => {
                const st = templateStatuses[tpl.slug] || 'ACTIVE';
                const matchFilter = tplFilter === 'all' || st === tplFilter;
                const currentSection = getTemplateSection(tpl, templateCategories[tpl.slug]);
                const matchSection = tplSection === 'all' || currentSection === tplSection;
                const q = tplSearch.trim().toLowerCase();
                const matchQ =
                  !q ||
                  tpl.name.toLowerCase().includes(q) ||
                  tpl.slug.toLowerCase().includes(q) ||
                  tpl.categoryLabel.toLowerCase().includes(q);
                return matchFilter && matchSection && matchQ;
              }).map((tpl) => {
                const st = (templateStatuses[tpl.slug] || 'ACTIVE') as 'ACTIVE' | 'DEACTIVATED';
                const currentSection = getTemplateSection(tpl, templateCategories[tpl.slug]);
                return (
                  <div
                    key={tpl.slug}
                    className={`rounded-xl border p-3 space-y-2.5 ${
                      st === 'DEACTIVATED'
                        ? 'border-amber-200 bg-amber-50/40'
                        : 'border-stone-200 bg-white'
                    }`}
                  >
                    <a
                      href={`/t/annu-aman?theme=${tpl.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3 rounded-lg hover:bg-stone-50 p-1 -m-1 transition"
                      title={`Open ${tpl.name} live preview`}
                    >
                      <img
                        src={tpl.screen1}
                        alt={tpl.name}
                        loading="lazy"
                        className="h-16 w-12 shrink-0 rounded-lg object-cover border border-stone-200 group-hover:border-rose-400"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 truncate text-sm font-semibold text-stone-900 group-hover:text-rose-800">
                          <span className="truncate">{tpl.name}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 opacity-50 group-hover:opacity-100" />
                        </div>
                        <div className="truncate text-[11px] text-stone-500">{tpl.slug}</div>
                        <span
                          className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            st === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : st === 'DEACTIVATED'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {st}
                        </span>
                      </div>
                    </a>

                    <div className="pt-1">
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                        Category
                      </label>
                      <select
                        aria-label={`Category for ${tpl.name}`}
                        value={currentSection}
                        onChange={(e) => handleTemplateCategory(tpl.slug, e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-xs font-medium text-stone-800"
                      >
                        {SECTION_TABS.filter((s) => s.id !== 'all').map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1 border-t border-stone-100 text-xs">
                      {st === 'ACTIVE' ? (
                        <button
                          type="button"
                          onClick={() => handleTemplateStatus(tpl.slug, 'DEACTIVATED')}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 font-medium text-amber-900 hover:bg-amber-100"
                        >
                          <Power className="h-3 w-3" /> Deactivate
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleTemplateStatus(tpl.slug, 'ACTIVE')}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1.5 font-medium text-emerald-900 hover:bg-emerald-100"
                        >
                          <Power className="h-3 w-3" /> Activate
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleTemplateStatus(tpl.slug, 'DELETED')}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 font-medium text-red-700 hover:bg-red-100"
                        title="Delete template permanently"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          );
        })() : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-stone-500">
                Couple Wedding Sites ({tenants.length})
              </h2>
            </div>
            {(() => {
              const q = clientSearch.trim().toLowerCase();
              const searchedTenants = q
                ? tenants.filter((t) =>
                    [
                      t.title,
                      t.slug,
                      t.groom_name,
                      t.bride_name,
                      t.city,
                      t.plan_name,
                      t.storage_account_email || '',
                      t.theme_preset || '',
                    ]
                      .join(' ')
                      .toLowerCase()
                      .includes(q),
                  )
                : tenants;
              const stageCounts = {
                ALL: searchedTenants.length,
                ACTIVE: searchedTenants.filter((t) => classifyClientStage(t) === 'ACTIVE').length,
                FUTURE: searchedTenants.filter((t) => classifyClientStage(t) === 'FUTURE').length,
                PREVIOUS: searchedTenants.filter((t) => classifyClientStage(t) === 'PREVIOUS').length,
              };
              const filteredTenants =
                clientStageFilter === 'ALL'
                  ? searchedTenants
                  : searchedTenants.filter((t) => classifyClientStage(t) === clientStageFilter);
              return (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                    <input
                      type="search"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="Search clients by name, slug, city, plan, or storage email..."
                      aria-label="Search clients"
                      className="w-full rounded-xl border border-stone-200 bg-white py-2 pl-9 pr-3 text-xs text-stone-800 placeholder:text-stone-400 focus:border-rose-700 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200 bg-white p-1.5 text-xs">
                    {(
                      [
                        { id: 'ALL', label: 'All Clients' },
                        { id: 'ACTIVE', label: 'Currently Active' },
                        { id: 'FUTURE', label: 'Future Schedules' },
                        { id: 'PREVIOUS', label: 'Previous Clients' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setClientStageFilter(tab.id)}
                        className={`rounded-lg px-2.5 py-1.5 text-left font-medium transition ${
                          clientStageFilter === tab.id
                            ? 'bg-rose-900 text-white'
                            : 'text-stone-600 hover:bg-stone-100'
                        }`}
                      >
                        {tab.label} ({stageCounts[tab.id]})
                      </button>
                    ))}
                  </div>
                  {filteredTenants.length === 0 && (
                    <div className="rounded-xl border border-dashed border-stone-300 bg-white p-5 text-center text-xs text-stone-500">
                      No clients in this category.
                    </div>
                  )}
                  {filteredTenants.map((t) => {
                    const stage = classifyClientStage(t);
                    const timing = formatClientTiming(t);
                    const priceInr = t.plan_price_inr || t.plan_base_price_inr || 999;
                    return (
              <div
                key={t.id}
                onClick={() => setSelectedTenantId(t.id)}
                className={`cursor-pointer rounded-xl border p-4 transition ${
                  selectedTenantId === t.id
                    ? 'border-rose-700 bg-rose-50/40 shadow-sm'
                    : 'border-stone-200 bg-white hover:border-stone-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-stone-900">{t.title}</div>
                    <div className="text-xs text-stone-500">{t.slug}.wedding.com • {t.city || 'India'}</div>
                    <div className="mt-1 text-[11px] font-medium text-stone-600">
                      {timing.detail}
                    </div>
                    {t.storage_account_email && (
                      <div className="mt-0.5 text-[11px] text-indigo-700">
                        Storage: {t.storage_provider} • {t.storage_account_email}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex flex-wrap items-center gap-1">
                      {t.couple_paused === 1 && (
                        <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                          PAUSED
                        </span>
                      )}
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        stage === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : stage === 'FUTURE'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-stone-200 text-stone-700'
                      }`}>
                        {timing.badge}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-900">
                      {t.plan_name} • ₹{priceInr.toLocaleString('en-IN')}
                    </span>
                    <span className="rounded bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
                      {TEMPLATES_DATA.find((tpl) => tpl.slug === t.theme_preset)?.name ||
                        t.theme_preset ||
                        'ROYAL_MAROON'}
                    </span>
                  </div>
                  <a
                    href={`/t/${t.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 font-medium text-rose-800 hover:underline"
                  >
                    Open Site <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
                    );
                  })}
                </>
              );
            })()}
          </div>

          <div className="lg:col-span-2 space-y-6">
            {selectedTenant ? (
              <>
                <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-100 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold text-stone-900">{selectedTenant.title}</h2>
                        {selectedTenant.couple_paused === 1 && (
                          <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                            PAUSED BY COUPLE
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-stone-500">
                        {selectedTenant.groom_name} &amp; {selectedTenant.bride_name} •{' '}
                        <a
                          href={`/t/${selectedTenant.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-rose-800 hover:underline"
                        >
                          /t/{selectedTenant.slug} ↗
                        </a>
                      </p>
                      {selectedTenant.requested_slug && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-950">
                          <span>
                            Requested link change: <strong className="font-mono">/t/{selectedTenant.requested_slug}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSlugApproval(selectedTenant, 'APPROVE')}
                            className="rounded bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                          >
                            Approve Link
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSlugApproval(selectedTenant, 'REJECT')}
                            className="rounded border border-stone-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`/t/${selectedTenant.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-800"
                      >
                        Open Live Site <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <select
                        aria-label="Subscription Plan"
                        value={selectedTenant.plan_id}
                        onChange={(e) => handlePlanChange(selectedTenant.id, e.target.value)}
                        className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium"
                      >
                        {plans.map((p) => (
                          <option key={p.id} value={p.id}>{p.name} (₹{p.price_inr})</option>
                        ))}
                      </select>
                      <button
                        onClick={() => handleStatusToggle(selectedTenant)}
                        className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-50"
                      >
                        {selectedTenant.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTenant(selectedTenant)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete Site
                      </button>
                    </div>
                  </div>

                  {/* Picked Template Display & Selector */}
                  {(() => {
                    const activeTplSlug = selectedTenant.theme_preset || 'ROYAL_MAROON';
                    const matchedTpl = TEMPLATES_DATA.find((tpl) => tpl.slug === activeTplSlug);
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
                        <div className="flex items-center gap-3">
                          {matchedTpl ? (
                            <img
                              src={matchedTpl.screen1}
                              alt={matchedTpl.name}
                              className="h-14 w-10 rounded-lg object-cover border border-stone-200"
                            />
                          ) : (
                            <div className="flex h-14 w-10 items-center justify-center rounded-lg border border-stone-200 bg-rose-900 text-xs font-bold text-amber-200">
                              <Crown className="h-4 w-4" />
                            </div>
                          )}
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                              Picked Template / Theme
                            </div>
                            <div className="text-sm font-bold text-stone-900">
                              {matchedTpl ? matchedTpl.name : activeTplSlug}
                            </div>
                            <div className="text-xs text-stone-500">
                              Slug: <span className="font-mono">{activeTplSlug}</span>
                              {matchedTpl ? ` • ${matchedTpl.categoryLabel}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            aria-label="Picked Template"
                            value={activeTplSlug}
                            onChange={(e) => handleTenantThemeChange(selectedTenant.id, e.target.value)}
                            className="max-w-[220px] rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-800"
                          >
                            <option value="ROYAL_MAROON">Classic Preset (ROYAL_MAROON)</option>
                            {TEMPLATES_DATA.filter((t) => templateStatuses[t.slug] !== 'DELETED').map((t) => (
                              <option key={t.slug} value={t.slug}>
                                {t.name} ({t.slug})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Go-Live Schedule & Plan Duration */}
                  <form onSubmit={handleSaveSchedule} className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-stone-700">
                          Go-Live Schedule &amp; Plan Duration ({selectedTenant.plan_name})
                        </div>
                        <div className="text-xs text-stone-500">
                          {formatClientTiming(selectedTenant).detail}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => applyPlanDurationPreset(30)}
                          className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                        >
                          +30d (1 Month Max)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSchedExpires('')}
                          className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                        >
                          Never-Ending Link
                        </button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3 items-end">
                      <div>
                        <label className="block text-xs font-medium text-stone-600">Client Wants Live On</label>
                        <input
                          type="date"
                          value={schedGoLive}
                          onChange={(e) => setSchedGoLive(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-600">Active Until / Expiry</label>
                        <input
                          type="date"
                          value={schedExpires}
                          onChange={(e) => setSchedExpires(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={schedSaving}
                        className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                      >
                        {schedSaving ? 'Saving...' : 'Save Schedule'}
                      </button>
                    </div>
                  </form>

                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-800">
                      <Settings className="h-4 w-4 text-rose-800" />
                      Admin Feature Overrides (Plan + Overrides)
                    </h3>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {ALL_FEATURE_KEYS.map((key) => {
                        const planVal = Boolean(planFeatures[key]);
                        const ov = overrides[key];
                        return (
                          <div key={key} className="flex items-center justify-between rounded-lg border border-stone-200 px-3 py-2 text-xs">
                            <div>
                              <div className="font-medium text-stone-800">{FEATURE_LABELS[key]}</div>
                              <div className="text-[11px] text-stone-500">
                                Plan: {planVal ? 'Included' : 'Excluded'}
                              </div>
                            </div>
                            <select
                              aria-label={`Override ${key}`}
                              value={ov === true ? 'force_on' : ov === false ? 'force_off' : 'plan'}
                              onChange={(e) => {
                                const v = e.target.value;
                                handleOverrideFeature(
                                  selectedTenant,
                                  key,
                                  v === 'force_on' ? true : v === 'force_off' ? false : null,
                                );
                              }}
                              className="rounded border border-stone-300 px-2 py-1 text-xs"
                            >
                              <option value="plan">Follow Plan</option>
                              <option value="force_on">Force Enable</option>
                              <option value="force_off">Force Disable</option>
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-stone-800">Section Gating Overrides</h3>
                    <div className="mt-2 grid gap-2 sm:grid-cols-3">
                      {(Object.keys(GATING_LABELS) as (keyof GatingConfig)[]).map((gk) => (
                        <label key={gk} className="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-xs">
                          <input
                            type="checkbox"
                            checked={Boolean(gating[gk])}
                            onChange={(e) => handleGatingToggle(selectedTenant, gk, e.target.checked)}
                          />
                          <span>{GATING_LABELS[gk]}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
                  <h3 className="text-base font-bold text-stone-900">RSVP &amp; Entrance Passes</h3>
                  {rsvpSummary && (
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="rounded-lg bg-stone-50 p-3">
                        <div className="text-xs text-stone-500">Responses</div>
                        <div className="text-lg font-bold">{rsvpSummary.total_responses ?? 0}</div>
                      </div>
                      <div className="rounded-lg bg-emerald-50 p-3">
                        <div className="text-xs text-emerald-700">Total Plates</div>
                        <div className="text-lg font-bold text-emerald-900">{rsvpSummary.total_plates ?? 0}</div>
                      </div>
                      <div className="rounded-lg bg-amber-50 p-3">
                        <div className="text-xs text-amber-800">Access Requests</div>
                        <div className="text-lg font-bold text-amber-900">{accessRequests.length}</div>
                      </div>
                    </div>
                  )}

                  {passes.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b text-stone-500">
                            <th className="py-2">Code</th>
                            <th className="py-2">Holder</th>
                            <th className="py-2">Guest</th>
                            <th className="py-2">Status</th>
                            <th className="py-2">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {passes.map((p) => (
                            <tr key={p.id} className="border-b border-stone-100">
                              <td className="py-2 font-mono">{p.pass_code}</td>
                              <td className="py-2 font-medium">{p.holder_name}</td>
                              <td className="py-2">{p.guest_name}</td>
                              <td className="py-2">{p.status}</td>
                              <td className="py-2">
                                {p.status !== 'VOID' && (
                                  <button
                                    onClick={() => handleVoidPass(selectedTenant.id, p.id)}
                                    className="text-red-700 hover:underline"
                                  >
                                    Void
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Per-Couple Dedicated Blob Storage & Account Tracking */}
                <form onSubmit={handleSaveStorage} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-stone-900">Dedicated Blob Storage &amp; Account</h3>
                      <p className="text-xs text-stone-500">
                        Assign a separate free blob storage account per wedding site and record which login email owns it (isolated from other couples).
                      </p>
                    </div>
                    {storageTokenPreview && (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                        Token Saved ({storageTokenPreview})
                      </span>
                    )}
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-stone-600">Storage Service Provider</label>
                      <select
                        value={storageProvider}
                        onChange={(e) => setStorageProvider(e.target.value as any)}
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      >
                        <option value="PLATFORM_DEFAULT">Platform Default (Tenant-Isolated Folder)</option>
                        <option value="VERCEL_BLOB">Vercel Blob (Free Account)</option>
                        <option value="CLOUDINARY">Cloudinary (Free 25GB Account)</option>
                        <option value="SUPABASE_STORAGE">Supabase Storage (Free Bucket)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600">Login Email Used for This Storage</label>
                      <input
                        type="email"
                        value={storageEmail}
                        onChange={(e) => setStorageEmail(e.target.value)}
                        placeholder="e.g. couple.storage1@gmail.com"
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600">
                        Storage Link / Project URL
                      </label>
                      <input
                        type="url"
                        value={storageLink}
                        onChange={(e) => setStorageLink(e.target.value)}
                        placeholder="https://... (Store, Dashboard, or Supabase Project URL)"
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600">
                        Cloud Name / Bucket (Cloudinary or Supabase)
                      </label>
                      <input
                        value={storageBucket}
                        onChange={(e) => setStorageBucket(e.target.value)}
                        placeholder="e.g. dxyz123 or wedding-photos"
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600">
                        API Token / Upload Preset (Encrypted at Rest)
                      </label>
                      <input
                        type="password"
                        value={storageToken}
                        onChange={(e) => setStorageToken(e.target.value)}
                        placeholder={storageTokenPreview ? `Leave blank to keep ${storageTokenPreview}` : 'Paste token / preset / key:secret'}
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600">Notes</label>
                      <input
                        value={storageNotes}
                        onChange={(e) => setStorageNotes(e.target.value)}
                        placeholder="e.g. Free Vercel Hobby #2"
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={storageSaving}
                    className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                  >
                    {storageSaving ? 'Saving...' : 'Save Storage Configuration'}
                  </button>
                </form>
              </>
            ) : (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
                Select a wedding site to manage.
              </div>
            )}
          </div>
        </div>
        )}
      </main>
    </div>
  );
}
