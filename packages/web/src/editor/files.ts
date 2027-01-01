/** A file name made from a title: letters, digits, - and _ only, at most 80 of them, and "form" when nothing is left (F-IMP-01 R3). */
export function fileNameFor(title: string, extension: string): string {
  const base = title
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
  return `${base === '' ? 'form' : base}${extension}`;
}

/** Hands a text to the browser as a download. The address is freed a little later, because some browsers read it after the click. */
export function download(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
