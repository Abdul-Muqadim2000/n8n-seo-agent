// Launch gaps 2026-12-16 (A1, item 1): "Fix it" for a business profile whose city, country and phone point to different places
// (profileOfficeFix in @seo/shared). It shows exactly what changes before anything is saved; a phone of another country is never rewritten
// (it stays a step for the person). Used on the profile form and wherever a pitch waits for the profile (Link building).
import { Wand2 } from 'lucide-react';
import { officeChangeText, type ProfileFields, type ProfileOfficeFix } from '@seo/shared';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/feedback';

const basisText = (f: ProfileOfficeFix) => (f.basis === 'city' ? 'your city' : 'your phone number');

/** The proposal itself: what decides the office, each change, what is left for you, and the button. */
export function OfficeFixBox({ fix, onFix, busy, saves, className }: { fix: ProfileOfficeFix; onFix: () => void; busy?: boolean; saves: boolean; className?: string }) {
  return (
    <Callout
      tone="warning"
      className={className}
      title={`Make it one office in ${fix.country}`}
      action={
        <Button size="sm" icon={<Wand2 className="size-3.5" />} loading={busy} onClick={onFix}>
          {saves ? 'Fix it and save' : 'Fix it'}
        </Button>
      }
    >
      <span className="block">The address and phone point to different countries. From {basisText(fix)}, the office is in {fix.country}. This changes:</span>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {fix.changes.map((c) => (
          <li key={c.field}>{officeChangeText(c)}</li>
        ))}
      </ul>
      {fix.remaining.length > 0 ? (
        <span className="mt-1 block">We do not change phone numbers: {fix.remaining[0]}</span>
      ) : (
        <span className="mt-1 block">Nothing else changes. A second office belongs in the areas you serve.</span>
      )}
    </Callout>
  );
}

/** The profile with the fix applied (the same values the form would save). */
export function withOfficeFix(p: ProfileFields, fix: ProfileOfficeFix): ProfileFields {
  const region = fix.changes.find((c) => c.field === 'address.region');
  return { ...p, address: { ...p.address, country: fix.country as ProfileFields['address']['country'], ...(region ? { region: region.to } : {}) } };
}
