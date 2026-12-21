import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, Download, FolderOpen, X } from 'lucide-react';
import { views, type View } from './navigation';
import { quietButtonClass } from './theme';

export const Sidebar = ({ view, files }: { view: View; files: ReactNode }) => {
  const [filesOpen, setFilesOpen] = useState(false);
  return (
    <aside className="on-deep bg-deep text-white md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:overflow-y-auto print:hidden">
      <div className="flex items-center justify-between px-5 py-4 md:py-6">
        <span className="text-lg font-bold">Donor dashboard</span>
        <button
          type="button"
          onClick={() => setFilesOpen(!filesOpen)}
          aria-expanded={filesOpen}
          aria-controls="files"
          className="inline-flex h-10 items-center gap-2 rounded-md border border-deep-line px-3 text-sm font-semibold md:hidden"
        >
          <FolderOpen className="size-4" aria-hidden="true" /> Files
        </button>
      </div>

      <nav
        aria-label="Pages"
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-deep-line bg-deep pb-[env(safe-area-inset-bottom)] md:static md:flex-col md:gap-1 md:border-0 md:px-3 md:pb-0"
      >
        {views.map(({ id, label, icon: Icon }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={view === id ? 'page' : undefined}
            className={`flex min-w-0 flex-1 flex-col items-center gap-1 px-1 py-2 text-xs font-semibold -outline-offset-2 md:flex-none md:flex-row md:gap-3 md:rounded-md md:px-3 md:py-2.5 md:text-[0.9375rem] ${
              view === id ? 'bg-white text-ink' : 'text-deep-muted hover:text-white md:hover:bg-deep-line'
            }`}
          >
            <Icon className="size-5" aria-hidden="true" />
            {label}
          </a>
        ))}
      </nav>

      <div id="files" className={`px-5 pb-5 md:mt-auto md:block md:pt-8 ${filesOpen ? '' : 'hidden'}`}>
        <h2 className="text-sm font-bold">Your files</h2>
        <div className="mt-2 divide-y divide-deep-line border-y border-deep-line">{files}</div>
        <p className="mt-3 text-[0.8125rem] text-deep-muted">Files stay in this browser. Nothing is uploaded to a server.</p>
      </div>
    </aside>
  );
};

export const FileRow = ({ title, fileName, note, accept, multiple, busy, onFiles, onRemove }: {
  title: string;
  fileName: string | null;
  note?: string;
  accept: string;
  multiple?: boolean;
  busy?: boolean;
  onFiles: (files: File[]) => void;
  onRemove?: () => void;
}) => (
  <div className="py-3 text-sm">
    <div className="flex items-center justify-between gap-2">
      <span className="font-semibold">{title}</span>
      <span className="flex items-center gap-1">
        <FileButton
          label={busy ? 'Reading…' : fileName ? 'Change' : 'Upload'}
          context={title.toLowerCase()}
          className="rounded-md px-2 py-1.5 font-semibold underline underline-offset-4 hover:bg-deep-line"
          {...{ accept, multiple, busy, onFiles }}
        />
        {fileName && onRemove && (
          <button type="button" onClick={onRemove} aria-label={`Remove ${title.toLowerCase()} file`} className="grid size-8 place-items-center rounded-md hover:bg-deep-line">
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </span>
    </div>
    <div className="break-words text-deep-muted">{fileName ?? 'Not added'}</div>
    {note && <div className="text-deep-muted">{note}</div>}
  </div>
);

export const FileButton = ({ label, context, accept, multiple, busy, onFiles, className }: {
  label: string;
  /** Extra words for screen readers when the label alone is ambiguous. */
  context?: string;
  accept: string;
  multiple?: boolean;
  busy?: boolean;
  onFiles: (files: File[]) => void;
  className: string;
}) => (
  <label className={`relative cursor-pointer ${busy ? 'cursor-wait opacity-70' : ''} ${className}`}>
    {label}{context && <span className="sr-only"> {context}</span>}
    <input
      type="file"
      accept={accept}
      multiple={multiple}
      disabled={busy}
      onChange={event => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = ''; // lets the same file be picked again after an error
        if (files.length > 0) onFiles(files);
      }}
      className="sr-only"
    />
  </label>
);

export const ExportMenu = ({ items }: { items: Array<{ label: string; hint: string; onSelect: () => void }> }) => {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => menu.current?.removeAttribute('open');
  return (
    <details
      ref={menu}
      className="relative print:hidden"
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        close();
        menu.current?.querySelector('summary')?.focus();
      }}
    >
      <summary className={`${quietButtonClass} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <Download className="size-4" aria-hidden="true" /> Export
      </summary>
      <div className="absolute right-0 z-10 mt-1 w-72 rounded-md border border-line bg-white p-1 shadow-lg">
        {items.map(item => (
          <button
            key={item.label}
            type="button"
            onClick={() => { close(); item.onSelect(); }}
            className="block w-full rounded px-3 py-2 text-left -outline-offset-2 hover:bg-mist"
          >
            <span className="block text-sm font-semibold">{item.label}</span>
            <span className="block text-sm text-muted">{item.hint}</span>
          </button>
        ))}
      </div>
    </details>
  );
};

export interface Notice {
  text: string;
  isError: boolean;
}

/** Confirmations clear themselves; errors stay until dismissed. */
export const NoticeBar = ({ notice, onDismiss }: { notice: Notice | null; onDismiss: () => void }) => {
  useEffect(() => {
    if (!notice || notice.isError) return;
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);

  return (
    <div aria-live="polite" className="fixed inset-x-4 bottom-20 z-30 mx-auto w-fit max-w-lg md:bottom-6 print:hidden">
      {notice && (
        <div
          role={notice.isError ? 'alert' : undefined}
          className={`flex items-start gap-3 rounded-md border px-4 py-3 shadow-lg ${
            notice.isError ? 'border-bad bg-bad-wash text-bad' : 'border-good bg-good-wash text-good'
          }`}
        >
          {notice.isError ? <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> : <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />}
          <span className="text-sm font-semibold">{notice.text}</span>
          <button type="button" onClick={onDismiss} aria-label="Dismiss message" className="-my-1 -mr-2 grid size-8 shrink-0 place-items-center rounded-md hover:bg-white">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};
