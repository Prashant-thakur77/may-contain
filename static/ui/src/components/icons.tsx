// Small line icons. Allergen icons are our own simple drawings on a 24 px grid, stroked with currentColor.
import type { ReactNode, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number; title?: string };

function Svg({ size = 16, title, children, ...rest }: P & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export const CheckCircle = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12.5l2.7 2.7L16.2 9.5" />
  </Svg>
);
export const Check = (p: P) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);
export const Warning = (p: P) => (
  <Svg {...p}>
    <path d="M12 3.5l9.5 16.5h-19z" />
    <path d="M12 10v4.5M12 17.4v.1" />
  </Svg>
);
export const ErrorIcon = (p: P) => (
  <Svg {...p}>
    <path d="M8.2 3h7.6L21 8.2v7.6L15.8 21H8.2L3 15.8V8.2z" />
    <path d="M12 7.5v5.5M12 16.4v.1" />
  </Svg>
);
export const Info = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5M12 7.6v.1" />
  </Svg>
);
export const Hold = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M10 8.5v7M14 8.5v7" />
  </Svg>
);
export const External = (p: P) => (
  <Svg {...p}>
    <path d="M14 4h6v6M20 4l-8.5 8.5M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />
  </Svg>
);
export const ArrowRight = (p: P) => (
  <Svg {...p}>
    <path d="M4 12h15M13.5 6.5L19 12l-5.5 5.5" />
  </Svg>
);
export const Download = (p: P) => (
  <Svg {...p}>
    <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
  </Svg>
);
export const Phone = (p: P) => (
  <Svg {...p}>
    <rect x="7" y="2.5" width="10" height="19" rx="2" />
    <path d="M11 18.5h2" />
  </Svg>
);
export const Send = (p: P) => (
  <Svg {...p}>
    <path d="M20.5 3.5L3.5 10.5l7 3 3 7z" />
    <path d="M10.5 13.5l10-10" />
  </Svg>
);
export const Trash = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />
  </Svg>
);
export const Pencil = (p: P) => (
  <Svg {...p}>
    <path d="M15.5 4.5l4 4L8.5 19.5H4.5v-4z" />
  </Svg>
);
export const Refresh = (p: P) => (
  <Svg {...p}>
    <path d="M19.5 12a7.5 7.5 0 11-2.2-5.3M19.5 4.5v4h-4" />
  </Svg>
);
export const Circle = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" strokeDasharray="2.5 3" />
  </Svg>
);
export const Skip = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12h8" />
  </Svg>
);
export const Bolt = (p: P) => (
  <Svg {...p}>
    <path d="M13 2.5L5 13.5h6.5L10.5 21.5 19 10h-6.5z" />
  </Svg>
);

/** One line icon per allergen. Ids follow the rule table (packages/rules). */
export function AllergenIcon({ allergen, ...p }: P & { allergen: string }) {
  switch (allergen) {
    case 'milk': // a milk drop
      return (
        <Svg {...p}>
          <path d="M12 3.5c3 4 6 7.4 6 10.8a6 6 0 01-12 0c0-3.4 3-6.8 6-10.8z" />
          <path d="M9 14.5a3 3 0 002.5 2.9" />
        </Svg>
      );
    case 'egg':
      return (
        <Svg {...p}>
          <path d="M12 3c3.6 0 6.5 5.6 6.5 10.2A6.5 6.5 0 015.5 13.2C5.5 8.6 8.4 3 12 3z" />
        </Svg>
      );
    case 'wheat': // a wheat ear
      return (
        <Svg {...p}>
          <path d="M12 21V8" />
          <path d="M12 8c-2-1-2.5-3-2-5 2 .6 2.6 2.7 2 5zM12 8c2-1 2.5-3 2-5-2 .6-2.6 2.7-2 5z" />
          <path d="M12 12.5c-2.4-.3-3.8-2.2-3.8-4 2.2.1 3.6 1.8 3.8 4zM12 12.5c2.4-.3 3.8-2.2 3.8-4-2.2.1-3.6 1.8-3.8 4z" />
          <path d="M12 17c-2.4-.3-3.8-2.2-3.8-4 2.2.1 3.6 1.8 3.8 4zM12 17c2.4-.3 3.8-2.2 3.8-4-2.2.1-3.6 1.8-3.8 4z" />
        </Svg>
      );
    case 'gluten': // grain
      return (
        <Svg {...p}>
          <ellipse cx="8" cy="9" rx="2.3" ry="3.6" transform="rotate(-25 8 9)" />
          <ellipse cx="15.5" cy="8" rx="2.3" ry="3.6" transform="rotate(20 15.5 8)" />
          <ellipse cx="11.5" cy="16" rx="2.3" ry="3.6" />
        </Svg>
      );
    case 'fish':
      return (
        <Svg {...p}>
          <path d="M3 12c3-4.5 9.5-6 14 0-4.5 6-11 4.5-14 0z" />
          <path d="M17 12l4-3.5v7z" />
          <circle cx="7.5" cy="11.3" r=".6" fill="currentColor" />
        </Svg>
      );
    case 'crustacean':
    case 'shellfish': // shrimp
      return (
        <Svg {...p}>
          <path d="M18.5 7.5A7 7 0 0011 5a6.5 6.5 0 00-4.7 11c1.5 1.5 3.6 2.2 5.2 1.6" />
          <path d="M11.5 17.6c-.8 1.5-2.6 2.6-4.5 2.9M11.5 17.6c1.3.9 3.1 1.1 4.6.4" />
          <path d="M9 8.5c1 1.8 1.2 4.5.3 6.4M12.5 7.5c1 2 1 4.4 0 6.5" />
          <path d="M18.5 7.5l2.5-2.5M18.5 7.5l2 1.5" />
        </Svg>
      );
    case 'mollusc': // a shell
      return (
        <Svg {...p}>
          <path d="M12 20c-4.5 0-8-3.5-8-8 0-2 1-3.5 2-4.5L12 4l6 3.5c1 1 2 2.5 2 4.5 0 4.5-3.5 8-8 8z" />
          <path d="M12 20V6.5M12 20L7 9M12 20l5-11" />
        </Svg>
      );
    case 'tree_nut': // a hazelnut
      return (
        <Svg {...p}>
          <path d="M6 11c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" />
          <path d="M5.5 11h13c0 5-3 9-6.5 9s-6.5-4-6.5-9z" />
          <path d="M12 5.5V3" />
        </Svg>
      );
    case 'peanut': // a peanut shell: two lobes with a waist
      return (
        <Svg {...p}>
          <g transform="rotate(35 12 12)">
            <path d="M10 11.7A4 4 0 1 1 14 11.7A4.4 4.4 0 1 1 10 11.7Z" />
            <path d="M10.6 7.2l.01 0M13.2 8.6l.01 0M11 15l.01 0M13.4 16.6l.01 0" strokeWidth={2.2} />
          </g>
        </Svg>
      );
    case 'soy': // a soy pod
      return (
        <Svg {...p}>
          <path d="M4.5 17.5C6 9.5 11.5 5 19.5 4.5 19 12.5 14.5 18 6.5 19.5z" />
          <circle cx="9.5" cy="14.5" r="1.3" />
          <circle cx="12.5" cy="11.2" r="1.3" />
          <circle cx="15.5" cy="8" r="1.3" />
        </Svg>
      );
    case 'sesame': // seeds
      return (
        <Svg {...p}>
          <path d="M8 4.5c1.8 1.2 2 4 .3 5.6C6.6 9 6.3 6.2 8 4.5z" />
          <path d="M16 6c1.8 1.2 2 4 .3 5.6-1.7-1.1-2-3.9-.3-5.6z" />
          <path d="M10.5 13c1.8 1.2 2 4 .3 5.6-1.7-1.1-2-3.9-.3-5.6z" />
        </Svg>
      );
    case 'celery':
      return (
        <Svg {...p}>
          <path d="M9 21l1-10M12 21V11M15 21l-1-10" />
          <path d="M10 11c-3-.5-4.5-3-3.5-5.5 1.5.5 2.5 1.5 3 3M14 11c3-.5 4.5-3 3.5-5.5-1.5.5-2.5 1.5-3 3M12 11c-1.5-2-1.5-5 0-7.5 1.5 2.5 1.5 5.5 0 7.5z" />
        </Svg>
      );
    case 'mustard': // a mustard pot
      return (
        <Svg {...p}>
          <path d="M7 10h10l-1 10H8z" />
          <path d="M8.5 10V7.5h7V10M12 7.5V3.5" />
        </Svg>
      );
    case 'lupin': // a lupin flower spike
      return (
        <Svg {...p}>
          <path d="M12 21v-5" />
          <path d="M12 4a1.5 1.5 0 010 3 1.5 1.5 0 010-3zM9.5 7.5a1.7 1.7 0 012.5 2.2 1.7 1.7 0 01-2.5-2.2zM14.5 7.5a1.7 1.7 0 00-2.5 2.2 1.7 1.7 0 002.5-2.2zM9 11a2 2 0 013 2.5A2 2 0 019 11zM15 11a2 2 0 00-3 2.5A2 2 0 0015 11z" />
        </Svg>
      );
    case 'sulphite': // a wine glass
      return (
        <Svg {...p}>
          <path d="M7.5 3.5h9c0 4.5-1.5 7.5-4.5 7.5S7.5 8 7.5 3.5zM12 11v8.5M8.5 20.5h7" />
        </Svg>
      );
    default: // unknown: a question in a box
      return (
        <Svg {...p}>
          <rect x="4" y="4" width="16" height="16" rx="3" strokeDasharray="3 2.2" />
          <path d="M9.8 9.6a2.3 2.3 0 114 1.6c-.9.7-1.8 1.1-1.8 2.3M12 16.4v.1" />
        </Svg>
      );
  }
}
