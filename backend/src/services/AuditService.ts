import mongoose from 'mongoose';
import { AuditChainHeadModel } from '../models/AuditChainHead';
import { AuditAction, AuditLogModel, IAuditLog } from '../models/AuditLog';
import { canonicalStringify, sha256String } from '../utils/crypto';

export const GENESIS_HASH = '0'.repeat(64);

export interface AuditEventInput {
  actorId: mongoose.Types.ObjectId | string;
  action: AuditAction;
  documentId?: mongoose.Types.ObjectId | string | null;
  targetUserId?: mongoose.Types.ObjectId | string | null;
  metadata?: Record<string, unknown>;
  session?: mongoose.ClientSession | null;
}

class AsyncMutex {
  private queue: Promise<void> = Promise.resolve();

  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const previous = this.queue;
    let release!: () => void;
    this.queue = new Promise<void>((resolve) => {
      release = resolve;
    });

    await previous;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

const auditWriteMutex = new AsyncMutex();

export function computeAuditEntryHash(payload: {
  sequenceNumber: number;
  actorId: string;
  action: AuditAction;
  documentId: string | null;
  targetUserId: string | null;
  timestamp: Date;
  metadata: Record<string, unknown>;
  previousHash: string;
}): string {
  const canonical = canonicalStringify({
    sequenceNumber: payload.sequenceNumber,
    actorId: payload.actorId,
    action: payload.action,
    documentId: payload.documentId,
    targetUserId: payload.targetUserId,
    timestamp: payload.timestamp.toISOString(),
    metadata: payload.metadata ?? {},
    previousHash: payload.previousHash
  });
  return sha256String(canonical);
}

function isDuplicateKeyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: number }).code;
  return code === 11000;
}

export class AuditService {
  static async logEvent(input: AuditEventInput): Promise<IAuditLog> {
    return auditWriteMutex.runExclusive(async () => {
      const maxAttempts = 5;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const latestQuery = AuditLogModel.findOne().sort({ sequenceNumber: -1 }).lean();
          if (input.session) {
            latestQuery.session(input.session);
          }
          const latest = await latestQuery.exec();

          const sequenceNumber = latest ? latest.sequenceNumber + 1 : 1;
          const previousHash = latest ? latest.entryHash : GENESIS_HASH;
          const timestamp = new Date();
          const actorIdStr = input.actorId.toString();
          const documentIdStr = input.documentId ? input.documentId.toString() : null;
          const targetUserIdStr = input.targetUserId ? input.targetUserId.toString() : null;
          const metadata = input.metadata ?? {};

          const entryHash = computeAuditEntryHash({
            sequenceNumber,
            actorId: actorIdStr,
            action: input.action,
            documentId: documentIdStr,
            targetUserId: targetUserIdStr,
            timestamp,
            metadata,
            previousHash
          });

          const docPayload = {
            sequenceNumber,
            actorId: new mongoose.Types.ObjectId(actorIdStr),
            action: input.action,
            documentId: documentIdStr ? new mongoose.Types.ObjectId(documentIdStr) : null,
            targetUserId: targetUserIdStr ? new mongoose.Types.ObjectId(targetUserIdStr) : null,
            timestamp,
            metadata,
            previousHash,
            entryHash
          };

          let createdEntry: IAuditLog;
          if (input.session) {
            const created = await AuditLogModel.create([docPayload], { session: input.session });
            createdEntry = created[0];
          } else {
            createdEntry = await AuditLogModel.create(docPayload);
          }

          await AuditChainHeadModel.updateOne(
            { _id: 'global' },
            {
              $set: {
                lastSequenceNumber: sequenceNumber,
                lastEntryHash: entryHash,
                updatedAt: timestamp
              }
            },
            { upsert: true, ...(input.session ? { session: input.session } : {}) }
          );

          return createdEntry;
        } catch (err) {
          if (isDuplicateKeyError(err) && attempt < maxAttempts) {
            continue;
          }
          throw err;
        }
      }
      throw new Error('Failed to append audit log after maximum concurrency retries');
    });
  }

  static async getDocumentAuditLogs(documentId: string, limit = 200) {
    return AuditLogModel.find({
      documentId: new mongoose.Types.ObjectId(documentId)
    })
      .sort({ sequenceNumber: -1 })
      .limit(limit)
      .populate('actorId', 'name email role')
      .populate('targetUserId', 'name email role')
      .populate('documentId', 'originalFileName mimeType')
      .lean();
  }

  static async getUserRelatedAuditLogs(userId: string, limit = 100) {
    const objectId = new mongoose.Types.ObjectId(userId);
    return AuditLogModel.find({
      $or: [{ actorId: objectId }, { targetUserId: objectId }]
    })
      .sort({ sequenceNumber: -1 })
      .limit(limit)
      .populate('actorId', 'name email role')
      .populate('targetUserId', 'name email role')
      .populate('documentId', 'originalFileName mimeType')
      .lean();
  }

  static async getAllAuditLogs(filters: {
    action?: string;
    actorId?: string;
    documentId?: string;
    limit?: number;
  }) {
    const query: Record<string, unknown> = {};
    if (filters.action) query.action = filters.action;
    if (filters.actorId && mongoose.Types.ObjectId.isValid(filters.actorId)) {
      query.actorId = new mongoose.Types.ObjectId(filters.actorId);
    }
    if (filters.documentId && mongoose.Types.ObjectId.isValid(filters.documentId)) {
      query.documentId = new mongoose.Types.ObjectId(filters.documentId);
    }

    return AuditLogModel.find(query)
      .sort({ sequenceNumber: -1 })
      .limit(Math.min(filters.limit ?? 200, 500))
      .populate('actorId', 'name email role')
      .populate('targetUserId', 'name email role')
      .populate('documentId', 'originalFileName mimeType')
      .lean();
  }
}
