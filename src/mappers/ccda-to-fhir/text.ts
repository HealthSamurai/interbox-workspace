const WHITESPACE = new Set([0x20, 0x1680, 0x2028, 0x2029, 0x205f, 0x3000]);

/** White space as the source converter counted it: the Unicode separators but not the no-break spaces, and the control characters that separate. */
export function isWhitespace(code: number): boolean {
  if ((code >= 0x09 && code <= 0x0d) || (code >= 0x1c && code <= 0x1f)) return true;
  if (code >= 0x2000 && code <= 0x200a) return code !== 0x2007;
  return WHITESPACE.has(code);
}

export function isBlank(text: string): boolean {
  for (let i = 0; i < text.length; i++) if (!isWhitespace(text.charCodeAt(i))) return false;
  return true;
}

export function trimmed(text: string): string {
  let from = 0;
  let to = text.length;
  while (from < to && isWhitespace(text.charCodeAt(from))) from++;
  while (to > from && isWhitespace(text.charCodeAt(to - 1))) to--;
  return text.slice(from, to);
}
