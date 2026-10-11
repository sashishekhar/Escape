// One-off: renders the PWA icons into public/. Run with `npx tsx scripts/make-icons.tsx`.
import { writeFileSync } from "node:fs";
import { ImageResponse } from "next/og";

async function render(size: number, file: string, maskable = false) {
  const pad = maskable ? size * 0.2 : size * 0.1;
  const res = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0b0b16" }}>
        <div
          style={{
            width: size - pad * 2,
            height: size - pad * 2,
            borderRadius: 0,
            background: "#ffec27",
            border: `${Math.round(size * 0.03)}px solid #000`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#0b0b16",
            fontSize: (size - pad * 2) * 0.62,
            fontWeight: 700,
          }}
        >
          E
        </div>
      </div>
    ),
    { width: size, height: size }
  );
  writeFileSync(`public/${file}`, Buffer.from(await res.arrayBuffer()));
  console.log("wrote", file);
}

(async () => {
  await render(192, "icon-192.png");
  await render(512, "icon-512.png");
  await render(512, "icon-maskable-512.png", true);
  await render(180, "apple-touch-icon.png");
})();
