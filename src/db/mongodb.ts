import { MongoClient, type Db } from "mongodb"
import { env } from "../config/env.js"

const client = new MongoClient(env.mongoUri)
let database: Db | undefined

export async function connectMongo() {
  await client.connect()
  database = client.db(env.mongoDbName)
  await database.collection("categories").createIndex({ slug: 1 }, { unique: true })
  console.info(`Connected to MongoDB database ${env.mongoDbName}.`)
}

export function getDb() {
  if (!database) throw new Error("MongoDB is not connected.")
  return database
}

export async function closeMongo() {
  await client.close()
  database = undefined
}
