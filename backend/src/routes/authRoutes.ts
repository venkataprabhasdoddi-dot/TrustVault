import { Router } from 'express';
import { AuthController } from '../controllers/AuthController';
import { requireAuth } from '../middleware/authMiddleware';
import { verifyCsrf } from '../middleware/csrfMiddleware';
import { loginRateLimiter } from '../middleware/rateLimiters';
import { validateBody } from '../middleware/validateRequest';
import { loginSchema, registerSchema } from '../validators/authValidators';

const router = Router();

router.post('/register', loginRateLimiter, validateBody(registerSchema), AuthController.register);
router.post('/login', loginRateLimiter, validateBody(loginSchema), AuthController.login);
router.post('/logout', requireAuth, verifyCsrf, AuthController.logout);
router.get('/me', requireAuth, AuthController.me);

export default router;
