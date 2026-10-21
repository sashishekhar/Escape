"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"

/** Pixel glyphs in place of the stock line icons, coloured per type (globals.css .retro-toast) */
const glyph = (char: string) => (
  <span aria-hidden className="font-pixel text-[13px] leading-none">
    {char}
  </span>
)

/**
 * Toasts in the app's retro style: a square panel with a 2px black edge and a hard shadow (like
 * pixel-box), a colour bar for the type, pixel-font titles and a stepped "stamp" entrance.
 * The look lives in globals.css under .retro-toast.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      position="top-center"
      className="toaster group"
      icons={{
        success: glyph("★"),
        info: glyph("i"),
        warning: glyph("!"),
        error: glyph("✖"),
        loading: <span aria-hidden className="animate-blink font-pixel text-[13px] leading-none">…</span>,
      }}
      toastOptions={{
        classNames: {
          toast: "retro-toast",
          title: "retro-toast-title",
          description: "retro-toast-description",
          icon: "retro-toast-icon",
          actionButton: "retro-toast-action",
          cancelButton: "retro-toast-cancel",
          closeButton: "retro-toast-close",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
