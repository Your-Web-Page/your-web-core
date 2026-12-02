/**
 * Payload CMS upload collection for files submitted through public forms,
 * with virus scanning enforced during validation.
 */

import { readFile } from 'node:fs/promises';
import { APIError, type CollectionConfig } from 'payload';
import { adminOnly } from '../access.js';
import {
  scanBuffer,
  VirusScanUnavailableError,
} from '../../lib/security/scan-file.js';

/** Collection storing form file uploads after virus-scan validation. */
export const FormUploads: CollectionConfig = {
  slug: 'form-uploads',
  labels: { singular: 'Form upload', plural: 'Form uploads' },
  admin: {
    group: 'Forms & Audience',
    useAsTitle: 'filename',
    defaultColumns: ['filename', 'mimeType', 'filesize', 'createdAt'],
  },
  access: adminOnly,
  hooks: {
    beforeValidate: [
      async ({ data, req }) => {
        const file = req.file;
        if (!file) return data;

        let content = file.data;
        if ((!content || content.length === 0) && file.tempFilePath) {
          try {
            content = await readFile(file.tempFilePath);
          } catch {
            throw new APIError(
              'The uploaded file could not be read for scanning. Please try again.',
              503,
            );
          }
        }

        if (!content?.length) {
          throw new APIError(
            'The uploaded file could not be scanned. Please try again.',
            503,
          );
        }

        try {
          const result = await scanBuffer(content);
          if (!result.clean) {
            throw new APIError(
              `The uploaded file did not pass the virus scan${result.signature ? ` (${result.signature})` : ''}.`,
              400,
            );
          }
        } catch (error) {
          if (error instanceof APIError) throw error;
          if (error instanceof VirusScanUnavailableError) {
            throw new APIError(
              'File scanning is temporarily unavailable. Please try again.',
              503,
            );
          }
          throw new APIError('The uploaded file could not be scanned. Please try again.', 503);
        }

        return data;
      },
    ],
  },
  upload: {
    // Public forms accept any file type, including video: images, video, PDFs
    // and embroidery formats. Deliberately no `mimeTypes` list, so a new format
    // an editor needs does not require a code change.
  },
  fields: [],
};
