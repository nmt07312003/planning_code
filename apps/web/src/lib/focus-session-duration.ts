import { isZeroDuration, parseDuration } from "./parse-duration";

/** Preserve exact seconds while also accepting the familiar minutes or h:mm input. */
export function parseSessionDuration(text: string): number | null {
  const clock = text.trim().match(/^(\d{1,2}):([0-5]\d):([0-5]\d)$/);
  if (clock) {
    const seconds =
      Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
    return seconds <= 86400 ? seconds : null;
  }
  if (isZeroDuration(text)) return 0;
  const mins = parseDuration(text);
  return mins === null ? null : mins * 60;
}

export function currentRunSeconds(
  totalSeconds: number,
  accumulatedSeconds: number
) {
  return Math.max(0, totalSeconds - accumulatedSeconds);
}
