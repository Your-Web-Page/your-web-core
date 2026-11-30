/** SocialLinks interface. */
/** Module for social links (lib/site/social-links.ts). */
export interface SocialLinks {
  facebook: string;
  instagram: string;
  googleBusiness: string;
  yelp: string;
  linkedin: string;
  github: string;
  x: string;
}

/** Extract valid http(s) social profile links with display labels from CMS social settings. */
export function getSocialLinks(
  social?: Partial<{ [K in keyof SocialLinks]: string | null }> | null,
) {
  const platforms: { key: keyof SocialLinks; label: string }[] = [
    { key: 'facebook', label: 'Facebook' },
    { key: 'instagram', label: 'Instagram' },
    { key: 'googleBusiness', label: 'Google Business' },
    { key: 'yelp', label: 'Yelp' },
    { key: 'linkedin', label: 'LinkedIn' },
    { key: 'github', label: 'GitHub' },
    { key: 'x', label: 'X' },
  ];

  return platforms.flatMap(({ key, label }) => {
    const value = social?.[key]?.trim();
    if (!value) return [];
    try {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:'
        ? [{ key, label, href: url.href }]
        : [];
    } catch {
      return [];
    }
  });
}
