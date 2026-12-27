export function FoodDoodles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden opacity-[0.045] z-0"
    >
      <svg className="absolute top-12 left-8 h-28 w-28 text-slate-800 -rotate-12" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 55 C20 78, 80 78, 80 55 Z" />
        <path d="M15 55 H85" />
        <path d="M35 42 C35 32, 42 32, 42 24" />
        <path d="M50 40 C50 30, 57 30, 57 22" />
        <path d="M65 42 C65 32, 72 32, 72 24" />
      </svg>

      <svg className="absolute top-24 right-16 h-32 w-32 text-emerald-700 rotate-12" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M50 18 C72 18, 82 40, 68 64 C58 80, 42 80, 32 64 C18 40, 28 18, 50 18 Z" />
        <path d="M50 18 V82" />
        <path d="M50 42 L64 32" />
        <path d="M50 56 L36 46" />
      </svg>

      <svg className="absolute bottom-24 left-1/4 h-24 w-24 text-indigo-800 rotate-6" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="50" cy="50" r="30" />
        <circle cx="50" cy="50" r="18" strokeDasharray="4 4" />
        <path d="M20 20 L28 80" />
        <path d="M80 20 L72 80" />
      </svg>

      <svg className="absolute bottom-16 right-1/4 h-28 w-28 text-emerald-700 -rotate-6" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 65 Q50 20 78 65 Z" />
        <circle cx="50" cy="34" r="5" />
        <path d="M18 72 H82" />
      </svg>
    </div>
  );
}
