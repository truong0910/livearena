import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { ProviderStatus } from '@livearena/shared';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-action text-white hover:bg-action-hover border border-transparent',
  secondary: 'bg-raised text-ink border border-line hover:border-line-strong',
  danger: 'bg-transparent text-warn border border-warn/50 hover:bg-warn-dim',
  ghost: 'bg-transparent text-ink-2 border border-transparent hover:bg-raised hover:text-ink',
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
      className={`inline-flex h-8 items-center justify-center gap-2 rounded-ctl px-3 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${VARIANTS[variant]} ${className}`}
    >
      {loading && (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}

/** Khối nội dung phẳng: viền 1px, tiêu đề tách bằng đường kẻ. Không bóng đổ, không lồng nhau. */
export function Card({
  title,
  actions,
  children,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-panel border border-line bg-panel">
      {(title || actions) && (
        <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-2">
          {title && <h2 className="text-[15px] font-semibold text-ink">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-ctl border border-dashed border-line-strong px-6 py-10 text-center">
      <p className="font-medium text-ink-2">{title}</p>
      {hint && <p className="mt-1 text-[13px] text-ink-3">{hint}</p>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-ctl border border-warn/40 bg-warn-dim px-3 py-2.5 text-[13px] text-[#f0c9a3]"
    >
      <span>{message}</span>
      {onRetry && (
        <Button variant="ghost" onClick={onRetry} className="!h-6 !px-2">
          Thử lại
        </Button>
      )}
    </div>
  );
}

const STATUS: Record<ProviderStatus, { label: string; cls: string; lamp: string }> = {
  idle: { label: 'Chưa kết nối', cls: 'border-line-strong text-ink-3', lamp: 'bg-line-strong' },
  connecting: { label: 'Đang kết nối', cls: 'border-line-strong text-ink-2 tally-wait', lamp: 'bg-ink-2' },
  live: { label: 'Đang live', cls: 'border-tally bg-tally text-white', lamp: 'bg-white' },
  offline: { label: 'Không live', cls: 'border-line-strong text-ink-2', lamp: 'bg-ink-3' },
  error: { label: 'Lỗi kết nối', cls: 'border-warn/60 text-warn', lamp: 'bg-warn' },
};

/** Đèn tally: chỉ sáng đỏ khi đang live, như đèn on-air trong phòng máy. */
export function StatusBadge({ status }: { status: ProviderStatus }) {
  const s = STATUS[status];
  return (
    <span
      data-testid="status-badge"
      className={`inline-flex h-6 items-center gap-1.5 rounded-[4px] border px-2 text-[11px] font-semibold tracking-[0.06em] uppercase ${s.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.lamp}`} aria-hidden />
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
    <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-ink-2 select-none">
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="relative h-[18px] w-8 shrink-0 rounded-full border border-line-strong bg-raised transition-colors peer-checked:border-action peer-checked:bg-action peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action-ink peer-disabled:opacity-45 after:absolute after:top-[2px] after:left-[2px] after:h-3 after:w-3 after:rounded-full after:bg-ink-2 after:transition-transform peer-checked:after:translate-x-[14px] peer-checked:after:bg-white" />
      {label}
    </label>
  );
}

/** Nhãn nhỏ trung tính (nguồn sự kiện, loại...). */
export function Tag({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'quiet' }) {
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center rounded-[3px] px-1.5 text-[11px] font-medium ${
        tone === 'neutral' ? 'border border-line-strong text-ink-2' : 'bg-raised text-ink-3'
      }`}
    >
      {children}
    </span>
  );
}

export const inputCls =
  'h-8 w-full rounded-ctl border border-line bg-bg px-2.5 text-[13px] text-ink outline-none transition-colors hover:border-line-strong focus:border-action disabled:opacity-45';

export const fieldLabelCls = 'text-[12px] font-medium text-ink-2';
