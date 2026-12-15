import {
  ALL_FEATURE_KEYS,
  DEFAULT_GATING_CONFIG,
  type FeatureKey,
  type FeatureMap,
  type FeatureOverrideMap,
  type FeatureStatusReason,
  type FeatureToggleMap,
  type GatingConfig,
  type PlanFeatureSet,
  type ResolvedFeature,
} from '../../../shared/types.js';

export const FEATURE_KEYS = ALL_FEATURE_KEYS;
export { DEFAULT_GATING_CONFIG };

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function parsePlanFeatures(raw: string | PlanFeatureSet): PlanFeatureSet {
  const obj =
    typeof raw === 'string'
      ? safeParseJson<Partial<Record<FeatureKey, unknown>>>(raw, {})
      : raw;
  const result = {} as PlanFeatureSet;
  for (const key of FEATURE_KEYS) {
    result[key] = Boolean(obj?.[key]);
  }
  return result;
}

export function parseFeatureOverrides(
  raw: string | FeatureOverrideMap | null | undefined,
): FeatureOverrideMap {
  const obj =
    typeof raw === 'string'
      ? safeParseJson<Record<string, unknown>>(raw, {})
      : (raw ?? {});
  const result: FeatureOverrideMap = {};
  for (const key of FEATURE_KEYS) {
    const val = obj?.[key];
    if (typeof val === 'boolean') {
      result[key] = val;
    } else if (val === null) {
      result[key] = null;
    }
  }
  return result;
}

export function parseFeatureToggles(
  raw: string | FeatureToggleMap | null | undefined,
): FeatureToggleMap {
  const obj =
    typeof raw === 'string'
      ? safeParseJson<Record<string, unknown>>(raw, {})
      : (raw ?? {});
  const result: FeatureToggleMap = {};
  for (const key of FEATURE_KEYS) {
    const val = obj?.[key];
    if (typeof val === 'boolean') {
      result[key] = val;
    }
  }
  return result;
}

export function parseGatingConfig(
  raw: string | Partial<GatingConfig> | null | undefined,
): GatingConfig {
  const obj =
    typeof raw === 'string'
      ? safeParseJson<Partial<Record<keyof GatingConfig, unknown>>>(raw, {})
      : (raw ?? {});
  return {
    invitationCard:
      typeof obj.invitationCard === 'boolean'
        ? obj.invitationCard
        : DEFAULT_GATING_CONFIG.invitationCard,
    liveUpdates:
      typeof obj.liveUpdates === 'boolean'
        ? obj.liveUpdates
        : DEFAULT_GATING_CONFIG.liveUpdates,
    preweddingGallery:
      typeof obj.preweddingGallery === 'boolean'
        ? obj.preweddingGallery
        : DEFAULT_GATING_CONFIG.preweddingGallery,
    mainGallery:
      typeof obj.mainGallery === 'boolean'
        ? obj.mainGallery
        : DEFAULT_GATING_CONFIG.mainGallery,
    visitorGallery:
      typeof obj.visitorGallery === 'boolean'
        ? obj.visitorGallery
        : DEFAULT_GATING_CONFIG.visitorGallery,
    visitorUpload:
      typeof obj.visitorUpload === 'boolean'
        ? obj.visitorUpload
        : DEFAULT_GATING_CONFIG.visitorUpload,
    rsvpPasses:
      typeof obj.rsvpPasses === 'boolean'
        ? obj.rsvpPasses
        : DEFAULT_GATING_CONFIG.rsvpPasses,
  };
}

export function resolveFeature(
  key: FeatureKey,
  planFeatures: PlanFeatureSet,
  adminOverrides: FeatureOverrideMap,
  coupleToggles: FeatureToggleMap,
): ResolvedFeature {
  const planAllowed = Boolean(planFeatures?.[key]);
  const rawOverride = adminOverrides?.[key];
  const adminOverride = typeof rawOverride === 'boolean' ? rawOverride : null;
  const permittedByPlatform = adminOverride ?? planAllowed;
  const coupleEnabled = coupleToggles?.[key] ?? true;
  const effectiveEnabled = permittedByPlatform && coupleEnabled;
  const reason: FeatureStatusReason = !permittedByPlatform
    ? 'PLAN_EXCLUDED'
    : !coupleEnabled
      ? 'COUPLE_DISABLED'
      : 'ENABLED';

  return {
    key,
    planAllowed,
    adminOverride,
    permittedByPlatform,
    coupleEnabled,
    effectiveEnabled,
    reason,
  };
}

export function resolveFeatures(
  planFeatures: PlanFeatureSet,
  adminOverrides: FeatureOverrideMap,
  coupleToggles: FeatureToggleMap,
): FeatureMap {
  const map = {} as FeatureMap;
  for (const key of FEATURE_KEYS) {
    map[key] = resolveFeature(key, planFeatures, adminOverrides, coupleToggles);
  }
  return map;
}
