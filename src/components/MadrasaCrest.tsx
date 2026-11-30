export function MadrasaCrest({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="11"
        y="11"
        width="42"
        height="42"
        rx="4"
        transform="rotate(45 32 32)"
        fill="#065F46"
        stroke="#B45309"
        strokeWidth="2"
      />
      <rect
        x="11"
        y="11"
        width="42"
        height="42"
        rx="4"
        fill="#065F46"
        stroke="#D97706"
        strokeWidth="1.75"
      />
      <circle cx="32" cy="32" r="18" fill="#064E3B" stroke="#F59E0B" strokeWidth="1.25" />
      <path
        d="M20 26.5C23.5 25 27.5 25.5 32 28C36.5 25.5 40.5 25 44 26.5V39.5C40.5 38 36.5 38.5 32 41C27.5 38.5 23.5 38 20 39.5V26.5Z"
        fill="#FEF3C7"
        stroke="#D97706"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M32 28V41" stroke="#B45309" strokeWidth="1.2" />
    </svg>
  );
}
