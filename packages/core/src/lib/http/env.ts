/**
 * Environment variable helpers for server-side configuration.
 */
/** Read a required environment variable, throwing if it is missing or blank. */
export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}
