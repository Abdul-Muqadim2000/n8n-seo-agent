import { renderToString } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, Outlet, StaticRouterProvider, type RouteObject } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PageError } from '@/components/layout/RouteError';
import { routes } from '@/routes';

// AUDIT E-6 (2026-12-12): a page that failed inside a company replaced the whole app (sidebar and header gone) and showed the raw
// developer message. The company's pages and a website's pages now each sit under a boundary inside the shell, with a plain sentence.

const find = (rs: RouteObject[], path: string): RouteObject | undefined => {
  for (const r of rs) {
    if (r.path === path) return r;
    const hit = r.children && find(r.children, path);
    if (hit) return hit;
  }
  return undefined;
};

describe('page errors stay inside the shell (E-6)', () => {
  it('the company routes and a website\'s routes each have their own boundary under their layout', () => {
    const org = find(routes, '/o/:orgId')!;
    expect(org.element).toBeTruthy();
    expect(org.children).toHaveLength(1);
    expect(org.children![0].errorElement).toBeTruthy();
    expect(org.children![0].path).toBeUndefined();
    const site = find(org.children!, 'sites/:siteId')!;
    expect(site.children).toHaveLength(1);
    expect(site.children![0].errorElement).toBeTruthy();
  });

  it('a failing page renders PageError inside the layout, with a plain sentence and not the error text', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const tree: RouteObject[] = [
      {
        path: '/',
        element: (
          <div>
            <nav>THE SHELL</nav>
            <Outlet />
          </div>
        ),
        children: [{ errorElement: <PageError />, children: [{ path: 'x', loader: () => { throw new Error("Cannot read properties of undefined (reading 'map')"); }, element: <p>page</p> }] }],
      },
    ];
    const handler = createStaticHandler(tree);
    const ctx = await handler.query(new Request('http://localhost/x'));
    if (ctx instanceof Response) throw new Error('unexpected response');
    const html = renderToString(<StaticRouterProvider router={createStaticRouter(handler.dataRoutes, ctx)} context={ctx} hydrate={false} />);
    expect(html).toContain('THE SHELL');
    expect(html).toContain('This page could not be shown');
    expect(html).not.toContain('reading');
  });
});
