// Launch gaps 2026-12-16 (A1, item 2): Microsoft 365 refused password sign-in (535 5.7.139 and its kin). The error says so in plain words and
// offers the one way that works, Sign in with Microsoft, only when this platform has it switched on; otherwise the text says we switch it on.
import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { ms365BlockedText } from '@seo/shared';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/feedback';
import { toastError } from '@/lib/api';
import { useMailProviders, useStartMailboxOauth } from '@/lib/queries';

/** Sign in with Microsoft, or nothing when it is not switched on (never a dead button). */
export function MicrosoftSignInButton({ orgId }: { orgId: string }) {
  const q = useMailProviders(orgId);
  const start = useStartMailboxOauth(orgId);
  const [going, setGoing] = useState(false);
  const ms = q.data?.find((p) => p.id === 'ms_graph');
  if (!ms?.enabled) return null;
  return (
    <Button
      size="sm"
      icon={<KeyRound className="size-3.5" />}
      loading={going}
      onClick={() => {
        setGoing(true);
        start.mutate(
          { provider: 'ms_graph' },
          {
            onSuccess: (r) => {
              window.location.href = r.url;
            },
            onError: (e) => {
              setGoing(false);
              toastError(e);
            },
          },
        );
      }}
    >
      Sign in with Microsoft
    </Button>
  );
}

/** The blocked state: the plain message (as the server said it, or from the switch) and the button when there is one. */
export function MicrosoftBlocked({ orgId, text, microsoftSignIn, className }: { orgId: string; text?: string; microsoftSignIn?: boolean; className?: string }) {
  const q = useMailProviders(orgId);
  const on = microsoftSignIn ?? !!q.data?.find((p) => p.id === 'ms_graph')?.enabled;
  return (
    <Callout tone="critical" className={className} title="Microsoft 365 refused the password sign-in" action={<MicrosoftSignInButton orgId={orgId} />}>
      {text || ms365BlockedText(on)}
    </Callout>
  );
}
