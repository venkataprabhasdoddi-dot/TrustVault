import mongoose, { Schema, Model } from 'mongoose';

export interface IAuditChainHead {
  _id: string;
  lastSequenceNumber: number;
  lastEntryHash: string;
  updatedAt: Date;
}

const auditChainHeadSchema = new Schema<IAuditChainHead>(
  {
    _id: {
      type: String,
      required: true
    },
    lastSequenceNumber: {
      type: Number,
      required: true
    },
    lastEntryHash: {
      type: String,
      required: true
    },
    updatedAt: {
      type: Date,
      required: true
    }
  },
  {
    timestamps: false,
    collection: 'auditchainhead'
  }
);

export const AuditChainHeadModel: Model<IAuditChainHead> =
  mongoose.models.AuditChainHead ||
  mongoose.model<IAuditChainHead>('AuditChainHead', auditChainHeadSchema);
