import { useEffect, useState } from 'react';
import { NAME_PATTERN, NAME_RULE } from '../domain/name';
import { setName } from './api';

type State = { status: 'idle' | 'checking' } | { status: 'refused'; message: string } | { status: 'saved'; name: string };

/** Screen for choosing a leaderboard name. The browser enforces the pattern; the server checks the rest. */
export function NameCard({ onClose }: { onClose: () => void }) {
  const [name, setNameInput] = useState('');
  const [state, setState] = useState<State>({ status: 'idle' });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async () => {
    setState({ status: 'checking' });
    const res = await setName(name).catch(() => ({ error: 'Couldn’t reach the server. Try again!' }));
    setState('error' in res ? { status: 'refused', message: res.error } : { status: 'saved', name: res.name });
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 grid place-items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="name-title"
        className="card-bold flex w-[min(22rem,calc(100%-2rem))] flex-col gap-4 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="name-title" className="text-2xl font-black tracking-tight uppercase">
            Your name
          </h2>
          <button type="button" className="chip size-10 shrink-0 justify-center p-0! text-lg" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>

        {state.status === 'saved' ? (
          <>
            <p className="text-base font-bold">
              You’re <span className="text-blue">{state.name}</span> on the leaderboard now!
            </p>
            <button type="button" className="chip chip-active justify-center py-3! text-base!" onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault(); // only reached once the input is valid
              void submit();
            }}
          >
            <input
              className={`rounded-md border-3 bg-white px-3 py-2 text-lg font-semibold outline-none select-text ${state.status === 'refused' ? 'border-coral' : 'border-ink focus:border-blue'}`}
              value={name}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (state.status === 'refused') setState({ status: 'idle' });
              }}
              required
              minLength={3}
              maxLength={16}
              pattern={NAME_PATTERN}
              title={NAME_RULE}
              placeholder="e.g. LotsOFibre"
              aria-label="Name"
              aria-invalid={state.status === 'refused'}
              aria-describedby="name-hint"
              autoFocus
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
            />
            {/* The refusal takes the hint's place, right under the field it's about. */}
            {state.status === 'refused' ? (
              <p id="name-hint" className="text-sm font-bold text-coral" role="alert">
                {state.message}
              </p>
            ) : (
              <p id="name-hint" className="text-sm font-semibold text-muted-foreground">
                Usernames are per device.
              </p>
            )}
            <button
              type="submit"
              className="chip chip-active justify-center py-3! text-base!"
              disabled={state.status === 'checking'}
            >
              {state.status === 'checking' ? 'Checking…' : 'Save'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
