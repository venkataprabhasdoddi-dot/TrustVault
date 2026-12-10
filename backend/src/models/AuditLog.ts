import mongoose, { Schema, Document, Model } from 'mongoose';

export type AuditAction =
  | 'REGISTER'
  | 'LOGIN'
  | 'LOGOUT'
  | 'UPLOAD'
  | 'SHARE'
  | 'REVOKE'
  | 'VIEW'
  | 'DOWNLOAD'
  | 'DELETE';

export interface IAuditLog extends Document {
  _id: mongoose.Types.ObjectId;
  sequenceNumber: number;
  actorId: mongoose.Types.ObjectId;
  action: AuditAction;
  documentId: mongoose.Types.ObjectId | null;
  targetUserId: mongoose.Types.ObjectId | null;
  timestamp: Date;
  metadata: Record<string, unknown>;
  previousHash: string;
  entryHash: string;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    sequenceNumber: {
      type: Number,
      required: true,
      unique: true,
      index: true
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    action: {
      type: String,
      enum: ['REGISTER', 'LOGIN', 'LOGOUT', 'UPLOAD', 'SHARE', 'REVOKE', 'VIEW', 'DOWNLOAD', 'DELETE'],
      required: true,
      index: true
    },
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'VaultDocument',
      default: null,
      index: true
    },
    targetUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    timestamp: {
      type: Date,
      required: true,
      index: true
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {}
    },
    previousHash: {
      type: String,
      required: true,
      unique: true
    },
    entryHash: {
      type: String,
      required: true,
      unique: true
    }
  },
  {
    timestamps: false,
    collection: 'auditlogs',
    toJSON: {
      transform: (_doc, ret) => {
        const obj = ret as Record<string, unknown>;
        delete obj.__v;
        return obj;
      }
    }
  }
);

const immutableError = (): Error =>
  new Error('Audit logs are append-only and cannot be modified or deleted');

auditLogSchema.pre(
  /^(updateOne|updateMany|findOneAndUpdate|replaceOne|findOneAndReplace|deleteOne|deleteMany|findOneAndDelete|findOneAndRemove)$/,
  function (next: (err?: Error) => void) {
    next(immutableError());
  }
);

export const AuditLogModel: Model<IAuditLog> =
  mongoose.models.AuditLog || mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
