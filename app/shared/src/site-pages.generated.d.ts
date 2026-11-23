// TEMPORARY (CR23 package A1): types of the stand-in for E1's generated SP kit (PLAN.md D1). Replaced by E1's generated .d.ts.

export interface SpLive {
  live: boolean | null;
  by: '' | 'inventory' | 'content_log' | 'ladder';
  http_status: number;
  status_at: string;
}

export interface SpOwnPage {
  url: string;
  title: string;
  h1: string;
  source: 'ours';
  keyword: string;
  kind: 'published' | 'written';
  ladder_id: string;
  ai: boolean;
  http_status: number;
  status_at: string;
}

export interface SpConsolidate {
  from: string;
  to: string;
  kind: 'copy' | 'improved_elsewhere' | 'same_search';
}

export interface SpPageAction {
  action: 'improve' | 'new';
  /** where the page is written (the improved page's own address, or the new page's) */
  url: string;
  /** the page that is improved ('' for a new page) */
  existing_url: string;
  source: '' | 'named' | 'ladder' | 'own_page' | 'choice' | 'found';
  live: SpLive;
  copies: { url: string; of: string }[];
  moved: { from: string; to: string; why: string } | null;
  adopted: { url: string; why: string } | null;
  consolidate: SpConsolidate[];
  why: string;
}

type Row = Record<string, unknown>;

export interface SpOwner {
  search: string;
  ladder_id: string;
  rung: number;
  source: 'ladder' | 'content_log';
  supporting?: string[];
}

export interface SpPageActionInput {
  keyword: string;
  market?: string;
  home?: string;
  ladder_id?: string;
  ladder_target_url?: string;
  existing_page_url?: string;
  ladder_row?: Row | null;
  pages?: readonly Row[];
  logs?: readonly Row[];
  ladders?: readonly Row[];
  choice?: '' | 'auto' | 'new';
  /** E1's kit takes the website's domain too (only its own host's pages count) */
  domain?: string;
  now?: number;
}

export declare const SP: {
  FRESH_DAYS: number;
  MARKET_WORDS: Record<string, string[]>;
  marketKey(keyword: string, market?: string): string;
  sameSearch(a: string, b: string, market?: string): boolean;
  liveOf(url: string, o: { pages?: readonly Row[]; logs?: readonly Row[]; ladders?: readonly Row[]; now?: number }): SpLive;
  ownPages(logs: readonly Row[], ladders: readonly Row[], o?: { domain?: string; home?: string }): SpOwnPage[];
  sitePages(pages: readonly Row[], logs: readonly Row[], ladders: readonly Row[], o?: { domain?: string; home?: string }): Row[];
  copyOf(url: string, pages: readonly (Row | string)[]): string;
  improvesOf(log: Row | null | undefined, ladder?: Row | null): string;
  pageAction(o: SpPageActionInput): SpPageAction;
  /** D9 (PLAN ADDENDUM 1): the search a page belongs to */
  ownerOf(url: string, o: { ladders?: readonly Row[]; logs?: readonly Row[]; market?: string }): SpOwner | null;
  /** D9: may the page be refreshed for this keyword (its owner's search, or a supporting search of its ladder row) */
  mayRefresh(url: string, keyword: string, o: { ladders?: readonly Row[]; logs?: readonly Row[]; market?: string }): { ok: boolean; owner: SpOwner | null; why: string };
};
