/**
 * Original Agentra geometric brand mark — layered cobalt/indigo/teal prism nodes.
 */
export function BrandMark({
  size = 'md',
  tone = 'cobalt',
}: {
  size?: 'sm' | 'md' | 'lg'
  tone?: 'cobalt' | 'light' | 'dark' | 'accent'
}) {
  const box =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
        ? 'h-11 w-11 rounded-xl'
        : 'h-9 w-9 rounded-[10px]'

  const surface =
    tone === 'light'
      ? 'bg-surface border border-line text-accent shadow-xs'
      : tone === 'dark'
        ? 'bg-sidebar text-white ring-1 ring-white/15'
        : 'bg-gradient-to-br from-[#2563EB] via-[#3B5BDB] to-[#0D9488] text-white shadow-[0_4px_14px_-2px_rgba(37,99,235,0.42)] ring-1 ring-inset ring-white/20'

  const glyphSize = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-5 w-5' : 'h-4.5 w-4.5'

  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${box} ${surface}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" className={glyphSize}>
        <path
          d="M12 3L4.5 19.5h3.2L12 9.8l4.3 9.7h3.2L12 3z"
          fill="currentColor"
          fillOpacity="0.96"
        />
        <circle cx="12" cy="16.2" r="2.1" fill="#5EEAD4" />
      </svg>
    </span>
  )
}

