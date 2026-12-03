/** The LinkedIn API version used by every versioned REST request. */
export function linkedinVersion(): string {
  return process.env.LINKEDIN_VERSION?.trim() || '202611';
}