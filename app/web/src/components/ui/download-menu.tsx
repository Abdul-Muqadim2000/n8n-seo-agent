// UX review 2026-11-28 (UX-2): one "Download" control per item instead of a row of PDF / Word / HTML / Markdown / Files buttons.
// Many files: one button opening a menu with a line per file. One file: a plain link button ("Download PDF"). Every line is the same link
// the old buttons were (same address, same "open in a new tab" or "download" rule), so nothing changes about how a file is fetched.
import type { ReactNode } from 'react';
import * as M from '@radix-ui/react-dropdown-menu';
import { ChevronDown, Download, ExternalLink as ExternalIcon, File, FileArchive, FileCode, FileImage, FileJson, FileSpreadsheet, FileText, FileType } from 'lucide-react';
import type { ReportFile } from '@seo/shared';
import { fileUrl } from '@/lib/api';
import { fmtBytes } from '@/lib/utils';
import { buttonClass, type ButtonSize } from './button';

export interface DownloadItem {
  key: string;
  /** the format, said first: "PDF", "Word", "HTML", "Markdown", "meta.json", "Fix pack (.zip)" */
  label: string;
  href: string;
  /** opens in a new tab (PDFs the browser shows) instead of downloading */
  newTab?: boolean;
  /** the `download` attribute (the file name); left out for links that open in a new tab */
  fileName?: string;
  /** a second, quieter line: the file name and size */
  detail?: string;
  /** a heading the item sits under ("Data files", "Fix pack"); items of one group follow each other */
  group?: string;
  icon?: ReactNode;
}

const KIND_ICON: Record<ReportFile['kind'], ReactNode> = {
  pdf: <FileText className="size-4" aria-hidden />,
  docx: <FileType className="size-4" aria-hidden />,
  doc: <FileType className="size-4" aria-hidden />,
  html: <FileCode className="size-4" aria-hidden />,
  md: <FileText className="size-4" aria-hidden />,
  json: <FileJson className="size-4" aria-hidden />,
  zip: <FileArchive className="size-4" aria-hidden />,
  csv: <FileSpreadsheet className="size-4" aria-hidden />,
  txt: <FileText className="size-4" aria-hidden />,
  image: <FileImage className="size-4" aria-hidden />,
  other: <File className="size-4" aria-hidden />,
};

/**
 * A report's files as menu lines, keeping each caller's own rules: which kinds open in a new tab (`inline`), the label, an optional group.
 * The address is exactly `fileUrl(orgId, id, !inline)`, as the buttons it replaces.
 */
export function fileDownloadItems(
  orgId: string,
  files: readonly ReportFile[],
  opts: { inline: (f: ReportFile) => boolean; label: (f: ReportFile) => string; group?: (f: ReportFile) => string | undefined },
): DownloadItem[] {
  return files.map((f) => {
    const inline = opts.inline(f);
    return {
      key: f.id,
      label: opts.label(f),
      href: fileUrl(orgId, f.id, !inline),
      newTab: inline,
      fileName: inline ? undefined : f.fileName,
      detail: `${f.fileName} · ${fmtBytes(f.size)}`,
      group: opts.group?.(f),
      icon: KIND_ICON[f.kind] ?? <File className="size-4" aria-hidden />,
    };
  });
}

const linkProps = (it: DownloadItem) => ({
  href: it.href,
  target: it.newTab ? '_blank' : undefined,
  rel: it.newTab ? 'noopener noreferrer' : undefined,
  download: it.newTab ? undefined : it.fileName,
});

/**
 * One "Download" control. `context` names what is downloaded for screen readers ("the page", "the report", the keyword): the button is
 * announced "Download the page". `label` replaces the visible word "Download" (e.g. "Downloads").
 */
export function DownloadMenu({ items, context, size = 'sm', label = 'Download', className, align = 'end' }: { items: readonly DownloadItem[]; context?: string; size?: ButtonSize; label?: string; className?: string; align?: 'start' | 'end' | 'center' }) {
  if (!items.length) return null;
  if (items.length === 1) {
    const it = items[0]!;
    return (
      <a {...linkProps(it)} title={it.detail} className={buttonClass('secondary', size, className)} aria-label={`${label} ${it.label}${context ? ` of ${context}` : ''}${it.newTab ? ' (opens in a new tab)' : ''}`}>
        {it.newTab ? <ExternalIcon className="size-3.5" aria-hidden /> : <Download className="size-3.5" aria-hidden />}
        {label} {it.label}
      </a>
    );
  }
  let lastGroup: string | undefined;
  return (
    <M.Root>
      <M.Trigger asChild>
        <button type="button" className={buttonClass('secondary', size, className)} aria-label={`${label}${context ? ` ${context}` : ''} (${items.length} files)`}>
          <Download className="size-3.5" aria-hidden />
          {label}
          <ChevronDown className="size-3.5 opacity-70" aria-hidden />
        </button>
      </M.Trigger>
      <M.Portal>
        <M.Content
          align={align}
          sideOffset={6}
          collisionPadding={16}
          className="z-50 max-h-[min(70vh,28rem)] w-[min(20rem,calc(100vw-32px))] origin-[var(--radix-dropdown-menu-content-transform-origin)] overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-overlay outline-none focus-visible:shadow-overlay! data-[state=open]:animate-scale-in dark:bg-surface-2"
        >
          {items.map((it) => {
            const heading = it.group && it.group !== lastGroup ? it.group : null;
            lastGroup = it.group;
            return (
              <div key={it.key}>
                {heading && <M.Label className="px-2.5 pb-1 pt-2 text-xs font-medium text-ink-3">{heading}</M.Label>}
                <M.Item asChild>
                  <a
                    {...linkProps(it)}
                    className="group flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-ink outline-none transition-colors duration-100 focus-visible:shadow-none! data-[highlighted]:bg-accent-soft"
                  >
                    <span className="shrink-0 text-ink-3 transition-colors duration-100 group-data-[highlighted]:text-accent-text">{it.icon ?? <File className="size-4" aria-hidden />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{it.label}</span>
                      {it.detail && <span className="block truncate text-xs text-ink-3">{it.detail}</span>}
                    </span>
                    {it.newTab ? (
                      <>
                        <ExternalIcon className="size-3.5 shrink-0 text-ink-3" aria-hidden />
                        <span className="sr-only">(opens in a new tab)</span>
                      </>
                    ) : (
                      <Download className="size-3.5 shrink-0 text-ink-3" aria-hidden />
                    )}
                  </a>
                </M.Item>
              </div>
            );
          })}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}

/** For tests and callers that list the menu's lines as text (the menu itself renders only when opened). */
export const downloadItemLabels = (items: readonly DownloadItem[]) => items.map((it) => it.label);
