import type { SVGProps } from 'react';

export default function BeCoinIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.14" />
      <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M9.1 7.4h3.65c1.7 0 2.85.82 2.85 2.2 0 .93-.48 1.57-1.24 1.93 1.05.31 1.7 1.07 1.7 2.2 0 1.73-1.36 2.87-3.45 2.87H9.1V7.4Zm2.04 1.65v1.82h1.35c.72 0 1.08-.31 1.08-.91 0-.59-.4-.91-1.12-.91h-1.31Zm0 3.4v2.5h1.42c.92 0 1.4-.43 1.4-1.25 0-.83-.5-1.25-1.45-1.25h-1.37Z"
        fill="currentColor"
      />
      <path d="M10.55 5.55v1.8M13.25 5.55v1.8M10.55 16.55v1.9M13.25 16.55v1.9" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}
