import type {
  Journey30,
  Journey30Entry,
  UserPreferences,
} from "@open-sunsama/types";
import { shiftDay } from "./planning-streak";
export const journeyDuration = (journey: Journey30) =>
  journey.durationDays ?? 30;
export function extendJourney30(
  journey: Journey30Entry,
  extraDays: number
): Journey30Entry {
  const durationDays = journeyDuration(journey) + extraDays;
  if (
    !Number.isInteger(extraDays) ||
    extraDays < 1 ||
    extraDays > 365 ||
    durationDays > 3650
  )
    throw new Error(
      "Chọn từ 1 đến 365 ngày thêm; mỗi hành trình tối đa 3650 ngày."
    );
  return { ...journey, durationDays };
}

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
      (date) =>
        date >= startDate &&
        date <= shiftDay(startDate, journeyDuration(journey) - 1)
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
  return Array.from({ length: journeyDuration(journey) }, (_, index) => {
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
    date > shiftDay(journey.startDate, journeyDuration(journey) - 1)
  )
    return journey;
  const checked = new Set(journey.checkedDates);
  if (checked.has(date)) checked.delete(date);
  else checked.add(date);
  return { ...journey, checkedDates: [...checked].sort() };
}
