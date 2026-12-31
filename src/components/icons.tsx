import type { ReactNode, SVGProps } from "react";
import type { GlyphKey } from "@/lib/types";

export type IconName =
  | "search"
  | "plus"
  | "minus"
  | "close"
  | "trash"
  | "wifi"
  | "wifi-off"
  | "tray"
  | "owner"
  | "receipt"
  | "print"
  | "download"
  | "check"
  | "chevron-down"
  | "chevron-left"
  | "arrow-right"
  | "edit"
  | "lock"
  | "qr"
  | "cash"
  | "clock"
  | "alert"
  | "refresh"
  | "power"
  | "user"
  | "grid"
  | "backspace"
  | "home"
  | "menu"
  | "logout"
  | "branch"
  | "chart"
  | "settings"
  | "tag"
  | "box"
  | "phone"
  | "mail"
  | "chat"
  | "shield"
  | "bolt"
  | "cloud"
  | "spark";

const PATHS: Record<IconName, ReactNode> = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M16.5 16.5 21 21" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  trash: (
    <>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  wifi: (
    <>
      <path d="M2.5 9a15 15 0 0 1 19 0M5.5 12.5a10.5 10.5 0 0 1 13 0M8.8 16a5.5 5.5 0 0 1 6.4 0" />
      <circle cx="12" cy="19.4" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  "wifi-off": (
    <>
      <path d="M3 3l18 18M8.6 8.7A15 15 0 0 1 21.5 9M5.5 12.5a10.5 10.5 0 0 1 4.3-2.6M14.7 10.4a10.5 10.5 0 0 1 3.8 2.1M8.8 16a5.5 5.5 0 0 1 6.4 0" />
      <circle cx="12" cy="19.4" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  tray: (
    <>
      <path d="M4 5h16v10H4zM4 15l2.5 4h11L20 15" />
      <path d="M9.5 9h5" />
    </>
  ),
  owner: (
    <>
      <path d="M4 9.5 6 4h12l2 5.5M5 9.5V20h14V9.5M9.5 20v-6h5v6" />
      <path d="M4 9.5c0 1.4 1.1 2.5 2.6 2.5s2.7-1.1 2.7-2.5c0 1.4 1.2 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1.2 2.5 2.7 2.5S20 10.9 20 9.5" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </>
  ),
  print: (
    <>
      <path d="M7 9V4h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
      <path d="M7 14h10v7H7z" />
    </>
  ),
  download: <path d="M12 4v11M7.5 11l4.5 4.5L16.5 11M5 20h14" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  "chevron-down": <path d="M6 9l6 6 6-6" />,
  "chevron-left": <path d="M15 6l-6 6 6 6" />,
  "arrow-right": <path d="M5 12h14M13 6l6 6-6 6" />,
  edit: (
    <>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  qr: (
    <>
      <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" />
      <path d="M14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z" />
    </>
  ),
  cash: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M6 9.5v.01M18 14.5v.01" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </>
  ),
  alert: <path d="M12 4l9 16H3zM12 10v4M12 17.2v.1" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" />
    </>
  ),
  power: <path d="M12 3v9M6.3 7.3a8 8 0 1 0 11.4 0" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  grid: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  backspace: (
    <>
      <path d="M9 5h11v14H9l-5-7z" />
      <path d="M12.5 9.5l5 5M17.5 9.5l-5 5" />
    </>
  ),
  home: (
    <>
      <path d="M4 11.5 12 4l8 7.5" />
      <path d="M6 10.5V20h12v-9.5M10 20v-5h4v5" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  logout: (
    <>
      <path d="M10 4H5v16h5" />
      <path d="M9 12h11M16 8l4 4-4 4" />
    </>
  ),
  branch: (
    <>
      <path d="M6 4v16M6 8h7a4 4 0 0 1 4 4v8" />
      <circle cx="6" cy="4" r="1.6" />
      <circle cx="17" cy="20" r="1.6" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M7 20v-6M12 20V8M17 20v-9" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.5M12 18.5V21M4.2 7.5l2.2 1.2M17.6 15.3l2.2 1.2M4.2 16.5l2.2-1.2M17.6 8.7l2.2-1.2" />
    </>
  ),
  tag: (
    <>
      <path d="M4 4h7l9 9-7 7-9-9z" />
      <circle cx="8.5" cy="8.5" r="1.2" />
    </>
  ),
  box: (
    <>
      <path d="M4 8l8-4 8 4v8l-8 4-8-4z" />
      <path d="M4 8l8 4 8-4M12 12v8" />
    </>
  ),
  phone: (
    <path d="M6 3h3l1.5 4.5-2 1.5a12 12 0 0 0 6.5 6.5l1.5-2L21 15v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4 5.2 2 2 0 0 1 6 3z" />
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M4 7l8 6 8-6" />
    </>
  ),
  chat: (
    <path d="M4 5h16v11H10l-5 4v-4H4z" />
  ),
  shield: (
    <>
      <path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </>
  ),
  bolt: <path d="M13 3L5 13h6l-1 8 8-10h-6z" />,
  cloud: (
    <path d="M7 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.5 1.5A3.5 3.5 0 0 1 17.5 18z" />
  ),
  spark: (
    <>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      <path d="M18.5 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
    </>
  ),
};

export function Icon({
  name,
  className = "size-5",
  ...rest
}: { name: IconName } & Omit<SVGProps<SVGSVGElement>, "name">) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}

const GLYPHS: Record<GlyphKey, ReactNode> = {
  sack: (
    <>
      <path d="M10 9h12l2 17H8L10 9z" />
      <path d="M11 9c1-3 3-5 5-5s5 2 6 5M12 20c2.5 2 6.5 2 9 0M13 15h6" />
    </>
  ),
  potato: (
    <>
      <path d="M8 19c-3-4-2-9 3-11 3-1 5-3 8-1 4 2 5 7 3 11-2 4-7 5-11 4-2-.5-3-1.5-4-3z" />
      <path d="M12 13h.01M17 11h.01M19 17h.01M13 19h.01" />
    </>
  ),
  beans: (
    <>
      <ellipse cx="11" cy="11" rx="5" ry="3.4" transform="rotate(-28 11 11)" />
      <ellipse cx="21" cy="13" rx="5" ry="3.4" transform="rotate(26 21 13)" />
      <ellipse cx="15" cy="22" rx="5" ry="3.4" transform="rotate(-8 15 22)" />
    </>
  ),
  bag: (
    <>
      <path d="M10 6h12l1.5 20h-15L10 6zM12 6V4h8v2" />
      <rect x="12.5" y="13" width="7" height="6" rx="1" />
    </>
  ),
  bottle: (
    <>
      <path d="M13 3h6v4l2 4v17H11V11l2-4z" />
      <path d="M13 17h6M13 21h6" />
    </>
  ),
  cube: (
    <>
      <path d="M16 4l10 5.5v13L16 28 6 22.5v-13zM6 9.5 16 15l10-5.5M16 15v13" />
    </>
  ),
  tomato: (
    <>
      <path d="M16 10c6 0 10 4 10 9s-4 9-10 9-10-4-10-9 4-9 10-9z" />
      <path d="M16 10l-3-5M16 10l4-4M16 10l-1-5" />
    </>
  ),
  onion: (
    <>
      <path d="M16 8c1 3 8 5 8 12 0 5-4 8-8 8s-8-3-8-8c0-7 7-9 8-12z" />
      <path d="M16 4v4M12.5 13c-2 3-3 6-2 9M19.5 13c2 3 3 6 2 9" />
    </>
  ),
  banana: (
    <>
      <path d="M5 25c9 0 18-7 21-17-1 11-9 21-21 21z" />
      <path d="M26 8l3-4M5 25l-2 3" />
    </>
  ),
  eggs: (
    <>
      <ellipse cx="12" cy="12" rx="4" ry="5.5" />
      <ellipse cx="21" cy="11" rx="4" ry="5.5" />
      <path d="M4 17h24v9H4zM8 21.5h16" />
    </>
  ),
  milk: (
    <>
      <path d="M11 12l3-8h7l3 8v16H11zM14 4l3 8h7M15 18h6" />
    </>
  ),
  soap: (
    <>
      <rect x="5" y="14" width="20" height="12" rx="4" />
      <circle cx="11" cy="8" r="3" />
      <circle cx="22" cy="6" r="2" />
    </>
  ),
  roll: (
    <>
      <path d="M7 10v14c0 3 4 4.5 9 4.5s9-1.5 9-4.5V10" />
      <ellipse cx="16" cy="10" rx="9" ry="4" />
      <path d="M12 17h8" />
    </>
  ),
  candle: (
    <>
      <rect x="11" y="13" width="10" height="15" rx="2" />
      <path d="M16 9c-2-2-1-4 0-6 2 2 3 4 0 6zM16 9v4M8 28h16" />
    </>
  ),
};

export function ProductGlyph({
  glyph,
  className = "size-8",
}: {
  glyph: GlyphKey;
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {GLYPHS[glyph]}
    </svg>
  );
}
