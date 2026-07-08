import React, { ReactNode, CSSProperties } from 'react';

// ================================================================
// BrutalStack Design Primitives
// Panel, Grid, Badge, Button, Cell — the shared atoms used
// across every module so the whole app feels like one system.
// ================================================================

// ─── Panel ───────────────────────────────────────────────────────
interface PanelProps {
  title?: string;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  accent?: boolean;   // red title bar for error states
}

export function Panel({ title, children, className = '', style, accent }: PanelProps) {
  return (
    <div
      className={`panel ${className}`}
      style={{
        border: '3px solid #000',
        boxShadow: '6px 6px 0 #000',
        background: '#fff',
        display: 'flex',
        flexDirection: 'column',
        ...style,
      }}
    >
      {title && (
        <div
          style={{
            background: accent ? '#ff2b2b' : '#000',
            color: '#fff',
            padding: '4px 12px',
            fontFamily: 'var(--font-mono)',
            fontSize: '11px',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            userSelect: 'none',
          }}
        >
          {title}
        </div>
      )}
      <div style={{ padding: '12px', flex: 1, overflow: 'auto' }}>
        {children}
      </div>
    </div>
  );
}

// ─── Grid ────────────────────────────────────────────────────────
interface GridProps {
  cols?: number;
  gap?: number;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function Grid({ cols = 2, gap = 16, children, className = '', style }: GridProps) {
  return (
    <div
      className={className}
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        gap: `${gap}px`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

// ─── Badge ───────────────────────────────────────────────────────
interface BadgeProps {
  children: ReactNode;
  variant?: 'default' | 'error' | 'success' | 'grey';
  style?: CSSProperties;
}

export function Badge({ children, variant = 'default', style }: BadgeProps) {
  const variantStyles: Record<string, CSSProperties> = {
    default: { background: '#000', color: '#fff' },
    error: { background: '#ff2b2b', color: '#fff' },    // blocked/evicted/error
    success: { background: '#000', color: '#fff' },
    grey: { background: '#999', color: '#fff' },
  };

  return (
    <span
      style={{
        fontFamily: 'var(--font-mono)',
        fontSize: '11px',
        fontWeight: 700,
        padding: '2px 6px',
        border: '2px solid #000',
        display: 'inline-block',
        borderRadius: 0,
        textTransform: 'uppercase',
        ...variantStyles[variant],
        ...style,
      }}
    >
      {children}
    </span>
  );
}

// ─── Button ──────────────────────────────────────────────────────
interface ButtonProps {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  style?: CSSProperties;
  title?: string;
}

export function Button({ children, onClick, variant = 'primary', disabled, style, title }: ButtonProps) {
  const variantStyles: Record<string, CSSProperties> = {
    primary: {
      background: '#000',
      color: '#fff',
      border: '2px solid #000',
    },
    secondary: {
      background: '#fff',
      color: '#000',
      border: '2px solid #000',
    },
    danger: {
      background: '#ff2b2b',
      color: '#fff',
      border: '2px solid #000',
    },
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        fontFamily: 'var(--font-mono)',
        fontSize: '13px',
        fontWeight: 700,
        padding: '6px 14px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        borderRadius: 0,
        textTransform: 'uppercase',
        letterSpacing: '0.06em',
        transition: 'none',
        opacity: disabled ? 0.4 : 1,
        ...variantStyles[variant],
        ...style,
      }}
      onMouseEnter={e => {
        if (disabled) return;
        const el = e.currentTarget;
        if (variant === 'primary') {
          el.style.background = '#fff';
          el.style.color = '#000';
        } else if (variant === 'secondary') {
          el.style.background = '#000';
          el.style.color = '#fff';
        }
      }}
      onMouseLeave={e => {
        const el = e.currentTarget;
        const styles = variantStyles[variant];
        el.style.background = styles.background as string;
        el.style.color = styles.color as string;
      }}
    >
      {children}
    </button>
  );
}

// ─── Cell ────────────────────────────────────────────────────────
// Base atom: 1-unit squares for bit arrays, ring nodes, cache slots, worker boxes
interface CellProps {
  active?: boolean;
  highlight?: boolean;   // recently changed (flash animation)
  error?: boolean;       // red state (evicted/blocked)
  size?: number;
  children?: ReactNode;
  style?: CSSProperties;
  onClick?: () => void;
  title?: string;
}

export function Cell({ active, highlight, error, size = 20, children, style, onClick, title }: CellProps) {
  const bg = error
    ? '#ff2b2b'
    : highlight
    ? '#000'
    : active
    ? '#000'
    : '#fff';
  const fg = (active || highlight || error) ? '#fff' : '#000';

  return (
    <div
      title={title}
      onClick={onClick}
      style={{
        width: size,
        height: size,
        border: '1px solid #000',
        background: bg,
        color: fg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '9px',
        fontFamily: 'var(--font-mono)',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'background 80ms linear',
        flexShrink: 0,
        userSelect: 'none',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

// ─── Stat Row ────────────────────────────────────────────────────
export function StatRow({ label, value, accent }: { label: string; value: ReactNode; accent?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: '1px solid #e5e5e5' }}>
      <span style={{ fontSize: '12px', color: '#555', textTransform: 'uppercase', fontWeight: 700 }}>{label}</span>
      <span style={{ fontSize: '13px', fontWeight: 700, color: accent ? '#ff2b2b' : '#000', fontFamily: 'var(--font-mono)' }}>
        {value}
      </span>
    </div>
  );
}

// ─── Section ─────────────────────────────────────────────────────
export function Section({ title, children, style }: { title?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <div style={{ marginBottom: '16px', ...style }}>
      {title && (
        <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#999', marginBottom: '8px', borderBottom: '1px solid #000', paddingBottom: '4px' }}>
          {title}
        </div>
      )}
      {children}
    </div>
  );
}
