// CR26 fix round (review M6): the sidebar marks a page "Off" when its work is switched off for the website. It read the whole Website
// settings (five engine table reads, ladder callbacks and the competitor list) on every page of every website, only for four switches.
// This is the one small read it needs: the website's monitors row (cached by the engine client like every other table read), through the
// same rule as the settings page (monitorsFromRow), so the sidebar and Website settings never disagree.
import type { NavSwitches } from '@seo/shared';
import type { SiteRow } from '../db/schema';
import { siteRows } from '../n8n/client';
import { monitorsFromRow } from './data';
import type { MonitorsRow } from '@seo/shared';

/** The four switches the sidebar reads; null when the website has no monitors row yet (nothing is shown as off). */
export function navSwitchesOf(row: MonitorsRow | undefined): NavSwitches | null {
  const m = monitorsFromRow(row);
  if (!m) return null;
  return { aiVisibility: m.aiVisibility, backlinks: m.backlinks, linkBuilder: m.linkBuilder, ...(m.indexWatch !== undefined ? { indexWatch: m.indexWatch } : {}) };
}

export async function navSwitchesData(site: Pick<SiteRow, 'domain'>): Promise<NavSwitches | null> {
  const rows = await siteRows<MonitorsRow>('monitors', site.domain, { max: 5 });
  return navSwitchesOf(rows[0]);
}
