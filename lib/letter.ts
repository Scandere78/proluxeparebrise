import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

type Letter = { site: Site; hello: string; lines: string[]; button?: { label: string; url: string }; end?: string[] };

const COLOR = { PROLUXE: "#c80f18", CENTRALE: "#0065b2", PIECES: "#0065b2" } as const;
const escape = (value: string) =>
  value.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`).replace(/\n/g, "<br>");

/** Le même message en texte et en HTML. Tout ce qui vient d'un client passe par `escape`. */
export function letter({ site, hello, lines, button, end = [] }: Letter) {
  const { name } = SITES[site];
  const paragraph = (line: string) => `<p style="margin:0 0 16px">${escape(line)}</p>`;
  return {
    text: [`${hello}`, ...lines, ...(button ? [`${button.label} : ${button.url}`] : []), ...end, name].join("\n\n"),
    html: `<!doctype html><html lang="fr"><body style="margin:0;background:#fff;color:#171a21;font:16px/1.5 Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:0">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;text-align:left">
<tr><td style="background:${COLOR[site]};color:#fff;padding:20px 24px;font-size:20px;font-weight:bold">${escape(name)}</td></tr>
<tr><td style="padding:28px 24px 12px">${[hello, ...lines].map(paragraph).join("")}
${button ? `<p style="margin:8px 0 24px"><a href="${escape(button.url)}" style="display:inline-block;background:${COLOR[site]};color:#fff;padding:14px 22px;border-radius:8px;font-weight:bold;text-decoration:none">${escape(button.label)}</a></p>` : ""}
${end.map(paragraph).join("")}</td></tr></table></td></tr></table></body></html>`,
  };
}
