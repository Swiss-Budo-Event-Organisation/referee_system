/**
 * The mark of the SwissRef logo: the referee signals of ippon (vertical) and
 * waza-ari (horizontal) forming a Swiss cross. Its colours and size come from
 * the brand tokens, so it follows the theme; see docs/brand/README.md.
 * It is decorative: whatever it accompanies carries the name.
 */
export function BrandMark({ className = "" }: { className?: string }) {
    return (
        <svg className={`brand-mark ${className}`.trim()} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
            <rect className="brand-mark-ippon" x="42.5" y="4.5" width="15" height="91" rx="7.5" />
            <rect className="brand-mark-waza-ari" x="4.5" y="42.5" width="34.5" height="15" rx="7.5" />
            <rect className="brand-mark-waza-ari" x="61" y="42.5" width="34.5" height="15" rx="7.5" />
        </svg>
    );
}
