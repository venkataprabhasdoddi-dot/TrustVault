import multer from 'multer';
import { env } from '../config/env';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.maxFileSizeBytes,
    files: 1
  }
});

export const uploadSingleDocument = upload.single('file');
