import { format, isToday, isTomorrow, isYesterday, parseISO } from 'date-fns';

/**
 * Formats an ISO date string into human-friendly enterprise labels:
 * Today, Tomorrow, Yesterday, "18 Dec", or "18 Dec 2026" when year differs.
 */
export function formatHumanDate(isoDate: string, referenceDate: Date = new Date()): string {
  if (!isoDate) return 'No date';
  try {
    const parsed = parseISO(isoDate);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    if (isToday(parsed)) return 'Today';
    if (isTomorrow(parsed)) return 'Tomorrow';
    if (isYesterday(parsed)) return 'Yesterday';
    if (parsed.getFullYear() === referenceDate.getFullYear()) {
      return format(parsed, 'd MMM');
    }
    return format(parsed, 'd MMM yyyy');
  } catch {
    return isoDate;
  }
}

/**
 * Formats decimal hours into readable "2h 4m", "45m", or "0m".
 */
export function formatDurationHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || Number.isNaN(hours)) return 'Unestimated';
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  if (totalMinutes === 0) return '0m';
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
