/** Module for scan file (lib/security/scan-file.ts). */
import net from 'node:net';

const DEFAULT_PORT = 3310;
const SCAN_TIMEOUT_MS = 30_000;

/** VirusScanResult type. */
export type VirusScanResult =
  | { clean: true }
  | { clean: false; signature: string };

/** Error thrown when the ClamAV scanner is misconfigured, unreachable, or times out. */
export class VirusScanUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'VirusScanUnavailableError';
  }
}

/** getScannerConfig. */
function getScannerConfig(): { host: string; port: number } {
  const host = process.env.CLAMAV_HOST?.trim() || '127.0.0.1';
  const port = Number(process.env.CLAMAV_PORT || DEFAULT_PORT);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new VirusScanUnavailableError('CLAMAV_PORT is not a valid port.');
  }

  return { host, port };
}

/**
 * Scans a file buffer with ClamAV's clamd INSTREAM protocol.
 *
 * The form is fail-closed: if the scanner is not configured, unreachable, or
 * returns an unexpected response, the upload is rejected rather than stored.
 */
export async function scanBuffer(buffer: Buffer): Promise<VirusScanResult> {
  const { host, port } = getScannerConfig();

  return new Promise((resolve, reject) => {
    let settled = false;
    let response = '';
    const socket = net.createConnection({ host, port });

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      callback();
    };

    const parseResponse = () => {
      const text = response.replace(/\0/g, '').trim();
      if (/stream:\s*OK\s*$/i.test(text)) {
        finish(() => resolve({ clean: true }));
        return;
      }

      const found = text.match(/stream:\s*(.+?)\s+FOUND/i);
      if (found?.[1]) {
        finish(() => resolve({ clean: false, signature: found[1] }));
        return;
      }

      finish(() =>
        reject(
          new VirusScanUnavailableError(
            `Unexpected virus scanner response${text ? `: ${text.slice(0, 160)}` : '.'}`,
          ),
        ),
      );
    };

    const timer = setTimeout(() => {
      finish(() => reject(new VirusScanUnavailableError('Virus scanner timed out.')));
    }, SCAN_TIMEOUT_MS);

    socket.on('connect', () => {
      socket.setNoDelay(true);
      socket.write('zINSTREAM\0');

      const length = Buffer.alloc(4);
      length.writeUInt32BE(buffer.length, 0);
      socket.write(length);
      socket.write(buffer);
      socket.write(Buffer.alloc(4));
      socket.end();
    });

    socket.on('data', (chunk) => {
      response += chunk.toString('utf8');
      if (response.includes('\0')) parseResponse();
    });
    socket.on('end', parseResponse);
    socket.on('close', parseResponse);
    socket.on('error', (error) => {
      finish(() =>
        reject(
          new VirusScanUnavailableError('Virus scanner is unavailable.', { cause: error }),
        ),
      );
    });
  });
}
