export const ALL_FEATURE_KEYS = [
  'extra_festivals',
  'family_details',
  'prewedding_gallery',
  'live_updates',
  'guest_gating',
  'main_gallery',
  'visitor_gallery',
  'rsvp_passes',
] as const;

export type FeatureKey = (typeof ALL_FEATURE_KEYS)[number];

export type FeatureStatusReason = 'ENABLED' | 'PLAN_EXCLUDED' | 'COUPLE_DISABLED';

export type UserRole = 'PLATFORM_ADMIN' | 'GROOM' | 'BRIDE' | 'SCANNER';
export type SessionScope = 'PLATFORM' | 'COUPLE' | 'GUEST';
export type SessionRole = UserRole | 'GUEST';

export type TenantStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED';

export type ThemePreset =
  | 'ROYAL_MAROON'
  | 'MARIGOLD_DUSK'
  | 'KALYANA_MANDAPAM'
  | 'MIDNIGHT_NIKAH'
  | 'MINIMALIST_IVORY'
  | (string & {});

export type RevealStyle = 'CURTAIN' | 'ENVELOPE' | 'NONE';

export type EventCategory =
  | 'MAIN_WEDDING'
  | 'HALDI'
  | 'MEHENDI'
  | 'SANGEET'
  | 'RECEPTION'
  | 'OTHER';

export type FamilySide = 'GROOM' | 'BRIDE';

export type MediaBucket =
  | 'PREWEDDING'
  | 'MAIN_GALLERY'
  | 'VISITOR_GALLERY'
  | 'FAMILY'
  | 'COUPLE_AVATAR';

export type MediaUploaderRole = 'PLATFORM_ADMIN' | 'GROOM' | 'BRIDE' | 'SCANNER' | 'GUEST';
export type MediaApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type LiveUpdateCategory = 'BARAAT' | 'FOOD_DINNER' | 'EVENT' | 'GENERAL';
export type LiveUpdatePublisherRole = 'GROOM' | 'BRIDE' | 'PLATFORM_ADMIN';

export type GuestSide = 'GROOM' | 'BRIDE' | 'BOTH';
export type GuestStatus = 'APPROVED' | 'REVOKED';
export type GuestSource = 'COUPLE_LIST' | 'ACCESS_REQUEST' | 'GUEST_REFERRAL';

export type AccessRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type AttendingStatus = 'ATTENDING' | 'NOT_ATTENDING';
export type MealPreference = 'VEG' | 'NON_VEG' | 'JAIN' | 'MIXED';
export type PassStatus = 'VALID' | 'CHECKED_IN' | 'VOID';

export type GatingSectionKey =
  | 'invitationCard'
  | 'liveUpdates'
  | 'preweddingGallery'
  | 'mainGallery'
  | 'visitorGallery'
  | 'visitorUpload'
  | 'rsvpPasses';

export interface ResolvedFeature {
  key: FeatureKey;
  planAllowed: boolean;
  adminOverride: boolean | null;
  permittedByPlatform: boolean;
  coupleEnabled: boolean;
  effectiveEnabled: boolean;
  reason: FeatureStatusReason;
}

export type FeatureMap = Record<FeatureKey, ResolvedFeature>;
export type PlanFeatureSet = Record<FeatureKey, boolean>;
export type FeatureOverrideMap = Partial<Record<FeatureKey, boolean | null>>;
export type FeatureToggleMap = Partial<Record<FeatureKey, boolean>>;

export interface GatingConfig {
  invitationCard: boolean;
  liveUpdates: boolean;
  preweddingGallery: boolean;
  mainGallery: boolean;
  visitorGallery: boolean;
  visitorUpload: boolean;
  rsvpPasses: boolean;
}

export const DEFAULT_GATING_CONFIG: GatingConfig = {
  invitationCard: false,
  liveUpdates: true,
  preweddingGallery: true,
  mainGallery: true,
  visitorGallery: true,
  visitorUpload: true,
  rsvpPasses: true,
};

export interface SubscriptionPlanDto {
  id: string;
  slug: string;
  name: string;
  priceInr: number;
  maxEvents: number;
  maxGuests: number;
  maxPhotos: number;
  features: PlanFeatureSet;
  isActive: boolean;
  createdAt: string;
}

export interface TenantDto {
  id: string;
  slug: string;
  title: string;
  groomName: string;
  brideName: string;
  weddingDate: string;
  weddingTime?: string;
  city: string;
  venueName?: string;
  venueAddress?: string;
  mapUrl?: string;
  latitude?: number | null;
  longitude?: number | null;
  heroImageUrl?: string;
  groomImageUrl?: string;
  brideImageUrl?: string;
  themePreset: ThemePreset;
  revealStyle: RevealStyle;
  musicEnabled: boolean;
  musicUrl: string | null;
  hashtag: string;
  blessingText: string;
  heroSubtitle: string;
  storyText: string;
  groomBio: string;
  groomPhotoMediaId: string | null;
  brideBio: string;
  bridePhotoMediaId: string | null;
  planId: string;
  planPurchased?: boolean;
  planPriceInr?: number;
  planPurchasedAt?: string | null;
  requestedSlug?: string | null;
  customDomain?: string | null;
  couplePaused?: boolean;
  adminFeatureOverrides: FeatureOverrideMap;
  coupleFeatureToggles: FeatureToggleMap;
  gatingConfig: GatingConfig;
  status: TenantStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PublicTenantSummary {
  id: string;
  slug: string;
  title: string;
  groomName: string;
  brideName: string;
  weddingDate: string;
  weddingTime?: string;
  city: string;
  venueName?: string;
  venueAddress?: string;
  mapUrl?: string;
  latitude?: number | null;
  longitude?: number | null;
  heroImageUrl?: string;
  groomImageUrl?: string;
  brideImageUrl?: string;
  themePreset: ThemePreset;
  revealStyle: RevealStyle;
  musicEnabled: boolean;
  musicUrl: string | null;
  hashtag: string;
  blessingText: string;
  heroSubtitle: string;
  storyText: string;
  groomBio: string;
  groomPhotoMediaId: string | null;
  brideBio: string;
  bridePhotoMediaId: string | null;
  planPurchased?: boolean;
  planPriceInr?: number;
  requestedSlug?: string | null;
  customDomain?: string | null;
  couplePaused?: boolean;
  status: TenantStatus;
}

export function getTemplatePriceInr(category?: string, slug?: string): number {
  const cat = (category || '').toLowerCase();
  const s = (slug || '').toLowerCase();
  if (cat === 'traditional' || s === 'royal-palace' || s === 'lotus-palace' || cat === 'missingpiece') {
    return 3999;
  }
  if (cat.startsWith('onthelist') || cat === 'zareqia') {
    return 2999;
  }
  if (cat === 'aika-book' || cat === 'webgency' || cat === 'modern') {
    return 1999;
  }
  return 999;
}

export interface AuthUserDto {
  id: string;
  tenantId: string | null;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface GuestDto {
  id: string;
  tenantId: string;
  fullName: string;
  normalizedName: string;
  phoneRaw: string;
  normalizedPhone: string;
  side: GuestSide;
  maxPartySize: number;
  status: GuestStatus;
  source: GuestSource;
  referredByGuestId?: string | null;
  referredByName?: string;
  referredByPhone?: string;
  revokedAt?: string | null;
  createdAt: string;
}

export interface EventDto {
  id: string;
  tenantId: string;
  title: string;
  category: EventCategory;
  isExtraFestival: boolean;
  isVisible: boolean;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  venueAddress: string;
  mapUrl: string;
  latitude: number | null;
  longitude: number | null;
  dressCode: string;
  description: string;
  sortOrder: number;
  createdAt: string;
}

export interface FamilyMemberDto {
  id: string;
  tenantId: string;
  side: FamilySide;
  name: string;
  designation: string;
  relationNote: string;
  photoMediaId: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface MediaAssetDto {
  id: string;
  tenantId: string;
  bucket: MediaBucket;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  caption: string;
  eventTag: string;
  uploadedByRole: MediaUploaderRole;
  uploadedByGuestId: string | null;
  uploadedByName: string;
  approvalStatus?: MediaApprovalStatus;
  sortOrder: number;
  url: string;
  createdAt: string;
}

export interface LiveUpdateDto {
  id: string;
  tenantId: string;
  eventId: string | null;
  category: LiveUpdateCategory;
  title: string;
  message: string;
  isPinned: boolean;
  publishedByUserId: string | null;
  publishedByRole: LiveUpdatePublisherRole;
  publishedByName: string;
  createdAt: string;
}

export interface AccessRequestDto {
  id: string;
  tenantId: string;
  fullName: string;
  normalizedName: string;
  phoneRaw: string;
  normalizedPhone: string;
  note: string;
  sideHint: GuestSide;
  status: AccessRequestStatus;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface RsvpDto {
  id: string;
  tenantId: string;
  guestId: string;
  attendingStatus: AttendingStatus;
  partySize: number;
  mealPreference: MealPreference;
  attendeeNames: string[];
  dietaryNotes: string;
  updatedAt: string;
  createdAt: string;
}

export interface EntrancePassDto {
  id: string;
  tenantId: string;
  rsvpId: string;
  guestId: string;
  passCode: string;
  passToken: string;
  memberIndex: number;
  holderName: string;
  status: PassStatus;
  checkedInAt: string | null;
  checkedInByUserId: string | null;
  qrDataUrl?: string;
  createdAt: string;
}

export interface PublicCardResponse {
  tenant: PublicTenantSummary;
  events: any[];
  familyMembers: any[];
  preweddingPhotos: any[];
  features: {
    extraFestivals: boolean;
    familyDetails: boolean;
    preweddingGallery: boolean;
    liveUpdates: boolean;
    mainGallery: boolean;
    visitorGallery: boolean;
    rsvpPasses: boolean;
  };
  gatingConfig?: GatingConfig;
}

export interface TenantBootstrapResponse {
  mode: 'PLATFORM' | 'TENANT';
  tenant: PublicTenantSummary | null;
  plan: { id: string; slug: string; name: string } | null;
  features: FeatureMap | null;
  gatingConfig: GatingConfig | null;
  disabledTemplates?: Record<string, string>;
  auth: {
    platformUser: AuthUserDto | null;
    coupleUser: AuthUserDto | null;
    guest: GuestDto | null;
  };
}

export interface CoupleDashboardStats {
  guestCount: number;
  pendingRequests: number;
  rsvpCount: number;
  totalPlates: number;
  checkedInPasses: number;
  mainPhotos: number;
  visitorPhotos: number;
}

export interface RsvpSummaryDto {
  totalPlates: number;
  attendingRsvps: number;
  declinedRsvps: number;
  mealBreakdown: Record<MealPreference, number>;
  rsvps: Array<RsvpDto & { guestName: string; guestPhone: string }>;
}

export type ScannerScanResponse =
  | { result: 'CHECKED_IN'; pass: EntrancePassDto }
  | { result: 'ALREADY_CHECKED_IN'; checkedInAt: string; holderName: string }
  | { result: 'VOID_PASS' }
  | { result: 'INVALID_PASS' };

export interface ScannerStatsDto {
  totalPasses: number;
  checkedInCount: number;
  remainingCount: number;
  totalPlates: number;
}
