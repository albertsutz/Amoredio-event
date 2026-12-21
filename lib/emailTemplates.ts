import { EMAIL_FOOTER_HTML } from "./emailFooter";
import { formatEventDate } from "./format";
import type { EventMeta } from "./types";

export type EmailTemplateKind = "reminder" | "thanks";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Strip a leading list number like "1." or "2) " from a folder/event name. */
function cleanEventName(name: string) {
  return name.replace(/^\s*\d+\s*[.)]\s*/, "").trim();
}

function detailRow(label: string, value: string, icon: string) {
  return `<tr>
  <td style="padding:8px 0;vertical-align:top;width:32px;font-size:18px;line-height:1.4">${icon}</td>
  <td style="padding:8px 0;vertical-align:top;font-size:15px;line-height:1.5;color:#334155">
    <span style="display:block;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#9f1239">${label}</span>
    <span style="display:block;margin-top:3px;font-size:16px;font-weight:600;color:#0f172a">${value}</span>
  </td>
</tr>`;
}

function emailShell({
  headerBg,
  eyebrow,
  title,
  subtitle,
  body,
}: {
  headerBg: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  body: string;
}) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0;padding:28px 12px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;">
  <tr>
    <td align="center">
      <table role="presentation" width="680" cellpadding="0" cellspacing="0" style="width:100%;max-width:680px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <tr>
          <td style="padding:34px 38px;background:${headerBg};">
            <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#ffe4e6;">${eyebrow}</p>
            <h1 style="margin:10px 0 0;font-size:28px;line-height:1.3;font-weight:700;color:#ffffff;">${title}</h1>
            <p style="margin:10px 0 0;font-size:15px;line-height:1.5;color:#ffe4e6;">${subtitle}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:36px 38px;">${body}</td>
        </tr>
        <tr>
          <td style="padding:0 38px 32px;">
            <div style="font-size:14px;line-height:1.65;color:#475569;">${EMAIL_FOOTER_HTML}</div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;
}

export function buildReminderEmail(
  rawEventName: string,
  meta: EventMeta,
): { subject: string; html: string } {
  const eventName = escapeHtml(cleanEventName(rawEventName) || "our event");
  const date = meta.date ? formatEventDate(meta.date) ?? "[date]" : "[date]";
  const time = meta.startTime
    ? `${meta.startTime}${meta.endTime ? ` – ${meta.endTime}` : ""}`
    : "[time]";
  const location = meta.venue
    ? `${escapeHtml(meta.venue)}${meta.address ? `, ${escapeHtml(meta.address)}` : ""}`
    : "[location]";
  const description = meta.description
    ? escapeHtml(meta.description)
    : "[describe the event here]";

  const body = `
<p style="margin:0 0 18px;font-size:18px;line-height:1.6;color:#0f172a;">Hai <strong>{name}</strong>! 👋</p>
<p style="margin:0 0 22px;font-size:16px;line-height:1.7;color:#334155;">Just a friendly reminder that <strong>${eventName}</strong> is coming up. Here&rsquo;s everything you need to know:</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;background:#fff1f2;border:1px solid #fecdd3;border-radius:12px;">
  <tr>
    <td style="padding:14px 18px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${detailRow("Date", date, "📅")}
        ${detailRow("Time", time, "⏰")}
        ${detailRow("Location", location, "📍")}
      </table>
    </td>
  </tr>
</table>

<p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#9f1239;">About the event</p>
<p style="margin:0 0 22px;font-size:16px;line-height:1.7;color:#334155;">${description}</p>

<p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#9f1239;">Agenda</p>
<p style="margin:0 0 22px;font-size:16px;line-height:1.7;color:#334155;">[agenda]</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
  <tr>
    <td style="padding:14px 18px;font-size:15px;line-height:1.5;color:#334155;">
      <strong style="color:#0f172a;">👗 Dress code:</strong> [dress code]
    </td>
  </tr>
</table>

<p style="margin:0 0 22px;font-size:16px;line-height:1.7;color:#334155;">Can&rsquo;t wait to see you all there! 🎂🙌</p>
<p style="margin:0;font-size:16px;line-height:1.7;color:#334155;">With love,<br/><strong style="color:#0f172a;">AmoreDio</strong> ✨</p>`;

  return {
    subject: `Reminder: ${cleanEventName(rawEventName) || "our event"} is coming up`,
    html: emailShell({
      headerBg: "#e11d48",
      eyebrow: "AmoreDio Events",
      title: eventName,
      subtitle: "Reminder · We can&rsquo;t wait to see you there!",
      body,
    }),
  };
}

export function buildThankYouEmail(rawEventName: string): {
  subject: string;
  html: string;
} {
  const displayName = cleanEventName(rawEventName) || "our event";
  const eventName = escapeHtml(displayName);

  const body = `
<p style="margin:0 0 18px;font-size:18px;line-height:1.6;color:#0f172a;">Hello <strong>{name}</strong>! 👋</p>
<p style="margin:0 0 22px;font-size:16px;line-height:1.7;color:#334155;">We&rsquo;re so glad that you came to <strong>${eventName}</strong> 🎉 We hope you found the event valuable and enjoyable.</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
  <tr>
    <td style="padding:22px 20px;text-align:center;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#9f1239;">Your feedback matters</p>
      <p style="margin:0 0 18px;font-size:16px;line-height:1.6;color:#334155;">Please feel free to share any feedback or suggestions — we&rsquo;re always looking to improve future events.</p>
      <a href="[feedback form URL]" style="display:inline-block;padding:14px 28px;border-radius:10px;background:#e11d48;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Share your feedback</a>
      <p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#64748b;">[feedback form URL]</p>
    </td>
  </tr>
</table>

<p style="margin:0 0 22px;font-size:16px;line-height:1.7;color:#334155;">We look forward to seeing you at our next event! 😊</p>
<p style="margin:0;font-size:16px;line-height:1.7;color:#334155;">Warm regards,<br/><strong style="color:#0f172a;">AmoreDio</strong> 💙</p>`;

  return {
    subject: `Thank you for joining ${displayName}!`,
    html: emailShell({
      headerBg: "#0f172a",
      eyebrow: "AmoreDio Events",
      title: `Thank you for joining ${eventName}!`,
      subtitle: "We&rsquo;re so glad you came.",
      body,
    }),
  };
}
