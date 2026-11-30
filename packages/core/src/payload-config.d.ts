declare module '@payload-config' {
  import type { SanitizedConfig } from 'payload';

  const config: SanitizedConfig | Promise<SanitizedConfig>;
  export default config;
}
