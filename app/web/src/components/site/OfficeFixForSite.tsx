// Launch gaps 2026-12-16 (A1, item 1): the profile's "Fix it" where a pitch waits for the business profile (Link building).
import { useState } from 'react';
import { toast } from 'sonner';
import { profileOfficeFix } from '@seo/shared';
import { toastError } from '@/lib/api';
import { useSiteData } from '@/lib/queries';
import { OfficeFixBox, withOfficeFix } from './OfficeFix';
import { completeProfile, profileSavedToast, useSaveProfile } from './ProfileForm';

/**
 * Where a pitch waits for the profile: the same proposal, saved from here in one click (admins). When a step is left for a person (a phone of
 * another country), the profile page is the place to finish it, so nothing is saved here.
 */
export function OfficeFixForSite({ orgId, siteId, onOpenProfile }: { orgId: string; siteId: string; onOpenProfile?: () => void }) {
  const settings = useSiteData(orgId, siteId, 'settings');
  const { save, isPending } = useSaveProfile(orgId, siteId);
  const [done, setDone] = useState(false);
  const profile = settings.data?.profile ?? null;
  const fix = profile ? profileOfficeFix(profile) : null;
  if (!profile || !fix || done) return null;
  const saves = fix.remaining.length === 0;
  const go = () => {
    if (!saves) return onOpenProfile?.();
    save(withOfficeFix(completeProfile(profile), fix))
      .then(() => {
        setDone(true);
        profileSavedToast();
        toast.message('Pitches that show your address go on once the profile is stored (about a minute).');
      })
      .catch(toastError);
  };
  return <OfficeFixBox className="mt-3" fix={fix} onFix={go} busy={isPending} saves={saves} />;
}
