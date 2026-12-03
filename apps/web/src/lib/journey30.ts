import type {
  Journey30,
  Journey30Entry,
  UserPreferences,
} from "@open-sunsama/types";
import { shiftDay } from "./planning-streak";

export function editJourney30(
  journey: Journey30Entry,
  title: string,
  startDate: string
): Journey30Entry {
  return {
    ...journey,
    title: title.trim(),
    startDate,
    checkedDates: journey.checkedDates.filter(
      (date) => date >= startDate && date <= shiftDay(startDate, 29)
    ),
  };
}

/** Read old saved journeys without modifying their dates or checks. */
export function getJourneys30(
  preferences?: Pick<UserPreferences, "journey30" | "journeys30"> | null
): Journey30Entry[] {
  if (preferences?.journeys30 !== undefined) return preferences.journeys30;
  return preferences?.journey30
    ? [{ ...preferences.journey30, id: "legacy-journey30" }]
    : [];
}

export function updateJourney30(
  items: Journey30Entry[],
  id: string,
  transform: (journey: Journey30Entry) => Journey30Entry
) {
  return items.map((journey) =>
    journey.id === id ? transform(journey) : journey
  );
}

export function journeyDays(journey: Journey30, today: string) {
  const checked = new Set(journey.checkedDates);
  return Array.from({ length: 30 }, (_, index) => {
    const date = shiftDay(journey.startDate, index);
    return {
      number: index + 1,
      date,
      checked: checked.has(date),
      future: date > today,
      today: date === today,
    };
  });
}

export function toggleJourneyDay(
  journey: Journey30,
  date: string,
  today: string
): Journey30 {
  if (
    date > today ||
    date < journey.startDate ||
    date > shiftDay(journey.startDate, 29)
  )
    return journey;
  const checked = new Set(journey.checkedDates);
  if (checked.has(date)) checked.delete(date);
  else checked.add(date);
  return { ...journey, checkedDates: [...checked].sort() };
}
