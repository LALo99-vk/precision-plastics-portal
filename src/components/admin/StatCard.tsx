import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: string | number;
  description?: string;
  /** Money figures render in crest gold. */
  tone?: 'default' | 'money';
  to?: string;
  className?: string;
}

/** One figure in a ruled strip; no icon tile, the number carries it. */
export function StatCard({ title, value, description, tone = 'default', to, className }: StatCardProps) {
  const body = (
    <>
      <p className="text-[13px] text-muted-foreground">{title}</p>
      <p
        className={cn(
          'mt-2 text-[28px] font-semibold leading-none tracking-[-0.01em] tabular-nums',
          tone === 'money' ? 'text-crest-gold' : 'text-crest-navy',
        )}
      >
        {value}
      </p>
      {description && <p className="mt-2 text-[13px] text-muted-foreground">{description}</p>}
    </>
  );
  const cls = cn('block bg-card px-5 py-5', to && 'transition-colors hover:bg-accent', className);
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** A row of StatCards joined by hairline dividers. */
export function StatStrip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-px overflow-hidden rounded-[2px] border border-border bg-border lg:grid-cols-4',
        className,
      )}
    >
      {children}
    </div>
  );
}
