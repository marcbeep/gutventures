/** Umami's tracker, loaded by index.html; undefined while loading or when blocked. */
declare var umami: { track(event: string, data?: Record<string, string>): void } | undefined;
