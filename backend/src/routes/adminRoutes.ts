import { Router } from 'express';
import { AdminController } from '../controllers/AdminController';
import { requireAdmin, requireAuth } from '../middleware/authMiddleware';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/users', AdminController.listUsers);
router.get('/audit', AdminController.listAuditLogs);

export default router;
