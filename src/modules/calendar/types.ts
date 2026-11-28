/**
 * What the Calendar draws. Every module that has dated things (planner now,
 * schedule decks later) turns its own data into these, so the calendar never
 * imports another module's types.
 */
export type CalendarItem = {
  id: string;
  /** 'span' = a whole goal (start → deadline), drawn as a green→orange bar above its tasks. */
  kind: 'span' | 'task';
  title: string;
  groupId: string;
  groupName: string;
  /** CSS colour, e.g. 'var(--g2)'. */
  color: string;
  start: string;
  end: string;
  done: boolean;
  warn: 'none' | 'soon' | 'late' | 'over';
  href: string;
};

export type CalendarMarker = { date: string; title: string; groupId: string; color: string };

export type CalendarData = { items: CalendarItem[]; markers: CalendarMarker[] };
