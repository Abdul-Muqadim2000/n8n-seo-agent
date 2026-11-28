import { useNavigate } from 'react-router';
import { ArrowLeft, Building2, RefreshCw } from 'lucide-react';
import { errorMessage } from '@/lib/api';
import { Button, ButtonLink } from '../ui/button';
import { StatusScreen } from './StatusScreen';

/**
 * TR28-H (tester report 2026-11-28, L26): a company the person cannot open (removed from it, a wrong link, the server could not answer).
 * It used to be a bare error card with no navigation at all: the full-page status screen with the header lockup and three ways out:
 * back to their own companies, back to where they came from, and try again.
 */
export function CompanyUnavailable({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const navigate = useNavigate();
  return (
    <StatusScreen
      icon={<Building2 className="size-5" />}
      title="Company not available"
      actions={
        <>
          <ButtonLink to="/" size="lg">
            Go to your companies
          </ButtonLink>
          <Button variant="secondary" size="lg" icon={<ArrowLeft className="size-4" />} onClick={() => navigate(-1)}>
            Go back
          </Button>
          {onRetry && (
            <Button variant="ghost" size="lg" icon={<RefreshCw className="size-4" />} onClick={onRetry}>
              Try again
            </Button>
          )}
        </>
      }
    >
      <p>{errorMessage(error)}</p>
    </StatusScreen>
  );
}
