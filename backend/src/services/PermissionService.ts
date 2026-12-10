import mongoose from 'mongoose';
import { IVaultDocument, VaultDocumentModel } from '../models/Document';
import { IShare, ShareModel } from '../models/Share';
import { UserModel } from '../models/User';
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from '../utils/errors';

export type DocumentAction = 'VIEW' | 'DOWNLOAD' | 'MANAGE' | 'AUDIT';

export interface AuthorizedDocumentContext {
  document: IVaultDocument;
  isOwner: boolean;
  share: IShare | null;
  effectivePermission: 'OWNER' | 'VIEW' | 'DOWNLOAD';
}

export class PermissionService {
  static async authorizeDocumentAction(
    userId: string,
    documentId: string,
    action: DocumentAction
  ): Promise<AuthorizedDocumentContext> {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new UnauthorizedError('Invalid user identity');
    }

    if (!mongoose.Types.ObjectId.isValid(documentId)) {
      throw new BadRequestError('Invalid document identifier');
    }

    const user = await UserModel.findById(userId).lean();
    if (!user || !user.isActive) {
      throw new UnauthorizedError('User account is inactive or unavailable');
    }

    const document = await VaultDocumentModel.findOne({
      _id: new mongoose.Types.ObjectId(documentId),
      deletedAt: null
    });

    if (!document) {
      throw new NotFoundError('Document not found');
    }

    const isOwner = document.ownerId.toString() === userId;
    if (isOwner) {
      return {
        document,
        isOwner: true,
        share: null,
        effectivePermission: 'OWNER'
      };
    }

    if (action === 'MANAGE' || action === 'AUDIT') {
      throw new ForbiddenError('Only the document owner can perform this operation');
    }

    const activeShare = await ShareModel.findOne({
      documentId: document._id,
      sharedWithUserId: new mongoose.Types.ObjectId(userId),
      status: 'ACTIVE'
    });

    if (!activeShare) {
      throw new ForbiddenError('You do not have permission to access this document');
    }

    if (action === 'DOWNLOAD' && activeShare.permission !== 'DOWNLOAD') {
      throw new ForbiddenError('Your share permission only allows viewing, not downloading');
    }

    return {
      document,
      isOwner: false,
      share: activeShare,
      effectivePermission: activeShare.permission
    };
  }
}
