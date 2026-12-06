import { TIMEZONE, UTC_OFFSET } from "../config/business";

export const DAY_MS = 24 * 60 * 60 * 1000;


export function todayInTz(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(now);
}

export function startOfDay(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00${UTC_OFFSET}`);
}
