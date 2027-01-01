import { useId, type ReactNode } from 'react';
import { encode } from 'uqr';

const QUIET = 4;
const ALT = 'QR code of the link to this form';

/** The dark modules as one path: a run of dark modules in a row is one rectangle. */
function pathOf(rows: readonly (readonly boolean[])[]): string {
  const parts: string[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x++;
        continue;
      }
      let end = x;
      while (row[end]) end++;
      parts.push(`M${x + QUIET} ${y + QUIET}h${end - x}v1h-${end - x}z`);
      x = end;
    }
  });
  return parts.join('');
}

/**
 * A QR code of a text, drawn as SVG elements (D-27): one path, a quiet zone of 4 modules, a title as its text alternative.
 * No innerHTML, no style attribute, no image file, so the page policy needs no exception.
 */
export function QrCode(props: { text: string }): ReactNode {
  const titleId = useId();
  let code: ReturnType<typeof encode>;
  try {
    code = encode(props.text);
  } catch {
    return <p className="muted">The link is too long for a QR code.</p>;
  }
  const size = code.size + QUIET * 2;
  return (
    <svg className="qr" role="img" aria-labelledby={titleId} viewBox={`0 0 ${size} ${size}`} xmlns="http://www.w3.org/2000/svg" shapeRendering="crispEdges">
      <title id={titleId}>{ALT}</title>
      <rect width={size} height={size} fill="#ffffff" />
      <path d={pathOf(code.data)} fill="#000000" />
    </svg>
  );
}
