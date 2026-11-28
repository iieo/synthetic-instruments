'use client';

import dynamic from 'next/dynamic';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';

// The studio needs window, Web Audio and workers, so it never renders on the server.
const AppShell = dynamic(() => import('@/components/shell/AppShell'), {
  ssr: false,
  loading: () => <div className="grid h-screen place-items-center text-muted-foreground">Synth Studio lädt …</div>,
});

export default function ClientApp() {
  return (
    <TooltipProvider delayDuration={400}>
      <AppShell />
      <Toaster position="bottom-center" />
    </TooltipProvider>
  );
}
