import { NextFunction, Request, Response } from 'express';
import { AuditIntegrityService } from '../services/AuditIntegrityService';
import { AuditService } from '../services/AuditService';
import { PermissionService } from '../services/PermissionService';

export class AuditController {
  static async getMyAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const logs = await AuditService.getUserRelatedAuditLogs(req.auth!.user._id.toString());
      const integrity = await AuditIntegrityService.verifyGlobalChain();
      res.status(200).json({ logs, integrity });
    } catch (err) {
      next(err);
    }
  }

  static async getDocumentAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await PermissionService.authorizeDocumentAction(
        req.auth!.user._id.toString(),
        req.params.documentId,
        'AUDIT'
      );
      const logs = await AuditService.getDocumentAuditLogs(req.params.documentId);
      const integrity = await AuditIntegrityService.verifyDocumentAudit(req.params.documentId);
      res.status(200).json({ logs, integrity });
    } catch (err) {
      next(err);
    }
  }

  static async verifyDocumentAudit(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await PermissionService.authorizeDocumentAction(
        req.auth!.user._id.toString(),
        req.params.documentId,
        'AUDIT'
      );
      const verification = await AuditIntegrityService.verifyDocumentAudit(req.params.documentId);
      res.status(200).json({ verification });
    } catch (err) {
      next(err);
    }
  }
}
