import path from 'path';
import { BadRequestError } from '../utils/errors';

export const ALLOWED_FILE_TYPES: Record<string, { mimeTypes: string[]; inlineSafe: boolean }> = {
  '.pdf': { mimeTypes: ['application/pdf'], inlineSafe: true },
  '.docx': {
    mimeTypes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    inlineSafe: false
  },
  '.xlsx': {
    mimeTypes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    inlineSafe: false
  },
  '.txt': { mimeTypes: ['text/plain'], inlineSafe: true },
  '.png': { mimeTypes: ['image/png'], inlineSafe: true },
  '.jpg': { mimeTypes: ['image/jpeg'], inlineSafe: true },
  '.jpeg': { mimeTypes: ['image/jpeg'], inlineSafe: true }
};

export interface ValidatedFileInfo {
  extension: string;
  sanitizedOriginalName: string;
  canonicalMimeType: string;
  inlineSafe: boolean;
}

export function sanitizeFileName(rawName: string): string {
  const baseName = path.basename(rawName || 'document');
  const cleaned = baseName
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return 'document';
  }
  return cleaned.slice(0, 255);
}

function verifyMagicBytes(extension: string, buffer: Buffer): void {
  if (buffer.length === 0) {
    throw new BadRequestError('Uploaded file cannot be empty');
  }

  switch (extension) {
    case '.pdf': {
      const header = buffer.subarray(0, 5).toString('ascii');
      if (header !== '%PDF-') {
        throw new BadRequestError('File signature does not match PDF format');
      }
      break;
    }
    case '.png': {
      const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (buffer.length < 8 || !buffer.subarray(0, 8).equals(pngSig)) {
        throw new BadRequestError('File signature does not match PNG format');
      }
      break;
    }
    case '.jpg':
    case '.jpeg': {
      if (
        buffer.length < 3 ||
        buffer[0] !== 0xff ||
        buffer[1] !== 0xd8 ||
        buffer[2] !== 0xff
      ) {
        throw new BadRequestError('File signature does not match JPEG format');
      }
      break;
    }
    case '.docx':
    case '.xlsx': {
      const isZip =
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        (buffer[2] === 0x03 || buffer[2] === 0x05) &&
        (buffer[3] === 0x04 || buffer[3] === 0x06);
      if (!isZip) {
        throw new BadRequestError(`File signature does not match ${extension.toUpperCase()} archive format`);
      }
      break;
    }
    case '.txt': {
      if (buffer.includes(0x00)) {
        throw new BadRequestError('Text files cannot contain binary null bytes');
      }
      try {
        new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      } catch {
        throw new BadRequestError('Text file must be valid UTF-8 text');
      }
      break;
    }
    default:
      throw new BadRequestError('Unsupported file type');
  }
}

export function validateUploadedFile(file: Express.Multer.File): ValidatedFileInfo {
  const sanitizedOriginalName = sanitizeFileName(file.originalname);
  const extension = path.extname(sanitizedOriginalName).toLowerCase();
  const typeConfig = ALLOWED_FILE_TYPES[extension];

  if (!typeConfig) {
    throw new BadRequestError(
      'Unsupported file extension. Allowed types: PDF, DOCX, XLSX, TXT, PNG, JPG, JPEG'
    );
  }

  const normalizedMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
  const isOctetFallbackForOffice =
    (extension === '.docx' || extension === '.xlsx') &&
    normalizedMime === 'application/octet-stream';

  if (!typeConfig.mimeTypes.includes(normalizedMime) && !isOctetFallbackForOffice) {
    throw new BadRequestError(
      `Invalid MIME type "${normalizedMime}" for ${extension} file`
    );
  }

  verifyMagicBytes(extension, file.buffer);

  return {
    extension,
    sanitizedOriginalName,
    canonicalMimeType: typeConfig.mimeTypes[0],
    inlineSafe: typeConfig.inlineSafe
  };
}

export function isInlineSafeMimeType(mimeType: string): boolean {
  return ['application/pdf', 'text/plain', 'image/png', 'image/jpeg'].includes(mimeType);
}

export function buildContentDisposition(
  disposition: 'inline' | 'attachment',
  fileName: string
): string {
  const safeAscii = sanitizeFileName(fileName).replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  const encoded = encodeURIComponent(sanitizeFileName(fileName));
  return `${disposition}; filename="${safeAscii}"; filename*=UTF-8''${encoded}`;
}
