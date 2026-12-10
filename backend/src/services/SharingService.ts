import mongoose from 'mongoose';
import { runInOptionalTransaction } from '../config/db';
import { ShareModel, SharePermission } from '../models/Share';
import { UserModel } from '../models/User';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';
import { AuditService } from './AuditService';
import { PermissionService } from './PermissionService';

export class SharingService {
  static async shareDocument(input: {
    ownerId: string;
    documentId: string;
    recipientEmail: string;
    permission: SharePermission;
  }) {
    const authCtx = await PermissionService.authorizeDocumentAction(
      input.ownerId,
      input.documentId,
      'MANAGE'
    );

    const normalizedEmail = input.recipientEmail.trim().toLowerCase();
    const recipient = await UserModel.findOne({ email: normalizedEmail, isActive: true });
    if (!recipient) {
      throw new NotFoundError('Recipient account does not exist or is inactive');
    }

    if (recipient._id.toString() === input.ownerId) {
      throw new BadRequestError('You cannot share a document with yourself');
    }

    const existingActive = await ShareModel.findOne({
      documentId: authCtx.document._id,
      sharedWithUserId: recipient._id,
      status: 'ACTIVE'
    });

    if (existingActive) {
      throw new ConflictError('Document is already actively shared with this user');
    }

    const share = await runInOptionalTransaction(async (session) => {
      const sharePayload = {
        documentId: authCtx.document._id,
        ownerId: new mongoose.Types.ObjectId(input.ownerId),
        sharedWithUserId: recipient._id,
        permission: input.permission,
        status: 'ACTIVE' as const,
        revokedAt: null
      };

      const created = session
        ? await ShareModel.create([sharePayload], { session })
        : [await ShareModel.create(sharePayload)];
      const createdShare = created[0];

      await AuditService.logEvent({
        actorId: input.ownerId,
        action: 'SHARE',
        documentId: authCtx.document._id,
        targetUserId: recipient._id,
        metadata: {
          operation: 'SHARE_CREATED',
          shareId: createdShare._id.toString(),
          recipientEmail: recipient.email,
          permission: input.permission
        },
        session
      });

      return createdShare;
    });

    return {
      id: share._id.toString(),
      documentId: share.documentId.toString(),
      ownerId: share.ownerId.toString(),
      sharedWithUser: {
        id: recipient._id.toString(),
        name: recipient.name,
        email: recipient.email
      },
      permission: share.permission,
      status: share.status,
      createdAt: share.createdAt,
      revokedAt: share.revokedAt
    };
  }

  static async listDocumentShares(ownerId: string, documentId: string) {
    await PermissionService.authorizeDocumentAction(ownerId, documentId, 'MANAGE');

    const shares = await ShareModel.find({
      documentId: new mongoose.Types.ObjectId(documentId)
    })
      .sort({ createdAt: -1 })
      .populate('sharedWithUserId', 'name email');

    return shares.map((share) => {
      const recipient = share.sharedWithUserId as unknown as {
        _id: mongoose.Types.ObjectId;
        name: string;
        email: string;
      };
      return {
        id: share._id.toString(),
        documentId: share.documentId.toString(),
        sharedWithUser: {
          id: recipient._id.toString(),
          name: recipient.name,
          email: recipient.email
        },
        permission: share.permission,
        status: share.status,
        createdAt: share.createdAt,
        updatedAt: share.updatedAt,
        revokedAt: share.revokedAt
      };
    });
  }

  static async updateSharePermission(input: {
    ownerId: string;
    shareId: string;
    permission: SharePermission;
  }) {
    if (!mongoose.Types.ObjectId.isValid(input.shareId)) {
      throw new BadRequestError('Invalid share identifier');
    }

    const share = await ShareModel.findById(input.shareId);
    if (!share) {
      throw new NotFoundError('Share record not found');
    }

    await PermissionService.authorizeDocumentAction(
      input.ownerId,
      share.documentId.toString(),
      'MANAGE'
    );

    if (share.status !== 'ACTIVE') {
      throw new BadRequestError('Cannot update permission for a revoked share');
    }

    const previousPermission = share.permission;
    if (previousPermission === input.permission) {
      return {
        id: share._id.toString(),
        documentId: share.documentId.toString(),
        permission: share.permission,
        status: share.status,
        updatedAt: share.updatedAt
      };
    }

    await runInOptionalTransaction(async (session) => {
      share.permission = input.permission;
      if (session) {
        await share.save({ session });
      } else {
        await share.save();
      }

      await AuditService.logEvent({
        actorId: input.ownerId,
        action: 'SHARE',
        documentId: share.documentId,
        targetUserId: share.sharedWithUserId,
        metadata: {
          operation: 'PERMISSION_UPDATED',
          shareId: share._id.toString(),
          previousPermission,
          newPermission: input.permission
        },
        session
      });
    });

    return {
      id: share._id.toString(),
      documentId: share.documentId.toString(),
      permission: share.permission,
      status: share.status,
      updatedAt: share.updatedAt
    };
  }
}
