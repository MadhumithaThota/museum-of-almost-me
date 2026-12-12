function BrandMark({ compact = false }) {
  return (
    <span
      className={`brand-mark${compact ? ' brand-mark--compact' : ''}`}
      role={compact ? 'img' : undefined}
      aria-label={compact ? 'The Museum of Almost Me' : undefined}
    >
      <svg
        className="brand-mark__symbol"
        viewBox="0 0 52 28"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M26 14C20.8 8.6 16.7 3.5 10.4 4.2 4.9 4.8 2 9.2 2 14s3.2 9.2 8.4 9.8C17 24.5 21 19.4 26 14Zm0 0c5.2 5.4 9.3 10.5 15.6 9.8C47.1 23.2 50 18.8 50 14s-3.2-9.2-8.4-9.8C35 3.5 31 8.6 26 14Z"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle cx="26" cy="14" r="2" fill="currentColor" />
      </svg>
      {!compact && (
        <span className="brand-mark__name">
          The Museum
          <span>of Almost Me</span>
        </span>
      )}
    </span>
  )
}

export default BrandMark
