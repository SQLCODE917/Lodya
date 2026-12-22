type Answer = Readonly<{ source: "line" | "checkout"; label: string; text: string }>;
type DeliveryAnswers = Readonly<{
  weekdays: readonly (Answer & { readonly date: string | null })[];
  tastings: readonly (Answer & { readonly date: string })[];
  notes: readonly Answer[];
}>;

function decision(values: readonly string[]) {
  if (!values.length) return "missing";
  return new Set(values).size === 1 ? "resolved" : "review";
}

// The kitchen compares weekday choices as text but tasting options as calendar dates.
export function resolveDelivery(answers: DeliveryAnswers) {
  const { weekdays, tastings, notes } = answers;
  const weekday = decision(weekdays.map((a) => a.text));
  const tasting = decision(tastings.map((a) => a.date));
  const day = weekday === "resolved" ? weekdays[0] : null;
  const orderedNotes = ["line", "checkout"].flatMap((source) =>
    notes.filter((n) => n.source === source).map((n) => n.text),
  );
  return {
    delivery: { ...answers, weekday, tasting },
    deliveryDayNextWeek: day?.text ?? null,
    healthyMealsDeliveryDate: day?.date ?? null,
    freeTastingDeliveryDate: tasting === "resolved" ? (tastings[0]?.date ?? null) : null,
    healthyMealsNote: [...new Set(orderedNotes)].join(" ") || null,
  } as const;
}

export function resolveDestination(answers: readonly string[], shipping: string | null) {
  if (decision(answers) === "review") return { source: "review", answers, address: null } as const;
  if (answers[0]) return { source: "line", address: answers[0] } as const;
  if (shipping) return { source: "shipping", address: shipping } as const;
  return { source: "missing", address: null } as const;
}
