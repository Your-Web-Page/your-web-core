/** Core implementation for api/socials/instagram-image. Mounted by the site's thin Next route binding. */
/**
 * Public image proxy that converts a Payload media asset into an Instagram-compliant
 * JPEG (auto-oriented, bounded to 1440px, and padded if outside Instagram's 4:5..1.91:1
 * aspect ratio range) so non-JPEG uploads such as PNG or WebP publish cleanly.
 */
import { getPayloadClient } from '../../cms/client.js';
import sharp from 'sharp';
import { getServerSideURL } from '../../http/get-url.js';

const FETCH_TIMEOUT_MS = 20_000;
const MIN_ASPECT = 0.8;
const MAX_ASPECT = 1.91;
const MAX_WIDTH = 1440;

/**
 * Convert an arbitrary image buffer into an Instagram-compliant JPEG buffer.
 * @param input - Raw image bytes fetched from media storage.
 */
export async function toInstagramJpeg(input: Uint8Array | Buffer): Promise<Buffer> {
  const basePipeline = sharp(input).rotate();
  const meta = await basePipeline.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  let pipeline = sharp(input).rotate();

  if (width > 0 && height > 0) {
    const ratio = width / height;
    if (ratio < MIN_ASPECT) {
      const targetWidth = Math.ceil(height * MIN_ASPECT);
      const padX = Math.max(0, targetWidth - width);
      const left = Math.floor(padX / 2);
      const right = padX - left;
      pipeline = pipeline.extend({
        top: 0,
        bottom: 0,
        left,
        right,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      });
    } else if (ratio > MAX_ASPECT) {
      const targetHeight = Math.ceil(width / MAX_ASPECT);
      const padY = Math.max(0, targetHeight - height);
      const top = Math.floor(padY / 2);
      const bottom = padY - top;
      pipeline = pipeline.extend({
        top,
        bottom,
        left: 0,
        right: 0,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      });
    }
  }

  return pipeline
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** GET /api/socials/instagram-image?id=<mediaId> */
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id')?.trim();

  if (!id) {
    return Response.json({ message: 'Missing media id.' }, { status: 400 });
  }

  const payload = await getPayloadClient();
  const media = await payload
    .findByID({
      collection: 'media',
      id,
      depth: 0,
      overrideAccess: true,
    })
    .catch(() => null);

  if (!media || typeof media.url !== 'string' || !media.url) {
    return Response.json({ message: 'Media not found.' }, { status: 404 });
  }

  const base = getServerSideURL();
  const sourceUrl = /^https?:\/\//i.test(media.url)
    ? media.url
    : `${base.replace(/\/+$/, '')}/${media.url.replace(/^\/+/, '')}`;

  const upstream = await fetch(sourceUrl, {
    cache: 'no-store',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  }).catch(() => null);

  if (!upstream || !upstream.ok) {
    return Response.json({ message: 'Could not load source image.' }, { status: 502 });
  }

  const bytes = Buffer.from(await upstream.arrayBuffer());
  const jpeg = await toInstagramJpeg(bytes);

  return new Response(new Uint8Array(jpeg), {
    status: 200,
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
