import { Router } from 'express';
import { DocumentController } from '../controllers/DocumentController';
import { requireAuth } from '../middleware/authMiddleware';
import { verifyCsrf } from '../middleware/csrfMiddleware';
import { uploadSingleDocument } from '../middleware/uploadMiddleware';
import { validateParams } from '../middleware/validateRequest';
import { idParamSchema } from '../validators/shareValidators';

const router = Router();

router.use(requireAuth);

router.post('/upload', verifyCsrf, uploadSingleDocument, DocumentController.upload);
router.get('/owned', DocumentController.listOwned);
router.get('/shared', DocumentController.listShared);
router.get('/:id', validateParams(idParamSchema), DocumentController.getDetails);
router.get('/:id/view', validateParams(idParamSchema), DocumentController.viewDocument);
router.get('/:id/download', validateParams(idParamSchema), DocumentController.downloadDocument);
router.delete('/:id', verifyCsrf, validateParams(idParamSchema), DocumentController.deleteDocument);

export default router;
