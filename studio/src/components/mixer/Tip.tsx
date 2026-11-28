'use client';

import type { ReactNode } from 'react';
import { Kbd } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** Tooltip around one trigger element (which must forward refs and props). */
export function Tip({ label, kbd, side, children }: { label: ReactNode; kbd?: string; side?: 'top' | 'bottom' | 'left' | 'right'; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} className="max-w-64 text-xs">
        {label}
        {kbd && <Kbd className="ml-1.5 text-2xs">{kbd}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}
