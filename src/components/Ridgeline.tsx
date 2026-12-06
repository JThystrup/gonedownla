// A generic layered mountain ridgeline for the hero background (original artwork)
export default function Ridgeline({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1440 320"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M0 210 L120 150 L210 185 L330 95 L420 150 L520 120 L640 40 L760 135 L850 105 L960 160 L1080 70 L1190 140 L1290 110 L1440 170 L1440 320 L0 320 Z"
        fill="#345f96"
        opacity="0.35"
      />
      <path
        d="M0 250 L90 215 L200 240 L300 180 L410 230 L540 170 L650 220 L760 190 L880 235 L990 175 L1110 225 L1230 195 L1340 230 L1440 205 L1440 320 L0 320 Z"
        fill="#4a78b3"
        opacity="0.45"
      />
      <path
        d="M640 40 L668 66 L652 62 L640 74 L628 60 L614 64 Z M1080 70 L1104 92 L1090 89 L1080 99 L1068 88 L1058 90 Z M330 95 L352 116 L338 113 L330 122 L320 112 L310 114 Z"
        fill="#ffffff"
        opacity="0.55"
      />
    </svg>
  );
}
