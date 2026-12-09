/**
 * Counted labels in the UI's language: "1 step" / "2 steps". The i18n table
 * holds the plural under `key` ("{count} steps") and the singular under
 * `${key}One` ("1 step"); exactly one picks the singular. A table without a
 * singular (another locale, an older key) falls back to the plural form.
 * Pure: `t` is the i18n lookup, so it is tested without React.
 */
export function countLabel(t: (key: string) => string, key: string, count: number): string {
  const oneKey = `${key}One`;
  const one = count === 1 ? t(oneKey) : null;
  const template = one && one !== oneKey ? one : t(key);
  return template.replace("{count}", String(count));
}
