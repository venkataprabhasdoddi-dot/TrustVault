import { Router } from 'express';
import { ShareController } from '../controllers/ShareController';
import { requireAuth } from '../middleware/authMiddleware';
import { verifyCsrf } from '../middleware/csrfMiddleware';
import { validateBody, validateParams } from '../middleware/validateRequest';
import {
  createShareSchema,
  documentIdParamSchema,
  shareIdParamSchema,
  updateShareSchema
} from '../validators/shareValidators';

const router = Router();

router.use(requireAuth);

router.post('/', verifyCsrf, validateBody(createShareSchema), ShareController.createShare);
router.get(
  '/document/:documentId',
  validateParams(documentIdParamSchema),
  ShareController.listDocumentShares
);
router.patch(
  '/:shareId',
  verifyCsrf,
  validateParams(shareIdParamSchema),
  validateBody(updateShareSchema),
  ShareController.updatePermission
);
router.delete(
  '/:shareId',
  verifyCsrf,
  validateParams(shareIdParamSchema),
  ShareController.revokeShare
);

export default router;
