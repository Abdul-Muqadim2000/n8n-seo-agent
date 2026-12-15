import { useEffect } from 'react';
import { isRouteErrorResponse, useLocation, useRouteError } from 'react-router';
import { paths } from '@/lib/paths';
import { AlertTriangle, Compass, RefreshCw } from 'lucide-react';
import { Button, ButtonLink } from '../ui/button';
import { EmptyState } from '../ui/feedback';
import { StatusScreen } from './StatusScreen';

// AUDIT E-6 (2026-12-12): the developer's message ("Cannot read properties of undefined (reading 'map')") went to every person on the
// screen. People read one plain sentence; the error itself goes to the browser console for whoever is debugging.
const PLAIN = 'Something on this page did not work. Reloading the page usually helps.';
const useLogged = (err: unknown) => useEffect(() => console.error(err), [err]);
const isStaleChunk = (err: unknown) => err instanceof Error && /dynamically imported module|Importing a module script failed/i.test(err.message);

/**
 * AUDIT E-6: a page that fails to render inside a company (or one of its websites) shows this in place of the page only: the sidebar and
 * header stay, so the person can open another page. The root RouteError is for errors outside the shell.
 */
export function PageError() {
  const err = useRouteError();
  useLogged(err);
  const notFound = isRouteErrorResponse(err) && err.status === 404;
  const stale = isStaleChunk(err);
  return (
    <EmptyState
      titleAs="h1"
      icon={notFound ? <Compass className="size-5" /> : stale ? <RefreshCw className="size-5" /> : <AlertTriangle className="size-5" />}
      title={notFound ? 'Page not found' : stale ? 'A new version is available' : 'This page could not be shown'}
      description={notFound ? 'The page you opened does not exist.' : stale ? 'Reload the page to continue.' : `${PLAIN} The rest of the app still works: you can open another page from the menu.`}
      action={
        notFound ? undefined : (
          <Button icon={<RefreshCw className="size-4" />} onClick={() => window.location.reload()}>
            Reload
          </Button>
        )
      }
    />
  );
}

export function RouteError() {
  const err = useRouteError();
  useLogged(err);
  const notFound = isRouteErrorResponse(err) && err.status === 404;
  // a new deploy replaced the chunk this tab tried to load: a reload fetches the current one
  const staleChunk = isStaleChunk(err);
  // D-1: "/" sends a company that has not finished its setup straight back into onboarding, so a failing step looped for ever.
  // Inside onboarding the way out is the company's dashboard (the setup can be resumed from there later).
  const onboardingOrg = useLocation().pathname.match(/^\/onboarding\/([^/]+)/)?.[1];
  return (
    <StatusScreen
      code={notFound ? '404' : undefined}
      icon={notFound ? <Compass className="size-5" /> : staleChunk ? <RefreshCw className="size-5" /> : <AlertTriangle className="size-5" />}
      title={notFound ? 'Page not found' : staleChunk ? 'A new version is available' : 'Something went wrong'}
      actions={
        staleChunk ? (
          <Button size="lg" icon={<RefreshCw className="size-4" />} onClick={() => window.location.reload()}>
            Reload
          </Button>
        ) : onboardingOrg ? (
          <>
            <ButtonLink to={paths.org(onboardingOrg)} size="lg">
              Open the dashboard
            </ButtonLink>
            <Button size="lg" variant="secondary" icon={<RefreshCw className="size-4" />} onClick={() => window.location.reload()}>
              Try again
            </Button>
          </>
        ) : (
          <ButtonLink to="/" size="lg">
            Back to home
          </ButtonLink>
        )
      }
    >
      <p className="break-words">{notFound ? 'The page you opened does not exist.' : staleChunk ? 'Reload the page to continue.' : PLAIN}</p>
    </StatusScreen>
  );
}
