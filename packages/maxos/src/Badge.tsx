import type { ComponentPropsWithoutRef } from 'react';

export function Badge({ className, ...props }: ComponentPropsWithoutRef<'span'>) {
  return <span {...props} className={className ? `maxos-badge ${className}` : 'maxos-badge'} />;
}
