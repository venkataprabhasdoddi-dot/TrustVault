import mongoose from 'mongoose';
import { runInOptionalTransaction } from '../config/db';
import { ShareModel } from '../models/Share';
import { BadRequestError, NotFoundError } from '../utils/errors';
import { AuditService } from './AuditService';
import { PermissionService } from './PermissionService';

export class RevocationService {
  static async revokeShare(ownerId: string, shareId: string) {
    if (!mongoose.Types.ObjectId.isValid(shareId)) {
      throw new BadRequestError('Invalid share identifier');
    }

    const share = await ShareModel.findById(shareId);
    if (!share) {
      throw new NotFoundError('Share record not found');
    }

    await PermissionService.authorizeDocumentAction(
      ownerId,
      share.documentId.toString(),
      'MANAGE'
    );

    if (share.status === 'REVOKED') {
      throw new BadRequestError('Share access has already been revoked');
    }

    const revokedAt = new Date();
    await runInOptionalTransaction(async (session) => {
      share.status = 'REVOKED';
      share.revokedAt = revokedAt;
      if (session) {
        await share.save({ session });
      } else {
        await share.save();
      }

      await AuditService.logEvent({
        actorId: ownerId,
        action: 'REVOKE',
        documentId: share.documentId,
        targetUserId: share.sharedWithUserId,
        metadata: {
          shareId: share._id.toString(),
          revokedPermission: share.permission
        },
        session
      });
    });

    return {
      id: share._id.toString(),
      documentId: share.documentId.toString(),
      status: share.status,
      revokedAt: share.revokedAt
    };
  }
}
