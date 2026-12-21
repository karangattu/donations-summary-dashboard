import { useEffect, useRef, useSyncExternalStore } from 'react';
import { CalendarDays, Gauge, Gift, History, Users } from 'lucide-react';

export type View = 'overview' | 'months' | 'donors' | 'gifts' | 'past';

export const views: Array<{ id: View; label: string; icon: typeof Gauge }> = [
  { id: 'overview', label: 'Overview', icon: Gauge },
  { id: 'months', label: 'By month', icon: CalendarDays },
  { id: 'donors', label: 'Donors', icon: Users },
  { id: 'gifts', label: 'Gifts', icon: Gift },
  { id: 'past', label: 'Past donors', icon: History },
];

export const viewLabel = (view: View) => views.find(item => item.id === view)!.label;

const subscribeToHash = (notify: () => void) => {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
};

/** The current page lives in the URL, so Back, refresh and bookmarks work. */
export const useView = (): View => {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash.slice(1));
  const view = views.find(item => item.id === hash)?.id ?? 'overview';
  const previous = useRef(view);
  useEffect(() => {
    if (previous.current !== view) window.scrollTo(0, 0);
    previous.current = view;
  }, [view]);
  return view;
};
