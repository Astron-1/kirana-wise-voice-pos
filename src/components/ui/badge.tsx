import React from 'react';
import { cn } from '../../lib/utils';

type BadgeVariant = 'default' | 'secondary' | 'outline' | 'warning' | 'destructive';

const variants: Record<BadgeVariant, string> = {
  default: 'bg-emerald-900 text-white border-transparent',
  secondary: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  outline: 'bg-white text-stone-700 border-stone-300',
  warning: 'bg-amber-50 text-amber-900 border-amber-200',
  destructive: 'bg-red-50 text-red-800 border-red-200',
};

export function Badge({
  className,
  variant = 'secondary',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
