import type { ReactNode } from 'react';

interface ToggleProps {
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
  readonly children: ReactNode;
}

export function Toggle({ on, onChange, children }: ToggleProps) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className="min-h-11 min-w-11 border border-line px-3 tabular-nums transition-colors hover:border-cream aria-pressed:border-lamp aria-pressed:bg-lamp aria-pressed:font-medium aria-pressed:text-dusk"
      onClick={() => onChange(!on)}
    >
      {children}
    </button>
  );
}
