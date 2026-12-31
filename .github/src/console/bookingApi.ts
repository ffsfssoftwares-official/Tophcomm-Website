import { call } from "./api";

export interface BookingSettings { enabled: boolean; title: string; days: number[]; startHour: number; endHour: number; durationMin: number; bufferMin: number; noticeHours: number; horizonDays: number; maxPerDay: number }
export interface BookingRow { key: string; start: string; end: string; durationMin: number; host: string; ref: string; name: string; email: string; topic: string; notes: string; createdAt: string; title: string }
export interface BookingState { settings: BookingSettings; tzLabel: string; bookings: BookingRow[] }
export type LoadedBookings = { ok: true; state: BookingState } | { ok: false; message: string };

export async function loadBookings(): Promise<LoadedBookings> {
  const { status, json } = await call("/booking");
  if (status === 401 || status === 403 || status === 0) return { ok: false, message: "Your sign-in has expired. Sign in again, then reopen this tab." };
  if (status !== 200 || !json?.ok) return { ok: false, message: `The server answered ${status}. If this is the first time, run SETUP-ALL.bat so the Worker has the booking calendar.` };
  return { ok: true, state: { settings: json.settings, tzLabel: String(json.tzLabel ?? ""), bookings: Array.isArray(json.bookings) ? json.bookings : [] } };
}
const send = (method: string, path: string, body: unknown) => call(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export async function saveBookingSettings(s: BookingSettings): Promise<BookingSettings | null> {
  const { json } = await send("PUT", "/booking/settings", s);
  return json?.ok ? json.settings : null;
}
export async function cancelBooking(key: string): Promise<boolean> {
  return !!(await send("POST", "/booking/cancel", { key })).json?.ok;
}
