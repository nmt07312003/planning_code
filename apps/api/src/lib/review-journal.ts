import type { ReviewJournal, UserPreferences } from "@open-sunsama/types";
/** Older clients do not send this module; updating their theme must retain it. */
export function retainReviewJournal(
  next: UserPreferences,
  saved?: ReviewJournal
): UserPreferences {
  return next.reviewJournal === undefined && saved
    ? { ...next, reviewJournal: saved }
    : next;
}
