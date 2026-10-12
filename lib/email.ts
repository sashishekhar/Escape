import type { TrackProgress } from "./data";
import { addDays } from "./dates";
import { DAY_MODE_LABEL } from "./day-mode";
import { PHASE_LABEL, PROGRAM_WEEKS } from "./program";
import type { TodayView, ViewSection } from "./today";
import { formatMinutes } from "./track-style";
import { TRACK_LABEL } from "./types";

export interface Yesterday {
  items: number;
  reviews: number;
  minutes: number;
}

export interface MorningEmail {
  subject: string;
  html: string;
  text: string;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const minutes = (sections: ViewSection[]) =>
  sections.reduce((n, s) => n + s.cards.reduce((m, c) => m + c.entry.estMinutes, 0), 0);

function cardLabel(c: ViewSection["cards"][number]): string {
  if (!c.review) return c.item.title;
  return c.review.mode === "DESK" ? `Re-solve: ${c.item.title}` : `Flashcard: ${c.item.title}`;
}

function projectionLine(t: TrackProgress): string | null {
  const p = t.projection;
  if (p.status === "ON_TRACK") return `${TRACK_LABEL[t.track]}: on track (${t.coreDone}/${t.coreTotal})`;
  if (p.status === "BEHIND") {
    // The last day isn't passed in: finishOn − daysLate is exactly it when behind
    const end = new Date(`${addDays(p.finishOn!, -p.daysLate)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
    return `${TRACK_LABEL[t.track]}: ~${p.daysLate} days past ${end} (${t.coreDone}/${t.coreTotal})`;
  }
  if (p.status === "DONE") return `${TRACK_LABEL[t.track]}: core done`;
  return null;
}

/** Morning brief (Features §8): today's commute + desk lists, yesterday, and projections. */
export function renderMorningEmail(args: {
  view: TodayView;
  yesterday: Yesterday;
  tracks: TrackProgress[];
  appUrl: string;
}): MorningEmail {
  const { view, yesterday, tracks, appUrl } = args;
  const dayLabel = new Date(`${view.date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const modeNote = view.dayMode === "NORMAL" ? "" : ` · ${DAY_MODE_LABEL[view.dayMode]} day`;
  const header =
    (view.phase === "KEEP_WARM"
      ? `${PHASE_LABEL[view.phase]}: the 8 weeks are done, staying sharp for interviews`
      : view.day >= 1
      ? `Week ${view.week} · Day ${view.day}/${PROGRAM_WEEKS * 7} · ${PHASE_LABEL[view.phase]}`
      : `Starts in ${1 - view.day} day${view.day === 0 ? "" : "s"}`) + modeNote;
  const total = minutes(view.commute) + minutes(view.desk);
  const subject =
    view.dayMode === "OFF"
      ? `${dayLabel}: day off`
      : view.dayMode === "INTERVIEW"
        ? `${dayLabel}: interview day, warm-up only`
        : `${dayLabel}: ${formatMinutes(total)} planned${view.dayType === "SUNDAY" ? " (Sunday)" : ""}`;
  const lines = tracks.map(projectionLine).filter((l): l is string => !!l);
  const yesterdayLine = yesterday.items + yesterday.reviews
    ? `Yesterday: ${yesterday.items} item${yesterday.items === 1 ? "" : "s"}, ${yesterday.reviews} review${yesterday.reviews === 1 ? "" : "s"}, ${formatMinutes(yesterday.minutes)}.`
    : "Yesterday: nothing logged. Today's list picks up where you left off.";

  // Interview steps lead the email: a missed OA costs more than any unsolved problem
  const pipelineHtml = view.pipeline.length
    ? `<h2 style="font-size:15px;margin:20px 0 4px">Interview pipeline</h2><ul style="margin:0;padding-left:18px">${view.pipeline
        .map((d) => {
          const name = d.application.url
            ? `<a href="${esc(d.application.url)}" style="color:#4f46e5;text-decoration:none">${esc(d.application.title)}</a>`
            : esc(d.application.title);
          return `<li style="margin:4px 0">${name} <span style="color:${d.past ? "#b45309" : "#71717a"}">· ${esc(d.label)}</span></li>`;
        })
        .join("")}</ul>`
    : "";
  const pipelineText = view.pipeline.length
    ? `\nINTERVIEW PIPELINE\n${view.pipeline.map((d) => `  - ${d.application.title}: ${d.label}`).join("\n")}`
    : "";

  // In-app pages (/problems, /learn, /mock) need the full address in a mail client
  const abs = (url: string) => (url.startsWith("/") ? `${appUrl.replace(/\/+$/, "")}${url}` : url);
  const htmlSection = (title: string, sections: ViewSection[]) => {
    if (!sections.length) return "";
    const blocks = sections
      .map((s) => {
        const rows = s.cards
          .map((c) => {
            const label = esc(cardLabel(c));
            const link = c.item.url ? `<a href="${esc(abs(c.item.url))}" style="color:#4f46e5;text-decoration:none">${label}</a>` : label;
            return `<li style="margin:4px 0">${link} <span style="color:#71717a">· ${formatMinutes(c.entry.estMinutes)}</span></li>`;
          })
          .join("");
        const block = s.block
          ? `<li style="margin:4px 0">${s.block.url ? `<a href="${esc(abs(s.block.url))}" style="color:#4f46e5;text-decoration:none">${esc(s.block.title)}</a>` : esc(s.block.title)}</li>`
          : "";
        return `<p style="margin:12px 0 4px;font-weight:600">${esc(s.title)}</p><ul style="margin:0;padding-left:18px">${block}${rows}</ul>`;
      })
      .join("");
    return `<h2 style="font-size:15px;margin:20px 0 4px">${title} · ${formatMinutes(minutes(sections))}</h2>${blocks}`;
  };

  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:14px;line-height:1.5;color:#18181b;max-width:560px">
<p style="color:#71717a;margin:0">${esc(header)}</p>
<p style="margin:4px 0 0">${esc(yesterdayLine)}</p>
${pipelineHtml}
${htmlSection("Commute", view.commute)}
${htmlSection("Desk", view.desk)}
${lines.length ? `<h2 style="font-size:15px;margin:20px 0 4px">Projection</h2><ul style="margin:0;padding-left:18px">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
<p style="margin:24px 0 0"><a href="${esc(appUrl)}" style="background:#6366f1;color:#fff;padding:8px 14px;border-radius:8px;text-decoration:none">Open Today</a></p>
</div>`;

  const textSection = (title: string, sections: ViewSection[]) =>
    sections.length
      ? `\n${title.toUpperCase()} (${formatMinutes(minutes(sections))})\n` +
        sections
          .map((s) => `  ${s.title}\n` + [s.block?.title, ...s.cards.map(cardLabel)].filter(Boolean).map((t) => `   - ${t}`).join("\n"))
          .join("\n")
      : "";
  const text = [header, yesterdayLine, pipelineText, textSection("Commute", view.commute), textSection("Desk", view.desk), lines.length ? `\nPROJECTION\n${lines.map((l) => `  - ${l}`).join("\n")}` : "", `\n${appUrl}`]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}
