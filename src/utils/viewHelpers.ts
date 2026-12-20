import { CATEGORY_LABELS, ROLE_LABELS, STATUS_LABELS } from './constants';
import { idOf } from './validation';

const TIME_ZONE = 'Europe/Paris';
const LOCALE = 'fr-FR';

const longDate = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TIME_ZONE });
const time = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE });
const monthYear = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: TIME_ZONE });
const monthOnly = new Intl.DateTimeFormat(LOCALE, { month: 'long', timeZone: TIME_ZONE });
const dayOnly = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', timeZone: TIME_ZONE });
const weekdayShortFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', timeZone: TIME_ZONE });
const shortDate = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: TIME_ZONE });
const parts = new Intl.DateTimeFormat('en-GB', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: TIME_ZONE,
});

type DateLike = Date | string | number;
const toDate = (value: DateLike): Date => (value instanceof Date ? value : new Date(value));

export const fmtDateLong = (d: DateLike): string => longDate.format(toDate(d));
export const fmtDateShort = (d: DateLike): string => shortDate.format(toDate(d));
export const fmtTime = (d: DateLike): string => time.format(toDate(d)).replace(':', 'h');
export const fmtDateTime = (d: DateLike): string => `${fmtDateLong(d)} à ${fmtTime(d)}`;
export const dayNum = (d: DateLike): string => dayOnly.format(toDate(d));
export const monthLong = (d: DateLike): string => monthOnly.format(toDate(d));
export const monthKey = (d: DateLike): string => monthYear.format(toDate(d));
export const weekdayShort = (d: DateLike): string => weekdayShortFmt.format(toDate(d));

export function inputDateTime(value?: DateLike | null): string {
  if (!value) return '';
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : '';
  const map: Record<string, string> = {};
  for (const part of parts.formatToParts(date)) map[part.type] = part.value;
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

interface SeatInfo {
  capacity: number;
  registeredCount: number;
  date: DateLike;
}

export const seatsLeft = (e: SeatInfo): number => Math.max(0, e.capacity - e.registeredCount);
export const isFull = (e: SeatInfo): boolean => e.registeredCount >= e.capacity;
export const isPast = (e: { date: DateLike }): boolean => toDate(e.date).getTime() < Date.now();

export function truncate(text: string, max = 120): string {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

export function qs(base: Record<string, unknown>, overrides: Record<string, unknown> = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...base, ...overrides })) {
    if (value !== undefined && value !== null && String(value) !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

export function groupByMonth<T extends { date: DateLike }>(events: T[]): { key: string; events: T[] }[] {
  const groups: { key: string; events: T[] }[] = [];
  for (const event of events) {
    const key = monthKey(event.date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.events.push(event);
    else groups.push({ key, events: [event] });
  }
  return groups;
}

export const categoryLabel = (key: string): string => (CATEGORY_LABELS as Record<string, string>)[key] ?? key;
export const roleLabel = (key: string): string => (ROLE_LABELS as Record<string, string>)[key] ?? key;
export const statusLabel = (key: string): string => (STATUS_LABELS as Record<string, string>)[key] ?? key;
export const refId = (ref: unknown): string => idOf(ref);

export const viewHelpers = {
  fmtDateLong,
  fmtDateShort,
  fmtTime,
  fmtDateTime,
  dayNum,
  monthLong,
  monthKey,
  weekdayShort,
  inputDateTime,
  seatsLeft,
  isFull,
  isPast,
  initials,
  truncate,
  qs,
  groupByMonth,
  categoryLabel,
  roleLabel,
  statusLabel,
  refId,
  CATEGORY_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
};
