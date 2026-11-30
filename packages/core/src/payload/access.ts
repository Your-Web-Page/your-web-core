/**
 * Shared Payload CMS access control helpers for collections and globals.
 */

import type { Access } from 'payload';

/** Grants access only when a user is authenticated on the request. */
export const isAuthenticated: Access = ({ req }) => Boolean(req.user);

/** Allows public read access while restricting writes to authenticated users. */
export const publicReadAdminWrite = {
  read: (): boolean => true,
  create: isAuthenticated,
  update: isAuthenticated,
  delete: isAuthenticated,
};

/** Restricts all read and write operations to authenticated users. */
export const adminOnly = {
  read: isAuthenticated,
  create: isAuthenticated,
  update: isAuthenticated,
  delete: isAuthenticated,
};
