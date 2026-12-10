import mongoose from 'mongoose';
import { runInOptionalTransaction } from '../config/db';
import { IVaultDocument, VaultDocumentModel } from '../models/Document';
import { ShareModel } from '../models/Share';
import { sha256Buffer } from '../utils/crypto';
import { validateUploadedFile } from '../utils/fileValidation';
import { AuditService } from './AuditService';
import { GridFSStorageService } from './GridFSStorageService';
import { PermissionService } from './PermissionService';

export interface SafeDocumentDto {
  id: string;
  ownerId: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  checksum: string;
  createdAt: Date;
  updatedAt: Date;
  activeShareCount?: number;
}

export function toSafeDocumentDto(doc: IVaultDocument, activeShareCount?: number): SafeDocumentDto {
  return {
    id: doc._id.toString(),
    ownerId: doc.ownerId.toString(),
    originalFileName: doc.originalFileName,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    checksum: doc.checksum,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    ...(activeShareCount !== undefined ? { activeShareCount } : {})
  };
}

export class DocumentService {
  static async uploadDocument(ownerId: string, file: Express.Multer.File): Promise<SafeDocumentDto> {
    const validated = validateUploadedFile(file);
    const checksum = sha256Buffer(file.buffer);

    const { gridFsFileId } = await GridFSStorageService.uploadBuffer({
      buffer: file.buffer,
      originalFileName: validated.sanitizedOriginalName,
      mimeType: validated.canonicalMimeType,
      ownerId,
      checksum
    });

    try {
      const createdDoc = await runInOptionalTransaction(async (session) => {
        const docPayload = {
          ownerId: new mongoose.Types.ObjectId(ownerId),
          gridFsFileId,
          originalFileName: validated.sanitizedOriginalName,
          mimeType: validated.canonicalMimeType,
          fileSize: file.buffer.length,
          checksum,
          deletedAt: null
        };

        const docs = session
          ? await VaultDocumentModel.create([docPayload], { session })
          : [await VaultDocumentModel.create(docPayload)];
        const doc = docs[0];

        await AuditService.logEvent({
          actorId: ownerId,
          action: 'UPLOAD',
          documentId: doc._id,
          targetUserId: null,
          metadata: {
            originalFileName: doc.originalFileName,
            mimeType: doc.mimeType,
            fileSize: doc.fileSize,
            checksum: doc.checksum
          },
          session
        });

        return doc;
      });

      return toSafeDocumentDto(createdDoc, 0);
    } catch (err) {
      await GridFSStorageService.deleteFile(gridFsFileId).catch(() => undefined);
      throw err;
    }
  }

  static async listOwnedDocuments(ownerId: string): Promise<SafeDocumentDto[]> {
    const ownerObjectId = new mongoose.Types.ObjectId(ownerId);
    const docs = await VaultDocumentModel.find({
      ownerId: ownerObjectId,
      deletedAt: null
    }).sort({ createdAt: -1 });

    const shareCounts = await ShareModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      {
        $match: {
          ownerId: ownerObjectId,
          status: 'ACTIVE'
        }
      },
      {
        $group: {
          _id: '$documentId',
          count: { $sum: 1 }
        }
      }
    ]);

    const countMap = new Map(shareCounts.map((item) => [item._id.toString(), item.count]));
    return docs.map((doc) => toSafeDocumentDto(doc, countMap.get(doc._id.toString()) ?? 0));
  }

  static async listSharedWithMe(userId: string) {
    const shares = await ShareModel.find({
      sharedWithUserId: new mongoose.Types.ObjectId(userId),
      status: 'ACTIVE'
    })
      .sort({ createdAt: -1 })
      .populate({
        path: 'documentId',
        match: { deletedAt: null }
      })
      .populate('ownerId', 'name email');

    return shares
      .filter((share) => Boolean(share.documentId))
      .map((share) => {
        const doc = share.documentId as unknown as IVaultDocument;
        const owner = share.ownerId as unknown as { _id: mongoose.Types.ObjectId; name: string; email: string };
        return {
          shareId: share._id.toString(),
          permission: share.permission,
          sharedAt: share.createdAt,
          document: toSafeDocumentDto(doc),
          owner: {
            id: owner._id.toString(),
            name: owner.name,
            email: owner.email
          }
        };
      });
  }

  static async getDocumentDetails(userId: string, documentId: string) {
    const authCtx = await PermissionService.authorizeDocumentAction(userId, documentId, 'VIEW');
    return {
      document: toSafeDocumentDto(authCtx.document),
      effectivePermission: authCtx.effectivePermission,
      isOwner: authCtx.isOwner
    };
  }

  static async streamDocumentForView(userId: string, documentId: string) {
    const authCtx = await PermissionService.authorizeDocumentAction(userId, documentId, 'VIEW');
    const stream = await GridFSStorageService.openDownloadStream(authCtx.document.gridFsFileId);

    await AuditService.logEvent({
      actorId: userId,
      action: 'VIEW',
      documentId: authCtx.document._id,
      targetUserId: null,
      metadata: {
        originalFileName: authCtx.document.originalFileName,
        permissionUsed: authCtx.effectivePermission
      }
    });

    return {
      document: authCtx.document,
      stream,
      effectivePermission: authCtx.effectivePermission
    };
  }

  static async streamDocumentForDownload(userId: string, documentId: string) {
    const authCtx = await PermissionService.authorizeDocumentAction(userId, documentId, 'DOWNLOAD');
    const stream = await GridFSStorageService.openDownloadStream(authCtx.document.gridFsFileId);

    await AuditService.logEvent({
      actorId: userId,
      action: 'DOWNLOAD',
      documentId: authCtx.document._id,
      targetUserId: null,
      metadata: {
        originalFileName: authCtx.document.originalFileName,
        permissionUsed: authCtx.effectivePermission
      }
    });

    return {
      document: authCtx.document,
      stream,
      effectivePermission: authCtx.effectivePermission
    };
  }

  static async deleteDocument(ownerId: string, documentId: string): Promise<void> {
    const authCtx = await PermissionService.authorizeDocumentAction(ownerId, documentId, 'MANAGE');
    const now = new Date();

    await runInOptionalTransaction(async (session) => {
      const updateDocQuery = VaultDocumentModel.updateOne(
        { _id: authCtx.document._id, ownerId: new mongoose.Types.ObjectId(ownerId), deletedAt: null },
        { $set: { deletedAt: now } }
      );
      if (session) updateDocQuery.session(session);
      await updateDocQuery.exec();

      const revokeSharesQuery = ShareModel.updateMany(
        { documentId: authCtx.document._id, status: 'ACTIVE' },
        { $set: { status: 'REVOKED', revokedAt: now } }
      );
      if (session) revokeSharesQuery.session(session);
      await revokeSharesQuery.exec();

      await AuditService.logEvent({
        actorId: ownerId,
        action: 'DELETE',
        documentId: authCtx.document._id,
        targetUserId: null,
        metadata: {
          originalFileName: authCtx.document.originalFileName
        },
        session
      });
    });

    await GridFSStorageService.deleteFile(authCtx.document.gridFsFileId);
  }
}
