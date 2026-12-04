/** Stable accents shared by the weekly calendar and task board. */
export const PLANNER_COLORS = [
  "#8B7CF8",
  "#22B8A5",
  "#EA91B1",
  "#E7AD46",
  "#5B9CE6",
  "#B58ADE",
  "#E78F68",
];

export function plannerColor(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++)
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return PLANNER_COLORS[hash % PLANNER_COLORS.length]!;
}
