// R3-P4 (backlinks round 3, contract 11, 2026-12-11): one label for what a link passes in search, on every link row of the app (referring
// sites, lost links, listings, the new links we follow, pitches where the rel is known). The engine stores the rel our own check read on the
// linking page (follow | nofollow | ugc | sponsored | '' = not read yet); some rows carry only a dofollow flag. P5 uses the same helper on
// brand profiles.

export type RelLabel = 'dofollow' | 'nofollow' | 'ugc' | 'sponsored' | 'not checked';

/** What a link's rel means in search, as the label the client reads. `true` / `false` are the index's dofollow flag. */
export function relLabel(rel: string | boolean | null | undefined): RelLabel {
  if (rel === true) return 'dofollow';
  if (rel === false) return 'nofollow';
  const r = String(rel ?? '').toLowerCase().trim();
  if (!r) return 'not checked';
  if (/\bsponsored\b/.test(r)) return 'sponsored';
  if (/\bugc\b/.test(r)) return 'ugc';
  if (/\bnofollow\b/.test(r)) return 'nofollow';
  if (/^(follow|followed|dofollow|do-follow)$/.test(r)) return 'dofollow';
  return 'not checked';
}

/** One plain sentence per label, for a tooltip. */
export const REL_LABEL_HELP: Record<RelLabel, string> = {
  dofollow: 'This link passes value in search.',
  nofollow: 'This link is marked nofollow: it passes little in search, but people can still click it.',
  ugc: 'This link is marked as user content: it passes little in search.',
  sponsored: 'This link is marked as paid: it passes little in search.',
  'not checked': 'We have not read this link on its page yet.',
};

/** True for the one label that passes value in search. */
export const relCounts = (rel: string | boolean | null | undefined): boolean => relLabel(rel) === 'dofollow';
