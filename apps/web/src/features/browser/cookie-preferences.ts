import { pageRoutes } from '../../content/page-routes';

const cookieName = 'jl-resource-display-v1';
export const cookiePath = `${import.meta.env.BASE_URL.slice(0, -1)}${pageRoutes.cookiePreferences.path}`;
const scopedCookiePrefix = `${encodeURIComponent(cookiePath)}:`;
const sevenDaysInSeconds = 7 * 24 * 60 * 60;

export const displays = [
  { value: 'titles', label: 'Titles only' },
  { value: 'details', label: 'Show durations' },
] as const;

export const durations = [
  { value: 'session', label: 'This browser session' },
  { value: 'week', label: 'Seven days' },
] as const;

export type CookiePreference = {
  display: (typeof displays)[number]['value'];
  duration: (typeof durations)[number]['value'];
};

export const defaultCookiePreference: CookiePreference = { display: 'titles', duration: 'session' };

function readCookieValue() {
  const prefix = `${cookieName}=${scopedCookiePrefix}`;
  return document.cookie
    .split(';')
    .map((cookie) => cookie.trimStart())
    .find((cookie) => cookie.startsWith(prefix))
    ?.slice(prefix.length);
}

export function readCookiePreference() {
  const value = readCookieValue();
  if (value === undefined) return null;
  const [displayToken, durationToken, extra] = value.split('.');
  const display = displays.find(({ value: option }) => option === displayToken);
  const duration = durations.find(({ value: option }) => option === durationToken);
  if (!display || !duration || extra !== undefined) throw new Error('Invalid display cookie');
  return { display: display.value, duration: duration.value };
}

function writeCookie(value: string, maxAge?: number) {
  const age = maxAge === undefined ? '' : `; Max-Age=${maxAge}`;
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${cookieName}=${value}; Path=${cookiePath}; SameSite=Lax${age}${secure}`;
}

export function saveCookiePreference(preference: CookiePreference) {
  const value = `${preference.display}.${preference.duration}`;
  if (readCookieValue() === value) return 'unchanged';
  writeCookie(
    `${scopedCookiePrefix}${value}`,
    preference.duration === 'week' ? sevenDaysInSeconds : undefined,
  );
  if (readCookieValue() !== value) throw new Error('Cookie write failed');
  return 'saved';
}

export function clearCookiePreference() {
  writeCookie('', 0);
  if (readCookieValue() !== undefined) throw new Error('Cookie deletion failed');
}
