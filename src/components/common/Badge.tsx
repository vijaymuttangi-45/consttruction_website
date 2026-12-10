import React from 'react';

type BadgeTone = 'slate' | 'navy' | 'green' | 'amber' | 'red' | 'blue' | 'orange' | 'purple';

const toneClasses: Record<BadgeTone, string> = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
  navy: 'bg-navy-50 text-navy-800 ring-navy-200 dark:bg-navy-900/50 dark:text-navy-200 dark:ring-navy-700',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800',
  red: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-800',
  purple: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:ring-violet-800',
};

export function statusToTone(status: string): BadgeTone {
  const s = status.toLowerCase();
  if (
    ['completed', 'active', 'present', 'approved', 'received', 'paid', 'resolved', 'closed', 'healthy', 'processed'].includes(s)
  ) {
    return 'green';
  }
  if (
    ['in progress', 'ordered', 'partially received', 'partially paid', 'converted to po', 'investigating', 'normal', 'medium'].includes(
      s
    )
  ) {
    return 'blue';
  }
  if (['planning', 'pending', 'pending approval', 'half day', 'on hold', 'on leave', 'at risk', 'draft', 'open', 'reported'].includes(s)) {
    return 'amber';
  }
  if (['delayed', 'overdue', 'absent', 'critical', 'high', 'rejected', 'cancelled', 'inactive', 'reversed', 'unpaid'].includes(s)) {
    return 'red';
  }
  return 'slate';
}

export function Badge({
  children,
  tone,
  className = '',
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const resolved = tone ?? (typeof children === 'string' ? statusToTone(children) : 'slate');
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${toneClasses[resolved]} ${className}`}
    >
      {children}
    </span>
  );
}
