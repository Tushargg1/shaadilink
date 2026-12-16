import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { TenantBootstrapResponse } from '../../../shared/types.js';
import { toPublicTenantSummary } from '../middleware/tenant.js';

function loadDisabledTemplates(db: DatabaseSync): Record<string, string> {
  const rows = db.prepare(`SELECT slug, status FROM template_overrides WHERE status != 'ACTIVE'`).all() as Array<{
    slug: string;
    status: string;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.slug] = r.status;
  }
  return map;
}

export function createTenantRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/tenant/bootstrap', (req, res) => {
    const disabledTemplates = loadDisabledTemplates(db);

    if (!req.tenantCtx) {
      const payload: TenantBootstrapResponse = {
        mode: 'PLATFORM',
        tenant: null,
        plan: null,
        features: null,
        gatingConfig: null,
        disabledTemplates,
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
      disabledTemplates,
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
