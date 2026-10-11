import { cn } from "@/lib/utils";

/** Small all-caps HUD label in the pixel font. */
export function HudLabel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn("font-pixel text-[9px] uppercase leading-none tracking-wider text-dim", className)}>{children}</span>;
}

/** Page / section title in the pixel font. */
export function PixelTitle({ as: Tag = "h1", className, children }: { as?: "h1" | "h2" | "h3"; className?: string; children: React.ReactNode }) {
  return (
    <Tag className={cn("font-pixel uppercase leading-snug tracking-wide text-foreground", Tag === "h1" ? "text-[15px] sm:text-[18px]" : "text-[10px] sm:text-[11px]", className)}>
      {children}
    </Tag>
  );
}

/** Segmented health/XP bar. `value` is 0–1. */
export function PixelBar({
  value,
  segments = 20,
  fill = "bg-coin",
  className,
  label,
}: {
  value: number;
  segments?: number;
  fill?: string;
  className?: string;
  label?: string;
}) {
  const filled = Math.round(Math.min(1, Math.max(0, value)) * segments);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("flex h-3 gap-[2px] border-2 border-black bg-black p-[2px]", className)}
    >
      {Array.from({ length: segments }, (_, i) => (
        <span key={i} className={cn("flex-1", i < filled ? fill : "bg-panel-2")} />
      ))}
    </div>
  );
}

/** Square tag in a track colour, e.g. [DSA]. */
export function PixelTag({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center border-2 px-1.5 py-0.5 font-pixel text-[8px] uppercase leading-none", className)}>{children}</span>;
}

/** Shared class strings for pixel buttons and toggles (used with shadcn Button / ToggleGroupItem). */
const PX_BTN_BASE = "pixel-btn h-9 rounded-none px-3 font-pixel text-[9px] uppercase tracking-wide";
export const PX_BTN = {
  primary: `${PX_BTN_BASE} bg-coin text-ink hover:bg-coin/85`,
  secondary: `${PX_BTN_BASE} bg-panel-2 text-foreground hover:bg-secondary`,
  ghost: "h-8 rounded-none px-2 font-pixel text-[8px] uppercase text-dim hover:bg-panel-2 hover:text-foreground",
  icon: "pixel-btn size-8 rounded-none bg-panel-2 text-foreground hover:bg-secondary",
};
export const PX_TOGGLE =
  "rounded-none border-2 border-black bg-panel-2 font-pixel text-[9px] uppercase text-dim hover:bg-secondary hover:text-foreground data-pressed:bg-coin data-pressed:text-ink";
