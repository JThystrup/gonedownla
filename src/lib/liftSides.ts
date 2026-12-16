// The feed groups lifts by peak; these peaks are on the Alpine side
// (the Base to Base gondola has one entry per side).
const ALPINE_PEAKS = ["Scott/Lakeview Peak", "Sherwood Bowl", "Summit Peak"];

export type Side = "Palisades" | "Alpine";
export const SIDES: Side[] = ["Palisades", "Alpine"];

export function liftSide(area: string | null | undefined): Side {
  return area && ALPINE_PEAKS.includes(area) ? "Alpine" : "Palisades";
}
