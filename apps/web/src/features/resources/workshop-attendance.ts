import { serializeCsv } from './resource-csv';

const reportDays = ['2028-02-28', '2028-02-29', '2028-03-01', '2028-03-02', '2028-03-03'] as const;
type ReportDay = (typeof reportDays)[number];
export type AttendanceRange = { from: ReportDay; through: ReportDay };
export const fullAttendanceRange: AttendanceRange = { from: '2028-02-28', through: '2028-03-03' };

const tracks = ['Accessibility review', 'Browser testing', 'Data validation'] as const;
type Track = (typeof tracks)[number];
const sessions: readonly { day: ReportDay; track: Track; attended: number; seats: number }[] = [
  { day: '2028-02-28', track: 'Browser testing', attended: 8, seats: 12 },
  { day: '2028-02-29', track: 'Browser testing', attended: 12, seats: 12 },
  { day: '2028-02-29', track: 'Accessibility review', attended: 15, seats: 20 },
  { day: '2028-03-01', track: 'Data validation', attended: 6, seats: 10 },
  { day: '2028-03-03', track: 'Accessibility review', attended: 9, seats: 12 },
  { day: '2028-03-03', track: 'Data validation', attended: 0, seats: 8 },
];

export function isReportDay(value: string): value is ReportDay {
  return reportDays.some((day) => day === value);
}

export function readAttendanceRange(params: URLSearchParams): AttendanceRange {
  const from = params.get('from') ?? fullAttendanceRange.from;
  const through = params.get('through') ?? fullAttendanceRange.through;
  if (
    params.getAll('from').length > 1 ||
    params.getAll('through').length > 1 ||
    !isReportDay(from) ||
    !isReportDay(through) ||
    through < from
  ) {
    return fullAttendanceRange;
  }
  return { from, through };
}

export function writeAttendanceRange(range: AttendanceRange): string {
  const params = new URLSearchParams();
  if (range.from !== fullAttendanceRange.from) params.set('from', range.from);
  if (range.through !== fullAttendanceRange.through) params.set('through', range.through);
  return params.toString();
}

export function reportAttendance(range: AttendanceRange) {
  const matched = sessions.filter(({ day }) => day >= range.from && day <= range.through);
  const totals = { sessions: 0, attended: 0, seats: 0 };
  const rows = tracks.flatMap((track) => {
    const entries = matched.filter((entry) => entry.track === track);
    if (!entries.length) return [];
    const row = {
      track,
      sessions: entries.length,
      attended: entries.reduce((sum, entry) => sum + entry.attended, 0),
      seats: entries.reduce((sum, entry) => sum + entry.seats, 0),
    };
    totals.sessions += row.sessions;
    totals.attended += row.attended;
    totals.seats += row.seats;
    return [row];
  });
  const exportRows = rows.length ? [...rows, { track: 'All tracks', ...totals }] : [];
  const csv = serializeCsv([
    ['from', 'through', 'track', 'sessions', 'attended', 'seats'],
    ...exportRows.map(({ track, sessions, attended, seats }) => [
      range.from,
      range.through,
      track,
      String(sessions),
      String(attended),
      String(seats),
    ]),
  ]);
  return { rows, totals, csv };
}
