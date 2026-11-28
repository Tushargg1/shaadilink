import { Router } from 'express';
import type { TenantBootstrapResponse } from '../../../shared/types.js';
import { toPublicTenantSummary } from '../middleware/tenant.js';

export function createTenantRouter(): Router {
  const router = Router();

  router.get('/tenant/bootstrap', (req, res) => {
    if (!req.tenantCtx) {
      const payload: TenantBootstrapResponse = {
        mode: 'PLATFORM',
        tenant: null,
        plan: null,
        features: null,
        gatingConfig: null,
        auth: {
          platformUser: req.auth?.platformUser ?? null,
          coupleUser: null,
          guest: null,
        },
      };
      res.json(payload);
      return;
    }

    const { tenant, plan, features, gatingConfig } = req.tenantCtx;
    const payload: TenantBootstrapResponse = {
      mode: 'TENANT',
      tenant: toPublicTenantSummary(tenant),
      plan: {
        id: plan.id,
        slug: plan.slug,
        name: plan.name,
      },
      features,
      gatingConfig,
      auth: {
        platformUser: null,
        coupleUser: req.auth?.coupleUser ?? null,
        guest: req.auth?.guest ?? null,
      },
    };
    res.json(payload);
  });

  return router;
}
