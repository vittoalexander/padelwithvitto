import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export function Modal({
  title,
  onClose,
  children,
  footer,
  size,
}: {
  title?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'wide' | 'full';
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${size ?? ''}`} role="dialog" aria-modal="true">
        {title !== undefined && (
          <div className="modal-head">
            <h2>{title}</h2>
            {onClose && (
              <button className="btn small ghost" onClick={onClose} aria-label="Close">
                Close
              </button>
            )}
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Confirm({
  question,
  detail,
  yes = 'Yes',
  no = 'No',
  danger,
  onYes,
  onNo,
}: {
  question: ReactNode;
  detail?: ReactNode;
  yes?: string;
  no?: string;
  danger?: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <div className="overlay" onPointerDown={(e) => e.target === e.currentTarget && onNo()}>
      <div className="modal" role="alertdialog" aria-modal="true" style={{ width: 'min(520px, 100%)' }}>
        <div className="confirm-q">{question}</div>
        {detail && <div className="confirm-sub">{detail}</div>}
        <div className="confirm-btns">
          <button className="btn" onClick={onNo}>
            {no}
          </button>
          <button className={`btn ${danger ? 'danger solid' : 'primary'}`} onClick={onYes} autoFocus>
            {yes}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  team,
  ariaLabel,
}: {
  value: T | null | undefined;
  options: { id: T; label: ReactNode; sub?: ReactNode }[];
  onChange: (v: T) => void;
  team?: 'b';
  ariaLabel?: string;
}) {
  return (
    <div className={`seg ${team === 'b' ? 'team-b' : ''}`} role="radiogroup" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          type="button"
          key={String(o.id)}
          role="radio"
          aria-checked={value === o.id}
          className={value === o.id ? 'on' : ''}
          onClick={() => onChange(o.id)}
        >
          {o.label}
          {o.sub && <small>{o.sub}</small>}
        </button>
      ))}
    </div>
  );
}

const ToastCtx = createContext<(msg: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((m: string) => {
    setMsg(m);
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(null), 2600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

export function Tile({ label, value, cap, tone }: { label: string; value: ReactNode; cap?: ReactNode; tone?: 'pos' | 'neg' }) {
  return (
    <div className="tile">
      <div className="label">{label}</div>
      <div className={`value ${tone ?? ''}`}>{value}</div>
      {cap && <div className="cap">{cap}</div>}
    </div>
  );
}

export const pmClass = (n: number) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');
