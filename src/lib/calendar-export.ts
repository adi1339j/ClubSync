function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export interface CalendarExportInput {
  id: string;
  title: string;
  clubName: string;
  venue: string;
  eventTime: string;
  checkInCode?: string;
}

export function downloadEventIcs(input: CalendarExportInput): void {
  const start = new Date(input.eventTime);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000); // default 2h block

  const descriptionParts = [`Hosted by ${input.clubName}`];
  if (input.checkInCode) {
    descriptionParts.push(`ClubSync Check-In Code: ${input.checkInCode}`);
  }

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ClubSync//Campus Events//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:clubsync-${input.id}@clubsync.app`,
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `LOCATION:${escapeIcsText(input.venue)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join("\\n"))}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function buildGoogleCalendarUrl(input: CalendarExportInput): string {
  const start = new Date(input.eventTime);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const details = input.checkInCode
    ? `Hosted by ${input.clubName}\nClubSync Check-In Code: ${input.checkInCode}`
    : `Hosted by ${input.clubName}`;

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates: `${toIcsUtc(start)}/${toIcsUtc(end)}`,
    location: input.venue,
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
