import mongoose from 'mongoose';
import { AuditChainHeadModel } from '../models/AuditChainHead';
import { AuditLogModel } from '../models/AuditLog';
import { computeAuditEntryHash, GENESIS_HASH } from './AuditService';

export interface ChainVerificationResult {
  valid: boolean;
  totalEntries: number;
  verifiedEntries: number;
  firstBrokenSequence: number | null;
  reason: string | null;
  verifiedAt: string;
  latestEntryHash: string | null;
  documentEntriesCount?: number;
}

export class AuditIntegrityService {
  static async verifyGlobalChain(): Promise<ChainVerificationResult> {
    const [entries, head] = await Promise.all([
      AuditLogModel.find().sort({ sequenceNumber: 1 }).lean(),
      AuditChainHeadModel.findById('global').lean()
    ]);
    const verifiedAt = new Date().toISOString();

    if (entries.length === 0) {
      if (head && head.lastSequenceNumber > 0) {
        return {
          valid: false,
          totalEntries: 0,
          verifiedEntries: 0,
          firstBrokenSequence: 1,
          reason: `Audit log truncation detected: chain head expects ${head.lastSequenceNumber} entries, found 0`,
          verifiedAt,
          latestEntryHash: null
        };
      }
      return {
        valid: true,
        totalEntries: 0,
        verifiedEntries: 0,
        firstBrokenSequence: null,
        reason: null,
        verifiedAt,
        latestEntryHash: null
      };
    }

    let expectedSeq = 1;
    let expectedPrevHash = GENESIS_HASH;
    let verifiedEntries = 0;

    for (const entry of entries) {
      if (entry.sequenceNumber !== expectedSeq) {
        return {
          valid: false,
          totalEntries: entries.length,
          verifiedEntries,
          firstBrokenSequence: expectedSeq,
          reason: `Sequence gap detected: expected #${expectedSeq}, found #${entry.sequenceNumber}`,
          verifiedAt,
          latestEntryHash: entries[entries.length - 1].entryHash
        };
      }

      if (entry.previousHash !== expectedPrevHash) {
        return {
          valid: false,
          totalEntries: entries.length,
          verifiedEntries,
          firstBrokenSequence: entry.sequenceNumber,
          reason: `Previous hash mismatch at sequence #${entry.sequenceNumber}`,
          verifiedAt,
          latestEntryHash: entries[entries.length - 1].entryHash
        };
      }

      const recomputed = computeAuditEntryHash({
        sequenceNumber: entry.sequenceNumber,
        actorId: entry.actorId.toString(),
        action: entry.action,
        documentId: entry.documentId ? entry.documentId.toString() : null,
        targetUserId: entry.targetUserId ? entry.targetUserId.toString() : null,
        timestamp: new Date(entry.timestamp),
        metadata: (entry.metadata as Record<string, unknown>) ?? {},
        previousHash: entry.previousHash
      });

      if (entry.entryHash !== recomputed) {
        return {
          valid: false,
          totalEntries: entries.length,
          verifiedEntries,
          firstBrokenSequence: entry.sequenceNumber,
          reason: `Entry hash tampered at sequence #${entry.sequenceNumber}`,
          verifiedAt,
          latestEntryHash: entries[entries.length - 1].entryHash
        };
      }

      expectedSeq += 1;
      expectedPrevHash = entry.entryHash;
      verifiedEntries += 1;
    }

    const lastEntry = entries[entries.length - 1];
    if (head) {
      if (lastEntry.sequenceNumber !== head.lastSequenceNumber) {
        return {
          valid: false,
          totalEntries: entries.length,
          verifiedEntries,
          firstBrokenSequence: lastEntry.sequenceNumber + 1,
          reason: `Sequence gap or tail truncation detected: chain head expects #${head.lastSequenceNumber}, latest present is #${lastEntry.sequenceNumber}`,
          verifiedAt,
          latestEntryHash: lastEntry.entryHash
        };
      }
      if (lastEntry.entryHash !== head.lastEntryHash) {
        return {
          valid: false,
          totalEntries: entries.length,
          verifiedEntries,
          firstBrokenSequence: lastEntry.sequenceNumber,
          reason: `Chain head hash mismatch at sequence #${lastEntry.sequenceNumber}`,
          verifiedAt,
          latestEntryHash: lastEntry.entryHash
        };
      }
    }

    return {
      valid: true,
      totalEntries: entries.length,
      verifiedEntries,
      firstBrokenSequence: null,
      reason: null,
      verifiedAt,
      latestEntryHash: lastEntry.entryHash
    };
  }

  static async verifyDocumentAudit(documentId: string): Promise<ChainVerificationResult> {
    const chainResult = await this.verifyGlobalChain();
    const documentEntriesCount = await AuditLogModel.countDocuments({
      documentId: new mongoose.Types.ObjectId(documentId)
    });

    return {
      ...chainResult,
      documentEntriesCount
    };
  }
}
