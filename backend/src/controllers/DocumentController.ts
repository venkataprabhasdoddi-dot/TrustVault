import { NextFunction, Request, Response } from 'express';
import { DocumentService } from '../services/DocumentService';
import { BadRequestError } from '../utils/errors';
import { buildContentDisposition, isInlineSafeMimeType } from '../utils/fileValidation';

export class DocumentController {
  static async upload(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.file) {
        throw new BadRequestError('A document file is required');
      }
      const document = await DocumentService.uploadDocument(
        req.auth!.user._id.toString(),
        req.file
      );
      res.status(201).json({
        message: 'Document uploaded securely to TrustVault',
        document
      });
    } catch (err) {
      next(err);
    }
  }

  static async listOwned(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const documents = await DocumentService.listOwnedDocuments(req.auth!.user._id.toString());
      res.status(200).json({ documents });
    } catch (err) {
      next(err);
    }
  }

  static async listShared(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const shares = await DocumentService.listSharedWithMe(req.auth!.user._id.toString());
      res.status(200).json({ documents: shares });
    } catch (err) {
      next(err);
    }
  }

  static async getDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await DocumentService.getDocumentDetails(
        req.auth!.user._id.toString(),
        req.params.id
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  static async viewDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { document, stream } = await DocumentService.streamDocumentForView(
        req.auth!.user._id.toString(),
        req.params.id
      );

      const inlineAllowed = isInlineSafeMimeType(document.mimeType);
      res.setHeader('Content-Type', document.mimeType);
      res.setHeader('Content-Length', String(document.fileSize));
      res.setHeader(
        'Content-Disposition',
        buildContentDisposition(inlineAllowed ? 'inline' : 'attachment', document.originalFileName)
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      if (document.mimeType !== 'application/pdf') {
        res.setHeader('Content-Security-Policy', "default-src 'none'");
      }

      stream.on('error', (err) => {
        if (!res.headersSent) {
          next(err);
        } else {
          res.destroy(err);
        }
      });

      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  }

  static async downloadDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { document, stream } = await DocumentService.streamDocumentForDownload(
        req.auth!.user._id.toString(),
        req.params.id
      );

      res.setHeader('Content-Type', document.mimeType);
      res.setHeader('Content-Length', String(document.fileSize));
      res.setHeader(
        'Content-Disposition',
        buildContentDisposition('attachment', document.originalFileName)
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');

      stream.on('error', (err) => {
        if (!res.headersSent) {
          next(err);
        } else {
          res.destroy(err);
        }
      });

      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  }

  static async deleteDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await DocumentService.deleteDocument(req.auth!.user._id.toString(), req.params.id);
      res.status(200).json({ message: 'Document deleted successfully' });
    } catch (err) {
      next(err);
    }
  }
}
