import { type ComponentProps } from 'react';
import type { checks } from '../lib/navigation';

export type ToolKey = (typeof checks)[number]['key'];

const wash = '#dceaff';
const blue = '#205ade';

const drawings = {
  qrshield: (
    <>
      <path d="M4 14V7a3 3 0 0 1 3-3h7m20 0h7a3 3 0 0 1 3 3v7m0 20v7a3 3 0 0 1-3 3h-7m-20 0H7a3 3 0 0 1-3-3v-7" />
      <g stroke={blue} fill={wash}>
        <rect x="10.5" y="10.5" width="10" height="10" rx="1.4" />
        <rect x="27.5" y="10.5" width="10" height="10" rx="1.4" />
        <rect x="10.5" y="27.5" width="10" height="10" rx="1.4" />
        <path d="M27.5 37.5v-10h4m6 0v4m-5 1v5h5" fill="none" />
      </g>
    </>
  ),
  spam: (
    <>
      <rect x="3.5" y="9" width="39" height="28.5" rx="4" fill={wash} />
      <path d="m6 12 14 11a5 5 0 0 0 6 0l14-11" fill="white" />
      <path d="M6 35.5 18.5 23M28 23l12 12" />
      <circle cx="36" cy="33.5" r="10.5" fill="white" stroke="white" strokeWidth="5" />
      <g stroke={blue}>
        <circle cx="35.5" cy="33" r="4.1" />
        <path d="M39.6 29.2v5.6c0 3.4 5.4 2.2 5.4-2.1a9.5 9.5 0 1 0-4.9 8.6" />
      </g>
    </>
  ),
  deepfake: (
    <>
      <path d="M4 15V8a4 4 0 0 1 4-4h7m18 0h7a4 4 0 0 1 4 4v7m0 18v7a4 4 0 0 1-4 4h-7m-18 0H8a4 4 0 0 1-4-4v-7" />
      <path d="M12 20c0-7 5-11 12-11s12 4 12 11v5c0 7-7 14-12 14s-12-7-12-14Z" fill={wash} stroke={blue} />
      <path d="M18.5 20v2m11-2v2M24 21v5h-2m-2 4q4 3.2 8 0" />
      <path d="M24 6v36" stroke={blue} strokeDasharray="1 4" />
    </>
  ),
  app: (
    <>
      <rect x="8" y="3" width="26" height="42" rx="4" fill={wash} />
      <path d="M17.5 8h7M19 40h4" />
      <path d="M34 17 45 21v6c0 6-5 11-11 14-6-3-11-8-11-14v-6Z" fill="white" stroke="white" strokeWidth="5" />
      <path d="M34 17 45 21v6c0 6-5 11-11 14-6-3-11-8-11-14v-6Z" fill="white" stroke={blue} />
      <path d="m29.5 28 3.3 3.5L39 25" stroke={blue} strokeWidth="2.6" />
    </>
  ),
} satisfies Record<ToolKey, React.ReactNode>;

export default function ToolSymbol({ tool, ...props }: { tool: ToolKey } & ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {drawings[tool]}
    </svg>
  );
}
