import { and, eq } from 'drizzle-orm';
import type { ClickRateMode } from '@seo/shared';
import { db, schema } from '../db';
import type { SiteRow } from '../db/schema';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md): the switch and what the app shows. The weekly reading is clickReading.ts, the title and
// description changes are snippetChanges.ts. Off (the default): nothing here is read, asked or shown.

export const clickRateModeOf = (site: Pick<SiteRow, 'clickRateMode'>): ClickRateMode => (site.clickRateMode === 'on' || site.clickRateMode === 'shadow' ? site.clickRateMode : 'off');

/** Platform admins only (the route checks). Off keeps what was read; it is only no longer read, checked or shown. */
export async function setClickRateMode(site: SiteRow, mode: ClickRateMode): Promise<{ mode: ClickRateMode }> {
  await db.update(schema.sites).set({ clickRateMode: mode }).where(and(eq(schema.sites.id, site.id), eq(schema.sites.orgId, site.orgId)));
  return { mode };
}
