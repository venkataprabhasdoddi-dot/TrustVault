import { NextFunction, Request, Response } from 'express';
import { AuditIntegrityService } from '../services/AuditIntegrityService';
import { AuditService } from '../services/AuditService';
import { UserService } from '../services/UserService';

export class AdminController {
  static async listUsers(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const users = await UserService.listAllUsers();
      res.status(200).json({ users });
    } catch (err) {
      next(err);
    }
  }

  static async listAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const action = typeof req.query.action === 'string' ? req.query.action : undefined;
      const actorId = typeof req.query.actorId === 'string' ? req.query.actorId : undefined;
      const documentId = typeof req.query.documentId === 'string' ? req.query.documentId : undefined;

      const [logs, integrity] = await Promise.all([
        AuditService.getAllAuditLogs({ action, actorId, documentId }),
        AuditIntegrityService.verifyGlobalChain()
      ]);

      res.status(200).json({ logs, integrity });
    } catch (err) {
      next(err);
    }
  }
}
