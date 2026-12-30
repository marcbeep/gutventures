import { hc, parseResponse } from 'hono/client';
import type { FinishBody } from '../domain/api';
import type { AppType } from '../server/app';

// Same origin (Vite proxies /api in dev), so the player cookie goes with every request.
// parseResponse throws on any non-2xx status.
const client = hc<AppType>('/');

export function startRun() {
  return parseResponse(client.api.runs.$post());
}

/** Play has started: the server times the run from now. */
export function beginRun(id: string) {
  return client.api.runs[':id'].begin.$post({ param: { id } });
}

export function finishRun(id: string, json: FinishBody) {
  return parseResponse(client.api.runs[':id'].finish.$post({ param: { id }, json }));
}

export function getLeaderboard() {
  return parseResponse(client.api.leaderboard.$get());
}

/** Asks for a display name. Refusals (taken, not allowed, checks down) come back as a message to show. */
export async function setName(name: string): Promise<{ name: string } | { error: string }> {
  return (await client.api.me.name.$put({ json: { name } })).json();
}
