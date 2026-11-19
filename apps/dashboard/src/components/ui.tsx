import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { ProviderStatus } from '@livearena/shared';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-pink-600 hover:bg-pink-500 text-white',
  secondary: 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700',
  danger: 'bg-red-700 hover:bg-red-600 text-white',
  ghost: 'hover:bg-zinc-800 text-zinc-300',
};

export function Button({
  loading,
  variant = 'secondary',
  className = '',
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; variant?: Variant }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function Card({ title, actions, children }: { title?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 shadow-lg">
      {(title || actions) && (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-lg font-bold">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-700 p-8 text-center text-zinc-400">
      <p className="font-semibold text-zinc-300">{title}</p>
      {hint && <p className="mt-1 text-sm">{hint}</p>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-xl border border-red-800 bg-red-950/60 p-3 text-sm text-red-200"
    >
      <span>{message}</span>
      {onRetry && (
        <Button variant="ghost" onClick={onRetry} className="!py-1">
          Thử lại
        </Button>
      )}
    </div>
  );
}

const STATUS_STYLE: Record<ProviderStatus, { label: string; cls: string }> = {
  idle: { label: 'Chưa kết nối', cls: 'bg-zinc-700 text-zinc-200' },
  connecting: { label: 'Đang kết nối…', cls: 'bg-amber-500 text-black animate-pulse' },
  live: { label: 'Đang LIVE', cls: 'bg-emerald-500 text-black' },
  offline: { label: 'Không live', cls: 'bg-slate-600 text-white' },
  error: { label: 'Lỗi', cls: 'bg-red-600 text-white' },
};

export function StatusBadge({ status }: { status: ProviderStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <span data-testid="status-badge" className={`rounded-full px-3 py-1 text-xs font-bold ${s.cls}`}>
      {s.label}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm select-none">
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="relative h-6 w-11 rounded-full bg-zinc-700 transition peer-checked:bg-pink-600 peer-focus-visible:ring-2 peer-focus-visible:ring-pink-400 peer-disabled:opacity-50 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
      {label}
    </label>
  );
}

export const inputCls =
  'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-pink-500 disabled:opacity-50';
