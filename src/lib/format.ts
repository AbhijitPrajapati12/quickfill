/** "1 line" / "3 lines"; an empty value has 0 lines. */
export function lineCount(value: string): string {
  const n = value === "" ? 0 : value.split("\n").length;
  return n === 1 ? "1 line" : `${n} lines`;
}

/** "564935" → "564 935"; 7–8 digit codes split near the middle. */
export function groupDigits(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}
