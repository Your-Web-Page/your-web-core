/** Module for users (payload/collections/Users.ts). */
import type { CollectionConfig } from 'payload';

/** Users. */
export const Users: CollectionConfig = {
  slug: 'users',
  auth: { useAPIKey: true },
  admin: {
    group: 'System',
    useAsTitle: 'name',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      label: 'Full Name',
    },
  ],
};
