import type { NextFunction, Request, Response } from 'express';
import type { FeatureKey, GatingSectionKey } from '../../../shared/types.js';

export function requireFeature(key: FeatureKey) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.tenantCtx) {
      res.status(404).json({ error: 'TENANT_NOT_FOUND' });
      return;
    }

    const feature = req.tenantCtx.features[key];
    if (!feature || !feature.effectiveEnabled) {
      res.status(403).json({
        error: !feature?.permittedByPlatform
          ? 'FEATURE_EXCLUDED_BY_PLAN'
          : 'FEATURE_DISABLED',
        feature: key,
        reason: feature?.reason ?? 'PLAN_EXCLUDED',
      });
      return;
    }

    next();
  };
}

export function requireSectionAccess(section: GatingSectionKey) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.tenantCtx) {
      res.status(404).json({ error: 'TENANT_NOT_FOUND' });
      return;
    }

    if (!req.tenantCtx.features.guest_gating.effectiveEnabled) {
      next();
      return;
    }

    if (!req.tenantCtx.gatingConfig[section]) {
      next();
      return;
    }

    if (
      req.auth?.guest ||
      req.auth?.coupleUser?.role === 'GROOM' ||
      req.auth?.coupleUser?.role === 'BRIDE'
    ) {
      next();
      return;
    }

    if (req.auth?.coupleUser) {
      res.status(403).json({ error: 'FORBIDDEN', section });
      return;
    }

    res.status(401).json({ error: 'GUEST_AUTH_REQUIRED', section });
  };
}
