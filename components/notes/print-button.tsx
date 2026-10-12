"use client";

import { PrinterIcon } from "lucide-react";
import { PX_BTN } from "@/components/retro";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  return (
    <Button onClick={() => window.print()} className={PX_BTN.primary}>
      <PrinterIcon /> Print / save PDF
    </Button>
  );
}
