// The feed groups lifts by peak; these peaks are on the Alpine side
// (the Base to Base gondola has one entry per side).
const ALPINE_PEAKS = ["Scott/Lakeview Peak", "Sherwood Bowl", "Summit Peak"];

export type Side = "Palisades" | "Alpine";
export const SIDES: Side[] = ["Palisades", "Alpine"];

export function liftSide(area: string | null | undefined): Side {
  return area && ALPINE_PEAKS.includes(area) ? "Alpine" : "Palisades";
}

// The feed lists the Base to Base gondola once per side (849 to Alpine, 991 to
// Palisades) with the same status. Resort-wide totals count it once.
const GONDOLA_SECOND_ENTRY_ID = 991;

export function countsInResortTotals(liftId: number): boolean {
  return liftId !== GONDOLA_SECOND_ENTRY_ID;
}
