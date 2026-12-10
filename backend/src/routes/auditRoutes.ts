import { Router } from 'express';
import { AuditController } from '../controllers/AuditController';
import { requireAuth } from '../middleware/authMiddleware';
import { validateParams } from '../middleware/validateRequest';
import { documentIdParamSchema } from '../validators/shareValidators';

const router = Router();

router.use(requireAuth);

router.get('/my', AuditController.getMyAuditLogs);
router.get(
  '/document/:documentId',
  validateParams(documentIdParamSchema),
  AuditController.getDocumentAuditLogs
);
router.get(
  '/verify/:documentId',
  validateParams(documentIdParamSchema),
  AuditController.verifyDocumentAudit
);

export default router;
