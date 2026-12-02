import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

let mongoServer: MongoMemoryServer | null = null;

export const connectTestDb = async (): Promise<void> => {
  try {
    if (!mongoServer) {
      mongoServer = await MongoMemoryServer.create();
    }
    const uri = mongoServer.getUri();
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(uri);
    }
  } catch (error) {
    throw error;
  }
};

export const clearTestDb = async (): Promise<void> => {
  try {
    const collections = mongoose.connection.collections;
    const clearPromises = Object.values(collections).map((collection) =>
      collection.deleteMany({}),
    );
    await Promise.all(clearPromises);
  } catch (error) {
    throw error;
  }
};

export const disconnectTestDb = async (): Promise<void> => {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (mongoServer) {
      await mongoServer.stop();
      mongoServer = null;
    }
  } catch (error) {
    throw error;
  }
};