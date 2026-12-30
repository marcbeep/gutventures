import { createHash, randomUUID } from 'node:crypto';
import type { Context } from 'hono';
import { getSignedCookie, setSignedCookie } from 'hono/cookie';
import type { AppEnv } from './app';

const COOKIE = 'player_id';

// 32 words each: a sha256 byte (0–255) mod 32 picks every word equally often.
const ADJECTIVES = [
  'Funky', 'Cosmic', 'Mellow', 'Snappy', 'Velvet', 'Cheeky', 'Sunny', 'Breezy',
  'Jolly', 'Nifty', 'Zesty', 'Plucky', 'Dapper', 'Groovy', 'Spry', 'Cozy',
  'Bouncy', 'Witty', 'Swift', 'Bubbly', 'Quirky', 'Gentle', 'Brave', 'Lucky',
  'Wavy', 'Tropic', 'Spicy', 'Lively', 'Soulful', 'Vivid', 'Radiant', 'Limber',
];
const NOUNS = [
  'Villus', 'Microbe', 'Enzyme', 'Biofilm', 'Kefir', 'Kimchi', 'Yogurt', 'Pickle',
  'Miso', 'Tempeh', 'Kombucha', 'Sauerkraut', 'Lentil', 'Bean', 'Oat', 'Bran',
  'Prune', 'Gherkin', 'Sprout', 'Spore', 'Colony', 'Flora', 'Bubble', 'Rumble',
  'Gurgle', 'Noodle', 'Dumpling', 'Burrito', 'Ferment', 'Probiotic', 'Sourdough', 'Bacillus',
];

// DiceBear "Dylan" (Natalia Spivak, CC BY 4.0) in the game palette (src/web/index.css), scaled so the face reads at 40px.
const AVATAR = 'https://api.dicebear.com/9.x/dylan/svg?' + new URLSearchParams({
  backgroundColor: 'ff4fa0,3d67c2,2fa35b,ff6a2e,f7d23e', // pink, blue, green, coral, yellow
  hairColor: '151014,8a5a3c,ff6a2e,f7d23e,fff8ec', // ink, poo, coral, yellow, cream
  scale: '115',
  translateY: '3',
});

/** The player id from the signed cookie; null when missing or tampered with. Never sets a cookie. */
export async function getPlayerId(c: Context<AppEnv>): Promise<string | null> {
  return (await getSignedCookie(c, c.var.secret, COOKIE)) || null;
}

/** The player id, issuing a new signed cookie (1 year) when there is no valid one. */
export async function ensurePlayerId(c: Context<AppEnv>): Promise<string> {
  const existing = await getPlayerId(c);
  if (existing) return existing;
  const id = randomUUID();
  await setSignedCookie(c, COOKIE, id, c.var.secret, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Lax',
    maxAge: 31_536_000,
    path: '/',
  });
  return id;
}

/** The name they chose, or a stable generated one ("GroovyKefir42"), and an avatar: from a hash, never the id. */
export function deriveIdentity(playerId: string, chosenName?: string | null): { name: string; avatarUrl: string } {
  const h = createHash('sha256').update(playerId).digest();
  return {
    name: chosenName ?? `${ADJECTIVES[h[0] % 32]}${NOUNS[h[1] % 32]}${h.readUInt16BE(2) % 100}`,
    avatarUrl: `${AVATAR}&seed=${h.toString('hex', 0, 8)}`,
  };
}

const GENERATED = new RegExp(`^(${ADJECTIVES.join('|')})(${NOUNS.join('|')})\\d{1,2}$`, 'i');

/** Choosing a generated-looking name would pass as that player. */
export function isGeneratedName(name: string): boolean {
  return GENERATED.test(name);
}

/**
 * The visitor's country from Cloudflare's `CF-IPCountry` header (ISO 3166-1 alpha-2), or null.
 * Cloudflare sends XX when it doesn't know and T1 for Tor; local dev has no header at all.
 */
export function requestCountry(c: Context<AppEnv>): string | null {
  const cc = c.req.header('cf-ipcountry');
  return cc && /^[A-Z]{2}$/.test(cc) && cc !== 'XX' ? cc : null;
}
