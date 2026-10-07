import mongoose from "mongoose";
import dns from "node:dns/promises";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? { conn: null, promise: null };
global.mongooseCache = cached;

export class DatabaseConfigurationError extends Error {
  constructor() {
    super("MONGODB_URI is not configured.");
    this.name = "DatabaseConfigurationError";
  }
}

export class DatabaseConnectionError extends Error {
  readonly cause: unknown;

  constructor(cause: unknown) {
    super("Unable to connect to the database.");
    this.name = "DatabaseConnectionError";
    this.cause = cause;
  }
}

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new DatabaseConfigurationError();
  return uri;
}

/** Reuses one Mongoose connection across Next.js development reloads and requests. */
export async function connectToDatabase(): Promise<typeof mongoose> {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = mongoose.connect(getMongoUri()).catch((error: unknown) => {
      cached.promise = null;
      throw new DatabaseConnectionError(error);
    });
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    cached.conn = null;
    throw error;
  }
}

/** Returns the native MongoDB database after ensuring Mongoose is connected. */
export async function getDatabase(): Promise<NonNullable<typeof mongoose.connection.db>> {
  const connection = await connectToDatabase();
  const database = connection.connection.db;
  if (!database) throw new DatabaseConnectionError("MongoDB did not provide a database handle.");
  return database;
}

/** Performs a real server round trip without exposing connection details. */
export async function pingDatabase(): Promise<void> {
  const database = await getDatabase();
  await database.command({ ping: 1 });
}
