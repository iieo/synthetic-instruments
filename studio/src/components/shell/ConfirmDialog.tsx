'use client';

import { create } from 'zustand';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

const useConfirm = create<{ req: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null }>()(() => ({ req: null }));

/** Asks in a dialog; resolves true on confirm, false on cancel or close. */
export function confirmAction(opts: ConfirmOptions): Promise<boolean> {
  useConfirm.getState().req?.resolve(false);
  return new Promise((resolve) => useConfirm.setState({ req: { ...opts, resolve } }));
}

export default function ConfirmDialog() {
  const req = useConfirm((s) => s.req);
  const finish = (ok: boolean) => {
    req?.resolve(ok);
    useConfirm.setState({ req: null });
  };
  return (
    <Dialog open={!!req} onOpenChange={(o) => { if (!o) finish(false); }}>
      <DialogContent showCloseButton={false} className="sm:max-w-sm" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{req?.title}</DialogTitle>
          {req?.description && <DialogDescription className="text-[13px]">{req.description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" size="sm" autoFocus onClick={() => finish(false)}>{req?.cancelLabel ?? 'Abbrechen'}</Button>
          <Button variant={req?.destructive ? 'destructive' : 'default'} size="sm" onClick={() => finish(true)}>
            {req?.confirmLabel ?? 'OK'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
