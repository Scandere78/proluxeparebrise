/** Fond du téléphone : quatre courbes de pare-brise l'une devant l'autre, aux couleurs du garage. */
const GLASS = [
  "M-60 620C240 250 760 120 1660 330V1000H-60Z",
  "M-60 800C330 420 960 330 1660 560V1000H-60Z",
  "M-60 700C420 640 1000 560 1660 860V1000H-60Z",
  "M-60 960C480 700 1120 720 1660 940V1000H-60Z",
];

export function Wallpaper() {
  return (
    <svg aria-hidden viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" className="wallpaper">
      <rect width="1600" height="1000" fill="var(--glass-0)" />
      {GLASS.map((path, index) => (
        <path key={path} d={path} fill={`var(--glass-${index + 1})`} />
      ))}
    </svg>
  );
}
