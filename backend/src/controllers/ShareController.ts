import { NextFunction, Request, Response } from 'express';
import { RevocationService } from '../services/RevocationService';
import { SharingService } from '../services/SharingService';

export class ShareController {
  static async createShare(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const share = await SharingService.shareDocument({
        ownerId: req.auth!.user._id.toString(),
        documentId: req.body.documentId,
        recipientEmail: req.body.recipientEmail,
        permission: req.body.permission
      });
      res.status(201).json({
        message: 'Document shared successfully',
        share
      });
    } catch (err) {
      next(err);
    }
  }

  static async listDocumentShares(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const shares = await SharingService.listDocumentShares(
        req.auth!.user._id.toString(),
        req.params.documentId
      );
      res.status(200).json({ shares });
    } catch (err) {
      next(err);
    }
  }

  static async updatePermission(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const share = await SharingService.updateSharePermission({
        ownerId: req.auth!.user._id.toString(),
        shareId: req.params.shareId,
        permission: req.body.permission
      });
      res.status(200).json({
        message: 'Share permission updated successfully',
        share
      });
    } catch (err) {
      next(err);
    }
  }

  static async revokeShare(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const share = await RevocationService.revokeShare(
        req.auth!.user._id.toString(),
        req.params.shareId
      );
      res.status(200).json({
        message: 'Access revoked immediately',
        share
      });
    } catch (err) {
      next(err);
    }
  }
}
