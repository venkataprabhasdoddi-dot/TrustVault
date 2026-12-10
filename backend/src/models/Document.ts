import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IVaultDocument extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  gridFsFileId: mongoose.Types.ObjectId;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  checksum: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const documentSchema = new Schema<IVaultDocument>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    gridFsFileId: {
      type: Schema.Types.ObjectId,
      required: true,
      unique: true
    },
    originalFileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255
    },
    mimeType: {
      type: String,
      required: true
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1
    },
    checksum: {
      type: String,
      required: true
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true
    }
  },
  {
    timestamps: true,
    collection: 'documents',
    toJSON: {
      transform: (_doc, ret) => {
        const obj = ret as Record<string, unknown>;
        delete obj.__v;
        return obj;
      }
    }
  }
);

documentSchema.index({ ownerId: 1, deletedAt: 1, createdAt: -1 });

export const VaultDocumentModel: Model<IVaultDocument> =
  mongoose.models.VaultDocument || mongoose.model<IVaultDocument>('VaultDocument', documentSchema);
