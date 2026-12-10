import { z } from 'zod';
import { objectIdRegex } from './authValidators';

export const createShareSchema = z.object({
  documentId: z.string().regex(objectIdRegex, 'Invalid document ID'),
  recipientEmail: z.string().trim().email('Valid recipient email is required').toLowerCase(),
  permission: z.enum(['VIEW', 'DOWNLOAD'])
});

export const updateShareSchema = z.object({
  permission: z.enum(['VIEW', 'DOWNLOAD'])
});

export const idParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid resource ID')
});

export const documentIdParamSchema = z.object({
  documentId: z.string().regex(objectIdRegex, 'Invalid document ID')
});

export const shareIdParamSchema = z.object({
  shareId: z.string().regex(objectIdRegex, 'Invalid share ID')
});
