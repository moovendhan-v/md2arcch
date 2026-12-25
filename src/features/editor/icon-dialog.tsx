"use client";

import { ServicePalette } from "@/components/diagram/service-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useUi } from "@/stores/ui";

export function IconDialog({ open, onOpenChange, onPick }: { open: boolean; onOpenChange(v: boolean): void; onPick(icon: string): void }) {
  const { provider, set } = useUi();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[70dvh] flex-col gap-2 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Icons</DialogTitle>
          <DialogDescription>Sets the icon of the node on the current line, or adds a new node.</DialogDescription>
        </DialogHeader>
        <ServicePalette kind="architecture" only="icons" hint="In the code, an icon is written as [icon: aws-lambda]." provider={provider} onProvider={(p) => set({ provider: p })} onPick={(s) => s.icon && onPick(s.icon)} />
      </DialogContent>
    </Dialog>
  );
}
