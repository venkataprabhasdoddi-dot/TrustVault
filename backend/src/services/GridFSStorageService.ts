import crypto from 'crypto';
import mongoose from 'mongoose';
import { Readable } from 'stream';
import { getGridFsBucket } from '../config/db';
import { NotFoundError } from '../utils/errors';

type GridFSBucketReadStream = ReturnType<ReturnType<typeof getGridFsBucket>['openDownloadStream']>;

export interface GridFSUploadInput {
  buffer: Buffer;
  originalFileName: string;
  mimeType: string;
  ownerId: string;
  checksum: string;
}

export interface GridFSUploadResult {
  gridFsFileId: mongoose.Types.ObjectId;
  storageKey: string;
}

export class GridFSStorageService {
  static async uploadBuffer(input: GridFSUploadInput): Promise<GridFSUploadResult> {
    const bucket = getGridFsBucket();
    const storageKey = crypto.randomUUID();

    return new Promise<GridFSUploadResult>((resolve, reject) => {
      const uploadStream = bucket.openUploadStream(storageKey, {
        contentType: input.mimeType,
        metadata: {
          ownerId: input.ownerId,
          originalFileName: input.originalFileName,
          mimeType: input.mimeType,
          checksum: input.checksum,
          uploadedAt: new Date().toISOString()
        }
      });

      let settled = false;

      const fail = async (err: Error) => {
        if (settled) return;
        settled = true;
        try {
          if (uploadStream.id) {
            await bucket.delete(uploadStream.id as mongoose.Types.ObjectId).catch(() => undefined);
          }
        } finally {
          reject(err);
        }
      };

      uploadStream.on('error', (err) => {
        void fail(err);
      });

      uploadStream.on('finish', () => {
        if (settled) return;
        settled = true;
        resolve({
          gridFsFileId: uploadStream.id as mongoose.Types.ObjectId,
          storageKey
        });
      });

      const readable = Readable.from(input.buffer);
      readable.on('error', (err) => {
        void fail(err);
      });
      readable.pipe(uploadStream);
    });
  }

  static async openDownloadStream(gridFsFileId: mongoose.Types.ObjectId): Promise<GridFSBucketReadStream> {
    const bucket = getGridFsBucket();
    const files = await bucket.find({ _id: gridFsFileId }).limit(1).toArray();
    if (!files.length) {
      throw new NotFoundError('Stored file content not found in vault');
    }
    return bucket.openDownloadStream(gridFsFileId);
  }

  static async deleteFile(gridFsFileId: mongoose.Types.ObjectId): Promise<void> {
    const bucket = getGridFsBucket();
    const files = await bucket.find({ _id: gridFsFileId }).limit(1).toArray();
    if (!files.length) {
      return;
    }
    await bucket.delete(gridFsFileId);
  }

  static async verifyFileChecksum(
    gridFsFileId: mongoose.Types.ObjectId,
    expectedChecksum: string
  ): Promise<boolean> {
    const stream = await this.openDownloadStream(gridFsFileId);
    const hash = crypto.createHash('sha256');
    return new Promise<boolean>((resolve, reject) => {
      stream.on('data', (chunk: Buffer) => hash.update(chunk));
      stream.on('error', reject);
      stream.on('end', () => {
        resolve(hash.digest('hex') === expectedChecksum);
      });
    });
  }
}
