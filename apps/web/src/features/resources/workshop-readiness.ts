import { readBoundedJson } from '../../app/read-bounded-json';

export const roomTotal = 3;
export const pollInterval = 1000;
export const requestDeadline = 8000;
const feedByteLimit = 1024;

export async function fetchRoomCounts(signal: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}data/workshop-status-v1.json`, {
    signal,
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('The workshop status request failed.');

  const payload = await readBoundedJson(response, feedByteLimit);
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('version' in payload) ||
    payload.version !== 1 ||
    !('roomCounts' in payload) ||
    !Array.isArray(payload.roomCounts) ||
    payload.roomCounts.length !== 3
  ) {
    throw new Error('Invalid workshop status feed.');
  }

  const [queued, checking, ready]: unknown[] = payload.roomCounts;
  if (queued !== 0 || (checking !== 1 && checking !== 2) || ready !== roomTotal) {
    throw new Error('Invalid workshop room counts.');
  }
  return [queued, checking, ready] as const;
}
