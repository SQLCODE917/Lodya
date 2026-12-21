export const dateLabel = (date: string, format: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString("en-US", { ...format, timeZone: "UTC" });

export function weekHeading(from: string, through: string) {
  const first = dateLabel(from, {
    month: "long",
    day: "numeric",
    ...(from.slice(0, 4) !== through.slice(0, 4) ? { year: "numeric" } : {}),
  });
  return `${first} – ${dateLabel(through, { month: "long", day: "numeric", year: "numeric" })}`;
}
