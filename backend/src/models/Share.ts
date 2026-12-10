import mongoose, { Schema, Document, Model } from 'mongoose';

export type SharePermission = 'VIEW' | 'DOWNLOAD';
export type ShareStatus = 'ACTIVE' | 'REVOKED';

export interface IShare extends Document {
  _id: mongoose.Types.ObjectId;
  documentId: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  sharedWithUserId: mongoose.Types.ObjectId;
  permission: SharePermission;
  status: ShareStatus;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const shareSchema = new Schema<IShare>(
  {
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'VaultDocument',
      required: true,
      index: true
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    sharedWithUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    permission: {
      type: String,
      enum: ['VIEW', 'DOWNLOAD'],
      required: true
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'REVOKED'],
      default: 'ACTIVE',
      required: true,
      index: true
    },
    revokedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    collection: 'shares',
    toJSON: {
      transform: (_doc, ret) => {
        const obj = ret as Record<string, unknown>;
        delete obj.__v;
        return obj;
      }
    }
  }
);

shareSchema.index(
  { documentId: 1, sharedWithUserId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'ACTIVE' }
  }
);

shareSchema.index({ sharedWithUserId: 1, status: 1, createdAt: -1 });

export const ShareModel: Model<IShare> =
  mongoose.models.Share || mongoose.model<IShare>('Share', shareSchema);
