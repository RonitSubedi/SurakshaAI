import mongoose from 'mongoose';
import { env } from './env';

export async function connectDatabase(uri?: string): Promise<typeof mongoose> {
  const connectionUri = uri || env.mongodbUri;
  if (!connectionUri) {
    throw new Error('Database URI is missing.');
  }

  mongoose.set('strictQuery', true);

  return mongoose.connect(connectionUri, {
    autoIndex: true,
    serverSelectionTimeoutMS: 10000,
    family: 4,
  });
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
