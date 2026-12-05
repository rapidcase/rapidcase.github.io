// The RapidCase mark ("Rapid port"): an enclosure seen from the front, with a
// lid, a USB-C slot and speed lines. Same artwork as design/logos/rapid-port.svg.

export function Logo({ height = 22 }: { height?: number }) {
  return (
    <svg viewBox="4 50 182 94" height={height} width={(height * 182) / 94} aria-hidden>
      <rect x="18" y="78" width="34" height="7" rx="3.5" fill="#5b8fd9" />
      <rect x="6" y="100" width="46" height="7" rx="3.5" fill="#5b8fd9" />
      <rect x="22" y="122" width="30" height="7" rx="3.5" fill="#5b8fd9" />
      <rect x="62" y="60" width="118" height="82" rx="12" fill="#2f6fde" />
      <rect x="58" y="52" width="126" height="18" rx="7" fill="#9cc0f2" />
      <rect x="98" y="98" width="46" height="16" rx="8" fill="#ffffff" />
    </svg>
  );
}
