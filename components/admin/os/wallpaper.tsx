import { useId } from "react";

/** Fond du bureau et du téléphone : quatre courbes de pare-brise l'une devant l'autre. */
const GLASS = [
  { path: "M-60 620C240 250 760 120 1660 330V1000H-60Z", from: "#b9c9c6", to: "#7d9a96" },
  { path: "M-60 800C330 420 960 330 1660 560V1000H-60Z", from: "#8fada7", to: "#4b706b" },
  { path: "M-60 700C420 640 1000 560 1660 860V1000H-60Z", from: "#5f8a82", to: "#23504a" },
  { path: "M-60 960C480 700 1120 720 1660 940V1000H-60Z", from: "#2f655d", to: "#123934" },
];

export function Wallpaper() {
  const id = useId();
  return (
    <svg aria-hidden viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" className="wallpaper">
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0.300" y2="1">
          <stop offset="0" stopColor="#8d9fa1" />
          <stop offset="0.600" stopColor="#d5ddd8" />
        </linearGradient>
        {GLASS.map(({ path, from, to }, index) => (
          <linearGradient key={path} id={`${id}${index}`} x1="0" y1="0" x2="0.250" y2="1">
            <stop offset="0" stopColor={from} />
            <stop offset="0.800" stopColor={to} />
          </linearGradient>
        ))}
      </defs>
      <rect width="1600" height="1000" fill={`url(#${id}s)`} />
      {GLASS.map(({ path }, index) => (
        <path key={path} d={path} fill={`url(#${id}${index})`} />
      ))}
    </svg>
  );
}
