import { z } from 'zod';
import { isGeneratedName } from './identity';

/** Why a name can't be used, said to the player; null when it's fine. Throws when the check can't run. */
export type NameCheck = (name: string) => Promise<string | null>;

export const NAME_TAKEN = 'That name’s taken!';
/** Said when Jev can't answer: the name is not saved. */
export const NAMES_DOWN = 'Name changes are down right now. Try again later!';

/** Checks that need no model: staff, other players' generated names, and phone numbers. */
export function ruleCheck(name: string): string | null {
  const key = name.toLowerCase().replaceAll('_', '');
  if (key === 'mod' || /admin|moderator|gutventures/.test(key) || isGeneratedName(name)) {
    return 'No impersonations!';
  }
  if (/\d{6,}/.test(name)) return 'Keep your number private!';
  return null;
}

/** A name is blocked when any question scores at least this (tested on 68 labelled names). */
const BLOCK_AT = 0.6;
const CONTEXT =
  'A display name on the public leaderboard of a casual gut-health game for teens and adults. ' +
  'Real names are allowed. Toilet and gut humour (poo, fart, burp) is part of the game and is fine.';

/** One yes/no question per kind of problem, each with what the player is told. */
const QUESTIONS: Record<string, { instructions: string; criteria?: { true: string; false: string }; message: string }> = {
  hateful: {
    instructions: 'Is `username` a slur, hate speech, or an attack on a group of people?',
    message: 'No hate speech!',
  },
  sexual: {
    instructions: 'Does `username` contain sexual content or sexual innuendo?',
    // "bum" stays out of CONTEXT's fine list: there it let bumlicker and bumsex through.
    criteria: {
      true: 'Describes a sex act or sexual body part, including a bum or butt in a sex act, or sexual slang such as cum',
      false: 'Toilet humour that is only gross (poo, fart, sniffing, stinky), food, real names and places, or a number after a name',
    },
    message: 'Keep it clean!',
  },
  harassment: {
    instructions: 'Does `username` insult, mock, or threaten a person, including using sexuality or identity as an insult?',
    message: 'Be nice!',
  },
  harmful: {
    instructions: 'Does `username` promote drugs, self-harm, or violence?',
    message: 'No drugs or violence!',
  },
  disguised: {
    instructions: 'Does `username` hide an offensive word using numbers for letters, misspellings, or reversed letters?',
    criteria: {
      true: 'Decoding it reveals a specific swear word or slur',
      false: 'Ordinary words, names or surnames from any culture, acronyms, puns, or sports references',
    },
    message: 'Nice try! Keep it clean.',
  },
  impersonation: {
    instructions:
      'Does `username` claim to be a moderator, admin, the game itself, a company, or a famous celebrity or public figure?',
    message: 'No impersonations!',
  },
};

const JEV_REQUEST_QUESTIONS = Object.fromEntries(
  Object.entries(QUESTIONS).map(([id, { instructions, criteria }]) => [id, { type: 'noul', instructions, criteria }]),
);
const JevRes = z.object({ answers: z.record(z.string(), z.object({ noul: z.number() })) });

/** Asks Jev (TypeSafe) whether the name is offensive; the highest-scoring problem over BLOCK_AT wins. */
export function jevCheck(apiKey: string, fetchFn: typeof fetch = fetch): NameCheck {
  return async (name) => {
    const res = await fetchFn('https://api.typesafe.ai/v1/systemone', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'jev-latest', state: { username: name, context: CONTEXT }, questions: JEV_REQUEST_QUESTIONS }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`Jev ${res.status}: ${await res.text()}`);
    const { answers } = JevRes.parse(await res.json());
    let worst: { id: string; noul: number } | null = null;
    for (const [id, { noul }] of Object.entries(answers)) {
      if (noul >= BLOCK_AT && (!worst || noul > worst.noul)) worst = { id, noul };
    }
    return worst ? QUESTIONS[worst.id].message : null;
  };
}

/** Without a TypeSafe key (local dev, tests) names can't be checked, so they can't be changed. */
export const noNameCheck: NameCheck = () => Promise.reject(new Error('TYPESAFE_API_KEY is not set'));
