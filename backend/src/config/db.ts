import mongoose from 'mongoose';
import { env } from './env';

export const GRIDFS_BUCKET_NAME = 'trustvault_files';

type MongoGridFSBucket = InstanceType<typeof mongoose.mongo.GridFSBucket>;

let gridFsBucket: MongoGridFSBucket | null = null;
let transactionsSupported: boolean | null = null;

export async function connectDatabase(uri: string = env.mongodbUri): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1 && gridFsBucket) {
    return mongoose;
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);

  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB connection established without active database handle');
  }

  gridFsBucket = new mongoose.mongo.GridFSBucket(db, { bucketName: GRIDFS_BUCKET_NAME });
  transactionsSupported = await detectTransactionSupport();
  return mongoose;
}

export async function detectTransactionSupport(): Promise<boolean> {
  try {
    const db = mongoose.connection.db;
    if (!db) return false;
    const hello = await db.admin().command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}

export function supportsTransactions(): boolean {
  return Boolean(transactionsSupported);
}

export function getGridFsBucket(): MongoGridFSBucket {
  if (gridFsBucket) {
    return gridFsBucket;
  }
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Database is not connected; GridFS bucket unavailable');
  }
  gridFsBucket = new mongoose.mongo.GridFSBucket(db, { bucketName: GRIDFS_BUCKET_NAME });
  return gridFsBucket;
}

export async function disconnectDatabase(): Promise<void> {
  gridFsBucket = null;
  transactionsSupported = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export async function runInOptionalTransaction<T>(
  work: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> {
  if (!supportsTransactions()) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
