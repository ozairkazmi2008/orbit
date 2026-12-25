export function CircleEmblem({ size = 56, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="60" cy="60" r="54" stroke="#c9a255" strokeWidth="2.5" />
      <circle cx="60" cy="60" r="44" stroke="#c9a255" strokeWidth="1" strokeOpacity="0.6" />
      <circle cx="60" cy="60" r="18" stroke="#e0be76" strokeWidth="2" />
      <line x1="60" y1="6" x2="60" y2="42" stroke="#c9a255" strokeWidth="1.5" />
      <line x1="60" y1="78" x2="60" y2="114" stroke="#c9a255" strokeWidth="1.5" />
      <line x1="6" y1="60" x2="42" y2="60" stroke="#c9a255" strokeWidth="1.5" />
      <line x1="78" y1="60" x2="114" y2="60" stroke="#c9a255" strokeWidth="1.5" />
      <polygon points="60,46 69,60 60,74 51,60" fill="#c9a255" fillOpacity="0.85" />
      <circle cx="60" cy="60" r="3.5" fill="#0c0c0f" />
    </svg>
  );
}
