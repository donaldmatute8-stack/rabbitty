import Link from 'next/link';
import type { ComponentType, ReactNode } from 'react';

export function BusinessPage({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`bp-page ${className}`}>{children}</div>;
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="bp-eyebrow">{eyebrow}</p> : null}
        <h1 className="m-0 mt-1">{title}</h1>
        {subtitle ? <p className="bp-subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  accent?: string;
}) {
  return (
    <div className="bp-stat">
      <p className="bp-stat-value" style={{ color: accent || 'var(--text-primary)' }}>
        {value}
      </p>
      <p className="bp-stat-label">{label}</p>
      {hint ? <p className="bp-stat-hint">{hint}</p> : null}
    </div>
  );
}

export function ActionTile({
  href,
  icon: Icon,
  title,
  subtitle,
}: {
  href: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
  title: string;
  subtitle?: string;
}) {
  const content = (
    <>
      <span className="bp-tile-icon">
        <Icon size={22} strokeWidth={2.2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="bp-tile-title block">{title}</span>
        {subtitle ? <span className="bp-tile-subtitle block">{subtitle}</span> : null}
      </span>
      <span aria-hidden style={{ color: 'var(--text-muted)', fontSize: 20 }}>›</span>
    </>
  );
  if (/^https?:\/\//i.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="bp-tile">
        {content}
      </a>
    );
  }
  return (
    <Link href={href} className="bp-tile">
      {content}
    </Link>
  );
}

export function StatusChip({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'success' | 'warn';
}) {
  const cls =
    tone === 'success' ? 'bp-chip bp-chip-success' : tone === 'warn' ? 'bp-chip bp-chip-warn' : 'bp-chip';
  return <span className={cls}>{children}</span>;
}

export function PortalCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`bp-card ${className}`}>{children}</section>;
}
