import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode, type RefObject } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import {
  Activity,
  BellRing,
  Briefcase,
  Stamp,
  Swords,
  Telescope,
  Bot,
  ScanSearch,
  Building2,
  Check,
  ChevronRight,
  ChevronsUpDown,
  FileText,
  FileSearch,
  Gauge,
  Globe,
  Handshake,
  LayoutDashboard,
  Lightbulb,
  Link2,
  ListChecks,
  LogOut,
  Menu as MenuIcon,
  PenSquare,
  Plus,
  Settings,
  Shield,
  Sparkles,
  TrendingUp,
  User,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { isClientRole, MODES, ROLE_LABELS, type Org, type Site } from '@seo/shared';
import { useApplyBrand, usePortalBrand } from '@/lib/portal';
import { GuideIndexButton } from '@/components/guide';
import { CompanyMfaGate, COMPANY_MFA_CODES } from '@/components/identity/CompanyMfaGate';
import { ApiRequestError } from '@/lib/api';
import { lastSite, makeCan, OrgContext, rememberSite, useOrgCtx, type OrgContextValue } from '@/lib/context';
import { paths } from '@/lib/paths';
import { useKi, useLogout, useMe, useNavSwitches, useOrg, useSites } from '@/lib/queries';
import { CreditBanner, CreditPill } from '@/pages/settings/_components/credits/CreditsShell';
import { cn } from '@/lib/utils';
import { PageLoader } from '../ui/feedback';
import { CompanyUnavailable } from './CompanyUnavailable';
import { Avatar } from '../ui/misc';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '../ui/overlay';
import { CollapsePanel } from '../insight/disclosure';
import { Brand, pageTitle } from './Brand';
import { rememberOrg } from './HomeRedirect';
import { ThemeMenu } from './ThemeMenu';
import { AdvancedNavGroup } from './AdvancedNavGroup';
import { ADVANCED_COMPANY_PAGES, ADVANCED_SITE_PAGES, useAdvancedNav } from '@/lib/nav-advanced';
import { useDocumentTitle, useScrolled } from './useDocumentTitle';

type IconType = ComponentType<{ className?: string }>;

/** The website pages in the sidebar (path segment under /o/:orgId/sites/:siteId/). */
/** `ki`: a KI page (2026-11-08), listed only where the website's KI is visible to this person (`useKi(...).visible`): Off sites see nothing new. */
/**
 * CR26-W (client report 2026-11-26, I3 "all the features in the same scenario"): the pages come in groups. The main path (`core`:
 * Overview, Pipeline, Recommendations, Content) is always in view; the other pages sit in three groups that open with one click (the group
 * of the current page is open); Website settings comes last. `monitor`: the setting that switches the page's work off for the website
 * (the link stays, muted, with "Off"). One flat array, in the sidebar's order (tests, the page titles and the portal read it).
 */
export type SiteNavGroup = 'core' | 'search' | 'health' | 'growth' | 'settings';
export type SiteNavMonitor = 'aiVisibility' | 'backlinks' | 'linkBuilder' | 'indexWatch';
export interface SiteNavEntry {
  to: string;
  label: string;
  icon: IconType;
  group: SiteNavGroup;
  ki?: true;
  monitor?: SiteNavMonitor;
}
export const SITE_NAV: SiteNavEntry[] = [
  { to: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'core' },
  { to: 'pipeline', label: 'Pipeline', icon: Workflow, group: 'core' },
  { to: 'recommendations', label: 'Recommendations', icon: Lightbulb, group: 'core' },
  { to: 'content', label: 'Content', icon: PenSquare, group: 'core' },
  { to: 'search', label: 'Search & traffic', icon: TrendingUp, group: 'search' },
  { to: 'rankings', label: 'Rankings', icon: Activity, group: 'search' },
  { to: 'keywords', label: 'Keyword research', icon: Telescope, group: 'search', ki: true },
  { to: 'competitors', label: 'Competitors', icon: Swords, group: 'search', ki: true },
  { to: 'technical', label: 'Technical health', icon: Gauge, group: 'health' },
  { to: 'indexing', label: 'Indexing', icon: FileSearch, group: 'health', monitor: 'indexWatch' },
  { to: 'crawlers', label: 'Crawlers', icon: ScanSearch, group: 'health' },
  { to: 'alerts', label: 'Alerts & check-ins', icon: BellRing, group: 'health' },
  { to: 'ai', label: 'AI visibility', icon: Bot, group: 'growth', monitor: 'aiVisibility' },
  { to: 'backlinks', label: 'Backlinks', icon: Link2, group: 'growth', monitor: 'backlinks' },
  { to: 'links', label: 'Link building', icon: Handshake, group: 'growth', monitor: 'linkBuilder' },
  { to: 'settings', label: 'Website settings', icon: Settings, group: 'settings' },
];

/** CR26-W: the groups that fold, in order (Overview, Pipeline, Recommendations and Content above them; Website settings below). */
export const SITE_NAV_GROUPS: { id: Exclude<SiteNavGroup, 'core' | 'settings'>; label: string }[] = [
  { id: 'search', label: 'Search' },
  { id: 'health', label: 'Site health' },
  { id: 'growth', label: 'AI and links' },
];

/** CR26-W: a page whose work is switched off for this website (shown muted with "Off", never hidden). No settings read: nothing is off. */
export const navItemOff = (n: Pick<SiteNavEntry, 'monitor'>, monitors: Partial<Record<SiteNavMonitor, boolean | undefined>> | null | undefined): boolean =>
  !!n.monitor && !!monitors && monitors[n.monitor] === false;

/** CR26-W: the website page a path is on (`/o/o1/sites/s1/pipeline/ladders/x` -> `pipeline`), '' elsewhere. */
export function sitePageOf(pathname: string): string {
  const m = pathname.match(/^\/o\/[^/]+\/sites\/[^/]+\/([^/?#]+)/);
  return m && m[1] !== 'new' ? m[1] : '';
}

/** CR26-W: the sidebar's parts for one person: the main path, the groups (with whether the current page is in one) and the settings. */
export function siteNavSections(items: readonly SiteNavEntry[], current: string) {
  return {
    core: items.filter((n) => n.group === 'core'),
    groups: SITE_NAV_GROUPS.map((g) => {
      const list = items.filter((n) => n.group === g.id);
      return { ...g, items: list, active: list.some((n) => n.to === current) };
    }).filter((g) => g.items.length),
    settings: items.filter((n) => n.group === 'settings'),
  };
}

/** The website pages one person sees: the KI pages only when that website's KI is visible to them. */
export const siteNavFor = (kiVisible: boolean) => SITE_NAV.filter((n) => !n.ki || kiVisible);

/** G5: the website pages of an agency's client portal (what a client person sees; the server opens exactly these to client roles) */
export const PORTAL_SITE_PAGES = ['overview', 'recommendations', 'search', 'rankings', 'technical', 'ai', 'backlinks'] as const;
export const PORTAL_SITE_NAV = SITE_NAV.filter((n) => (PORTAL_SITE_PAGES as readonly string[]).includes(n.to));

/** G5: whether a path under /o/:orgId is part of the client portal ('' index, the site pages above, reports, approvals) */
export function portalPathAllowed(rest: string[]): boolean {
  if (!rest.length) return true;
  if (rest[0] === 'reports' || rest[0] === 'approvals') return rest.length <= 2;
  if (rest[0] === 'sites' && rest[1] && rest[1] !== 'new') return !rest[2] || ((PORTAL_SITE_PAGES as readonly string[]).includes(rest[2]) && rest.length === 3);
  return false;
}

/** "Overview · techand.ai | Alaventra" / "Runs · Acme | Alaventra", from the URL the layout already knows. */
function shellTitle(pathname: string, org: Org, sites: Site[]): string {
  const rest = pathname.slice(`/o/${org.id}`.length).split('/').filter(Boolean);
  if (rest[0] === 'sites' && rest[1] && rest[1] !== 'new') {
    const site = sites.find((s) => s.id === rest[1]);
    const label =
      rest[2] === 'pipeline' && rest[3] === 'new'
        ? 'New keyword ladder'
        : rest[2] === 'pipeline' && rest[3] === 'ladders'
          ? 'Keyword ladder'
          : SITE_NAV.find((n) => n.to === rest[2])?.label;
    return pageTitle(label, site?.domain ?? 'Website');
  }
  const mode = rest[0] === 'tools' && rest[1] ? (MODES as Record<string, { title: string } | undefined>)[rest[1]]?.title : undefined;
  const label: Record<string, string> = {
    tools: mode ?? 'Run an analysis',
    runs: rest[1] ? 'Run' : 'Runs',
    reports: rest[1] ? 'Report' : 'Reports',
    settings: 'Company settings',
    sites: 'Add a website',
    clients: 'Clients',
    approvals: 'Approvals',
  };
  return pageTitle(label[rest[0] ?? ''], org.name);
}

export function OrgLayout() {
  const { orgId = '' } = useParams();
  const me = useMe();
  const org = useOrg(orgId);
  const sites = useSites(orgId);
  const loc = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const scrolled = useScrolled();
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);

  useEffect(() => setMobileOpen(false), [loc.pathname]);
  // the drawer only exists below lg: widening the window closes it (the page behind would otherwise stay inert)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => mq.matches && setMobileOpen(false);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  // focus moves into the drawer when it opens (retried for a few frames: the drawer becomes visible with the next style update)
  // and back to the menu button when it closes
  useEffect(() => {
    if (!mobileOpen) {
      if (drawer.current?.contains(document.activeElement)) menuButton.current?.focus();
      return;
    }
    let frame = 0;
    let tries = 0;
    const focusIn = () => {
      const close = drawer.current?.querySelector<HTMLElement>('[data-drawer-close]');
      close?.focus();
      if (close && document.activeElement !== close && tries++ < 10) frame = requestAnimationFrame(focusIn);
    };
    focusIn();
    return () => cancelAnimationFrame(frame);
  }, [mobileOpen]);
  useEffect(() => {
    if (org.data) rememberOrg(org.data.id);
  }, [org.data]);
  // Escape closes the phone drawer
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const ctx = useMemo<OrgContextValue | null>(() => {
    if (!me.data || !org.data || !sites.data) return null;
    return { me: me.data, org: org.data, role: org.data.role, sites: sites.data, can: makeCan(org.data.role) };
  }, [me.data, org.data, sites.data]);

  // G5: a client person inside a white-label workspace sees the agency's brand (on the app host too)
  const portal = !!ctx && isClientRole(ctx.role);
  useApplyBrand(portal ? ctx?.org.brand : null);
  // the title names the brand in force: re-render when it arrives
  usePortalBrand();
  useDocumentTitle(ctx ? shellTitle(loc.pathname, ctx.org, ctx.sites) : null);

  // G1: the company requires two-step verification and this session has not passed it
  if (org.isError && org.error instanceof ApiRequestError && COMPANY_MFA_CODES.includes(org.error.code ?? '')) return <CompanyMfaGate error={org.error} />;
  if (org.isError) return <CompanyUnavailable error={org.error} onRetry={() => void org.refetch()} />;
  if (!ctx) return <PageLoader fullPage />;
  // G5: a client person stays inside the portal's pages
  if (portal && !portalPathAllowed(loc.pathname.slice(`/o/${ctx.org.id}`.length).split('/').filter(Boolean))) return <Navigate to={paths.org(ctx.org.id)} replace />;

  return (
    <OrgContext.Provider value={ctx}>
      <div className="min-h-dvh bg-page lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
        {/* phone / tablet top bar: the hairline appears once the page scrolls */}
        <div
          className={cn(
            'sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-surface/90 px-4 backdrop-blur-md transition-[border-color,box-shadow] duration-200 ease-brand sm:px-6 lg:hidden',
            scrolled ? 'border-line shadow-card' : 'border-transparent',
          )}
          inert={mobileOpen || undefined}
        >
          <Brand to={paths.org(orgId)} />
          <div className="flex items-center gap-1">
            <ThemeMenu />
            <button
              ref={menuButton}
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex size-10 items-center justify-center rounded-lg text-ink-2 transition-colors duration-150 ease-brand hover:bg-surface-2 hover:text-ink active:bg-surface-3"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              aria-controls="app-sidebar"
            >
              <MenuIcon className="size-5" />
            </button>
          </div>
        </div>
        {mobileOpen && <div className="fixed inset-0 z-40 animate-fade-in bg-black/45 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden />}
        <aside
          ref={drawer}
          id="app-sidebar"
          className={cn(
            'fixed inset-y-0 left-0 z-50 flex w-[288px] max-w-[85vw] flex-col border-r border-line bg-surface shadow-overlay transition-[translate,visibility] duration-200 ease-brand',
            'lg:visible lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:w-auto lg:max-w-none lg:translate-x-0 lg:shadow-none',
            // opening: visible at once (focus moves in right away), then slides; closing: slides, then hides
            mobileOpen ? 'visible translate-x-0 transition-[translate]' : 'invisible -translate-x-full',
          )}
          aria-label="Sidebar"
        >
          {portal ? <PortalSidebar onClose={() => setMobileOpen(false)} /> : <Sidebar onClose={() => setMobileOpen(false)} />}
        </aside>
        <main className="min-w-0" inert={mobileOpen || undefined}>
          <div className="mx-auto w-full max-w-[1280px] px-4 pb-12 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-9">
            {/* credits running low / out / schedules paused (never in a client's portal) */}
            {!portal && <CreditBanner />}
            <Outlet />
          </div>
        </main>
      </div>
    </OrgContext.Provider>
  );
}

/** /o/:orgId: the last website used, the first one, or "add your first website". */
export function OrgIndex() {
  const { orgId = '' } = useParams();
  const sites = useSites(orgId);
  if (!sites.data) return <PageLoader />;
  if (!sites.data.length) return <Navigate to={paths.newSite(orgId)} replace />;
  const last = lastSite(orgId);
  const site = sites.data.find((s) => s.id === last) ?? sites.data[0];
  return <Navigate to={paths.site(orgId, site.id)} replace />;
}

function useCurrentSite(sites: Site[], orgId: string): Site | null {
  const { siteId } = useParams();
  const loc = useLocation();
  const fromQuery = new URLSearchParams(loc.search).get('site');
  const id = siteId ?? fromQuery ?? lastSite(orgId);
  return sites.find((s) => s.id === id) ?? sites[0] ?? null;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';

/** A switcher row: small caption, the current value and the up/down chevron. */
const switcherRow =
  'group flex w-full items-center gap-2.5 px-3 py-2.5 text-left short:py-2 transition-colors duration-150 ease-brand hover:bg-surface-2 data-[state=open]:bg-surface-2';

function Sidebar({ onClose }: { onClose: () => void }) {
  const { me, org, sites, role, can } = useOrgCtx();
  const site = useCurrentSite(sites, org.id);
  const navigate = useNavigate();
  const logout = useLogout();
  const nav = useRef<HTMLElement>(null);
  const moreBelow = useMoreBelow(nav, site?.id);
  // KI (2026-11-08): the Competitors and Keyword research links, only where this website's KI is visible to this person (a verified
  // website, not a client portal role; any read error = hidden)
  // FX-A (review UX M1): a paused (kill switch) On website keeps its two links; the pages say "paused", never "rolling out"
  const kiQ = useKi(org.id, site?.verifiedAt ? site.id : null, !isClientRole(role)).data;
  const kiVisible = !!kiQ?.visible || !!kiQ?.killed;
  // UX-5: the simple sidebar (flag on and this person's "Show advanced pages" off) folds the expert pages into an Advanced group
  const adv = useAdvancedNav();
  const companyPage = useLocation().pathname.slice(`/o/${org.id}/`.length).split('/')[0] ?? '';

  useEffect(() => {
    if (site) rememberSite(org.id, site.id);
  }, [org.id, site]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-5 short:h-12">
        <Brand to={paths.org(org.id)} />
        <button
          type="button"
          data-drawer-close
          onClick={onClose}
          className="inline-flex size-9 items-center justify-center rounded-lg text-ink-3 transition-colors duration-150 ease-brand hover:bg-surface-2 hover:text-ink lg:hidden"
          aria-label="Close navigation"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* where you are: company, then website */}
      <div className="px-3 pb-3 short:pb-2">
        <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface shadow-card">
          <OrgSwitcher />
          <Menu
            align="start"
            className="w-[248px]"
            trigger={
              <button type="button" className={switcherRow} aria-label={`Website: ${site?.domain ?? 'none yet'}. Switch website`}>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-ink-3">
                  <Globe className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-medium leading-4 text-ink-3">Website</span>
                  <span className={cn('block truncate text-sm font-medium leading-5', site ? 'text-ink' : 'text-ink-3')}>{site?.domain ?? 'No website yet'}</span>
                </span>
                <ChevronsUpDown className="size-4 shrink-0 text-ink-3 transition-colors group-hover:text-ink-2" />
              </button>
            }
          >
            <MenuLabel>Websites</MenuLabel>
            {sites.map((s) => (
              <MenuItem key={s.id} icon={<Globe className="size-4" />} onSelect={() => navigate(paths.site(org.id, s.id))}>
                <span className="truncate">{s.domain}</span>
                {!s.verifiedAt ? (
                  <span className="ml-auto text-[11px] text-warning-text">unverified</span>
                ) : (
                  s.id === site?.id && <Check className="ml-auto size-4 text-accent-text" aria-label="Current" />
                )}
              </MenuItem>
            ))}
            {!sites.length && <p className="px-2.5 pb-2 text-xs text-ink-3">No websites in this company yet.</p>}
            {can('admin') && (
              <>
                <MenuSeparator />
                <MenuItem icon={<Plus className="size-4" />} onSelect={() => navigate(paths.newSite(org.id))}>
                  Add a website
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
        {/* the company's credit balance, toned by its status */}
        <CreditPill className="mt-2" />
      </div>

      <nav
        ref={nav}
        className={cn(
          'flex-1 overflow-y-auto px-3 pb-4 [scrollbar-width:thin] short:pb-3',
          // more links below the fold: the last line fades out (a mask, not a colour) as the cue to scroll
          moreBelow && '[mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)]',
        )}
        aria-label="Main"
      >
        {site && (
          <NavGroup title="Website">
            <SiteNavList orgId={org.id} site={site} items={siteNavFor(kiVisible)} simple={adv.simple} />
          </NavGroup>
        )}
        <NavGroup title="Company">
          <NavItem to={paths.tools(org.id)} icon={Wrench}>
            Run an analysis
          </NavItem>
          {!adv.simple && (
            <>
              <NavItem to={paths.runs(org.id)} icon={ListChecks}>
                Runs
              </NavItem>
              <NavItem to={paths.reports(org.id)} icon={FileText}>
                Reports
              </NavItem>
            </>
          )}
          {/* G5: an agency's clients; a client workspace's approvals */}
          {org.kind === 'agency' && (
            <NavItem to={paths.clients(org.id)} icon={Briefcase}>
              Clients
            </NavItem>
          )}
          {org.kind === 'client' && (
            <NavItem to={paths.approvals(org.id)} icon={Stamp}>
              Approvals
            </NavItem>
          )}
          <NavItem to={paths.settings(org.id)} icon={Building2} match={`/o/${org.id}/settings`}>
            Company settings
          </NavItem>
          {me.platformAdmin && (
            <NavItem to={paths.admin} icon={Shield}>
              Platform admin
            </NavItem>
          )}
          {adv.simple && (
            <AdvancedNavGroup id="advanced-company" pages={['Runs', 'Reports']} active={ADVANCED_COMPANY_PAGES.includes(companyPage)}>
              <NavItem to={paths.runs(org.id)} icon={ListChecks}>
                Runs
              </NavItem>
              <NavItem to={paths.reports(org.id)} icon={FileText}>
                Reports
              </NavItem>
            </AdvancedNavGroup>
          )}
        </NavGroup>
        {can('member') && (
          <div className="mt-4 short:mt-3">
            <Link
              to={paths.tool(org.id, 'keyword', { siteId: site?.id })}
              className="group flex items-center gap-3 rounded-lg border border-dashed border-line-strong px-3 py-2.5 short:py-2 text-sm font-medium text-ink-2 transition-colors duration-150 ease-brand hover:border-accent hover:bg-accent-soft hover:text-accent-text"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text transition-colors duration-150 ease-brand group-hover:bg-accent group-hover:text-accent-ink">
                <Sparkles className="size-3.5" />
              </span>
              Write a page for a keyword
            </Link>
          </div>
        )}
      </nav>

      <div className="flex shrink-0 items-center gap-1 border-t border-line px-3 py-3 short:py-2">
        <Menu
          align="start"
          className="w-[248px]"
          trigger={
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left short:py-1 transition-colors duration-150 ease-brand hover:bg-surface-2 data-[state=open]:bg-surface-2"
              aria-label={`Account menu for ${me.user.name}`}
            >
              <Avatar name={me.user.name} src={me.user.avatarUrl} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium leading-5 text-ink">{me.user.name}</span>
                <span className="block truncate text-xs leading-4 text-ink-3">{ROLE_LABELS[role]}</span>
              </span>
              <ChevronsUpDown className="size-4 shrink-0 text-ink-3" />
            </button>
          }
        >
          <MenuLabel>{me.user.email}</MenuLabel>
          <MenuItem icon={<User className="size-4" />} onSelect={() => navigate(paths.account)}>
            Your account
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            icon={<LogOut className="size-4" />}
            onSelect={() => logout.mutate(undefined, { onSuccess: () => navigate('/login') })}
          >
            Sign out
          </MenuItem>
        </Menu>
        <GuideIndexButton />
        <ThemeMenu />
      </div>
    </div>
  );
}

/**
 * G5: the sidebar of an agency's client portal (client viewers and approvers): the agency's mark, the client's websites, the portal's
 * pages, reports and approvals, no tools, runs, costs or settings, and nothing that names us unless the agency chose "Powered by".
 */
function PortalSidebar({ onClose }: { onClose: () => void }) {
  const { me, org, sites, role } = useOrgCtx();
  const site = useCurrentSite(sites, org.id);
  const navigate = useNavigate();
  const logout = useLogout();
  const brand = usePortalBrand();
  useEffect(() => {
    if (site) rememberSite(org.id, site.id);
  }, [org.id, site]);
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-5 short:h-12">
        <Brand to={paths.org(org.id)} />
        <button
          type="button"
          data-drawer-close
          onClick={onClose}
          className="inline-flex size-9 items-center justify-center rounded-lg text-ink-3 transition-colors duration-150 ease-brand hover:bg-surface-2 hover:text-ink lg:hidden"
          aria-label="Close navigation"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="px-3 pb-3 short:pb-2">
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
          <Menu
            align="start"
            className="w-[248px]"
            trigger={
              <button type="button" className={switcherRow} aria-label={`Website: ${site?.domain ?? 'none yet'}. Switch website`}>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-ink-3">
                  <Globe className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-medium leading-4 text-ink-3">{org.name}</span>
                  <span className={cn('block truncate text-sm font-medium leading-5', site ? 'text-ink' : 'text-ink-3')}>{site?.domain ?? 'No website yet'}</span>
                </span>
                <ChevronsUpDown className="size-4 shrink-0 text-ink-3" />
              </button>
            }
          >
            <MenuLabel>Your websites</MenuLabel>
            {sites.map((s) => (
              <MenuItem key={s.id} icon={<Globe className="size-4" />} onSelect={() => navigate(paths.site(org.id, s.id))}>
                <span className="truncate">{s.domain}</span>
                {s.id === site?.id && <Check className="ml-auto size-4 text-accent-text" aria-label="Current" />}
              </MenuItem>
            ))}
            {!sites.length && <p className="px-2.5 pb-2 text-xs text-ink-3">Your agency has not added a website yet.</p>}
            {me.orgs.length > 1 && (
              <>
                <MenuSeparator />
                <MenuLabel>Portals</MenuLabel>
                {me.orgs.map((o) => (
                  <MenuItem key={o.id} icon={<Building2 className="size-4" />} onSelect={() => navigate(paths.org(o.id))}>
                    <span className="truncate">{o.name}</span>
                    {o.id === org.id && <Check className="ml-auto size-4 text-accent-text" aria-label="Current" />}
                  </MenuItem>
                ))}
              </>
            )}
          </Menu>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4 [scrollbar-width:thin] short:pb-3" aria-label="Main">
        {site && (
          <NavGroup title="Website">
            {PORTAL_SITE_NAV.map((n) => (
              <NavItem key={n.to} to={paths.site(org.id, site.id, n.to)} icon={n.icon}>
                {n.label}
              </NavItem>
            ))}
          </NavGroup>
        )}
        <NavGroup title="Your portal">
          <NavItem to={paths.reports(org.id)} icon={FileText}>
            Reports
          </NavItem>
          <NavItem to={paths.approvals(org.id)} icon={Stamp}>
            Approvals
          </NavItem>
        </NavGroup>
      </nav>
      {(brand?.footerText || brand?.supportEmail || brand?.poweredBy) && (
        <div className="shrink-0 px-5 pb-2 text-[11px] leading-snug text-ink-3">
          {brand.footerText && <p>{brand.footerText}</p>}
          {brand.supportEmail && (
            <p>
              <a href={`mailto:${brand.supportEmail}`} className="hover:text-accent-text hover:underline">
                {brand.supportEmail}
              </a>
            </p>
          )}
          {brand.poweredBy && <p>Powered by Alaventra</p>}
        </div>
      )}
      <div className="flex shrink-0 items-center gap-1 border-t border-line px-3 py-3 short:py-2">
        <Menu
          align="start"
          className="w-[248px]"
          trigger={
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left short:py-1 transition-colors duration-150 ease-brand hover:bg-surface-2 data-[state=open]:bg-surface-2"
              aria-label={`Account menu for ${me.user.name}`}
            >
              <Avatar name={me.user.name} src={me.user.avatarUrl} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium leading-5 text-ink">{me.user.name}</span>
                <span className="block truncate text-xs leading-4 text-ink-3">{ROLE_LABELS[role]}</span>
              </span>
              <ChevronsUpDown className="size-4 shrink-0 text-ink-3" />
            </button>
          }
        >
          <MenuLabel>{me.user.email}</MenuLabel>
          <MenuItem icon={<User className="size-4" />} onSelect={() => navigate(paths.account)}>
            Your account
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={<LogOut className="size-4" />} onSelect={() => logout.mutate(undefined, { onSuccess: () => navigate('/login') })}>
            Sign out
          </MenuItem>
        </Menu>
        <ThemeMenu />
      </div>
    </div>
  );
}

/** True while a scroll container has content below its visible part (updates on scroll and on size changes). */
function useMoreBelow(ref: RefObject<HTMLElement | null>, contentKey: unknown): boolean {
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
    check();
    el.addEventListener('scroll', check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => {
      el.removeEventListener('scroll', check);
      ro.disconnect();
    };
  }, [ref, contentKey]);
  return more;
}

function OrgSwitcher() {
  const { me, org } = useOrgCtx();
  const navigate = useNavigate();
  return (
    <Menu
      align="start"
      className="w-[248px]"
      trigger={
        <button type="button" className={switcherRow} aria-label={`Company: ${org.name}. Switch company`}>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-ink-surface text-[11px] font-semibold text-on-ink dark:bg-surface-3 dark:text-ink" aria-hidden>
            {initials(org.name)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11px] font-medium leading-4 text-ink-3">{org.kind === 'client' && org.agency ? `Client of ${org.agency.name}` : org.kind === 'agency' ? 'Agency' : 'Company'}</span>
            <span className="block truncate text-sm font-semibold leading-5 text-ink">{org.name}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-ink-3 transition-colors group-hover:text-ink-2" />
        </button>
      }
    >
      {/* G5: a client workspace opened from its agency: the way back */}
      {org.agency?.id && (
        <>
          <MenuLabel>Agency</MenuLabel>
          <MenuItem icon={<Briefcase className="size-4" />} onSelect={() => navigate(paths.clients(org.agency!.id!))}>
            <span className="truncate">{org.agency.name}: all clients</span>
          </MenuItem>
          <MenuSeparator />
        </>
      )}
      <MenuLabel>Companies</MenuLabel>
      {me.orgs.map((o) => (
        <MenuItem key={o.id} icon={o.kind === 'agency' ? <Briefcase className="size-4" /> : <Building2 className="size-4" />} onSelect={() => navigate(paths.org(o.id))}>
          <span className="truncate">{o.name}</span>
          {o.id === org.id && <Check className="ml-auto size-4 text-accent-text" aria-label="Current" />}
        </MenuItem>
      ))}
      <MenuSeparator />
      <MenuItem icon={<Plus className="size-4" />} onSelect={() => navigate(paths.onboarding())}>
        New company
      </MenuItem>
    </Menu>
  );
}

function NavGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="mt-4 first:mt-1 short:mt-3 short:first:mt-0.5">
      {title && <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3 short:pb-1">{title}</div>}
      <ul className="space-y-px">{children}</ul>
    </div>
  );
}

/** CR26-W: whether a nav group was left open (`alv.nav.<group>`); null when never set or storage is not available. */
function readNavOpen(group: string): boolean | null {
  try {
    const v = window.localStorage.getItem(`alv.nav.${group}`);
    return v == null ? null : v === '1';
  } catch {
    return null;
  }
}
function writeNavOpen(group: string, open: boolean) {
  try {
    window.localStorage.setItem(`alv.nav.${group}`, open ? '1' : '0');
  } catch {
    // private window or blocked storage: the group still opens and closes, it is just not remembered
  }
}

/**
 * CR26-W (client report 2026-11-26, I3): the website's pages as the main path, three groups that fold and the settings. The group of the
 * current page opens; the others keep the state the person left them in (remembered per browser). A page whose work is off for this
 * website stays listed, muted, with "Off" (read from the website's settings; a read error or no read mutes nothing).
 */
function SiteNavList({ orgId, site, items: all, simple }: { orgId: string; site: Site; items: SiteNavEntry[]; simple?: boolean }) {
  const loc = useLocation();
  const current = sitePageOf(loc.pathname);
  // UX-5: in the simple sidebar the expert pages leave their groups for the Advanced group at the bottom
  const items = simple ? all.filter((n) => !ADVANCED_SITE_PAGES.includes(n.to)) : all;
  const advanced = simple ? all.filter((n) => ADVANCED_SITE_PAGES.includes(n.to)) : [];
  const nav = siteNavSections(items, current);
  // CR26 fix round (review M6): one small cached read of the four switches (not the whole settings), per website
  const switches = useNavSwitches(orgId, site.id, !!site.verifiedAt);
  const monitors = switches.data?.monitors ?? null;
  const activeGroup = nav.groups.find((g) => g.active)?.id ?? '';
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(SITE_NAV_GROUPS.map((g) => [g.id, g.id === activeGroup || readNavOpen(g.id) === true])));
  // moving to a page inside a closed group opens it
  useEffect(() => {
    if (activeGroup) setOpen((o) => (o[activeGroup] ? o : { ...o, [activeGroup]: true }));
  }, [activeGroup]);
  const item = (n: SiteNavEntry) => (
    <NavItem key={n.to} to={paths.site(orgId, site.id, n.to)} icon={n.icon} off={navItemOff(n, monitors)}>
      {n.label}
    </NavItem>
  );
  return (
    <>
      {nav.core.map(item)}
      {nav.groups.map((g) => (
        <NavSection
          key={g.id}
          id={g.id}
          label={g.label}
          pages={g.items.map((n) => n.label)}
          open={!!open[g.id]}
          onToggle={() => {
            const next = !open[g.id];
            setOpen((o) => ({ ...o, [g.id]: next }));
            writeNavOpen(g.id, next);
          }}
        >
          {g.items.map(item)}
        </NavSection>
      ))}
      {nav.settings.map(item)}
      {advanced.length > 0 && (
        <AdvancedNavGroup id="advanced" pages={advanced.map((n) => n.label)} active={advanced.some((n) => n.to === current)}>
          {advanced.map(item)}
        </AdvancedNavGroup>
      )}
    </>
  );
}

/** CR26-W: a group of the sidebar: a header row that opens and closes it, and its pages. CR26 fix round (review L1): no number beside a
 *  closed group (a client read "Site health 4" as four problems); hovering it names its pages. */
function NavSection({ id, label, pages, open, onToggle, children }: { id: string; label: string; pages: string[]; open: boolean; onToggle: () => void; children: ReactNode }) {
  const panel = `nav-group-${id}`;
  return (
    <li className="pt-1" data-nav-group={id} data-open={open ? 'true' : 'false'}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={onToggle}
        title={open ? undefined : pages.join(', ')}
        className="group flex w-full items-center gap-3 rounded-md px-3 py-1.5 text-left text-sm text-ink-2 transition-colors duration-150 ease-brand hover:bg-surface-2 hover:text-ink short:py-[3px]"
      >
        <ChevronRight className={cn('size-4 shrink-0 text-ink-3 transition-transform duration-200 ease-brand group-hover:text-ink-2', open && 'rotate-90')} aria-hidden />
        <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
      </button>
      <CollapsePanel open={open} id={panel}>
        <ul className="space-y-px pt-px">{children}</ul>
      </CollapsePanel>
    </li>
  );
}

function NavItem({ to, icon: Icon, children, match, off }: { to: string; icon: IconType; children: ReactNode; match?: string; off?: boolean }) {
  const loc = useLocation();
  return (
    <li>
      <NavLink
        to={to}
        className={({ isActive }) => {
          const active = isActive || (match ? loc.pathname.startsWith(match) : false) || (to.endsWith('/settings') && loc.pathname.startsWith(to));
          return cn(
            // the 3px bar on the sidebar's edge marks the current page (with the tint and the colour, never colour alone)
            'group relative flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors duration-150 ease-brand short:py-[3px]',
            'before:absolute before:-left-3 before:inset-y-1.5 before:w-[3px] before:rounded-r-full before:bg-accent before:opacity-0 before:transition-opacity before:duration-150',
            active ? 'bg-accent-soft font-medium text-accent-text before:opacity-100' : off ? 'text-ink-3 hover:bg-surface-2 hover:text-ink-2' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
          );
        }}
        title={off ? 'Off for this website. Switch it on in Website settings.' : undefined}
      >
        {({ isActive }) => {
          const active = isActive || (match ? loc.pathname.startsWith(match) : false) || (to.endsWith('/settings') && loc.pathname.startsWith(to));
          return (
            <>
              <Icon className={cn('size-4 shrink-0 transition-colors duration-150', active ? 'text-accent-text' : 'text-ink-3 group-hover:text-ink-2')} />
              <span className="min-w-0 flex-1 truncate">{children}</span>
              {off && <span className="shrink-0 rounded px-1.5 py-px text-[11px] leading-4 font-medium text-ink-3 ring-1 ring-line ring-inset">Off</span>}
            </>
          );
        }}
      </NavLink>
    </li>
  );
}
