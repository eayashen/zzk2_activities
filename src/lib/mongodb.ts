import { Collection, Document, MongoClient } from "mongodb";
import { getConfig } from "./config";

type GlobalMongoCache = {
  __activitiesViewMongoClient?: Promise<MongoClient>;
  __activitiesViewMongoUri?: string;
};

const globalCache = globalThis as unknown as GlobalMongoCache;

async function getMongoClient(): Promise<MongoClient> {
  const { mongodbUri } = getConfig();

  if (
    !globalCache.__activitiesViewMongoClient ||
    globalCache.__activitiesViewMongoUri !== mongodbUri
  ) {
    const client = new MongoClient(mongodbUri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    globalCache.__activitiesViewMongoUri = mongodbUri;
    globalCache.__activitiesViewMongoClient = client.connect().catch((err) => {
      globalCache.__activitiesViewMongoClient = undefined;
      throw err;
    });
  }

  return globalCache.__activitiesViewMongoClient;
}

export async function getSharedCollection(): Promise<Collection<Document>> {
  const { mongodbDb, mongodbCollection } = getConfig();
  const client = await getMongoClient();
  return client.db(mongodbDb).collection(mongodbCollection);
}
