import { MongoClient, type Db } from "mongodb"
import { env } from "../config/env.js"

const client = new MongoClient(env.mongoUri)
let database: Db | undefined

export async function connectMongo() {
  await client.connect()
  database = client.db(env.mongoDbName)
  await database.collection("categories").createIndex({ slug: 1 }, { unique: true })
  if (await database.listCollections({ name: "packages" }, { nameOnly: true }).hasNext()) {
    const packageCollection = database.collection("packages")
    await packageCollection.updateMany({ status: "draft" }, { $set: { status: "unpublished" } })
    await packageCollection.updateMany({ status: "deactivated", deletedAt: { $exists: false } }, { $set: { status: "unpublished", deletedAt: new Date() } })
    await packageCollection.updateMany({ businessId: { $exists: true } }, { $unset: { businessId: "" } })
    const oldPackagePrices = packageCollection.find({ pricePerPersonMinor: { $exists: true } }, { projection: { _id: 1, pricePerPersonMinor: 1 } })
    for await (const oldPackage of oldPackagePrices) {
      if (typeof oldPackage.pricePerPersonMinor === "number") {
        await packageCollection.updateOne({ _id: oldPackage._id }, { $set: { pricePerPerson: oldPackage.pricePerPersonMinor / 100 }, $unset: { pricePerPersonMinor: "" } })
      }
    }
    const softDeleted = await packageCollection.find({ deletedAt: { $exists: true } }, { projection: { _id: 1 } }).toArray()
    if (softDeleted.length) {
      const packageIds = softDeleted.map((row) => row._id)
      if (await database.listCollections({ name: "bookings" }, { nameOnly: true }).hasNext()) {
        await database.collection("bookings").updateMany({ packageId: { $in: packageIds } }, { $unset: { packageId: "" } })
      }
      await packageCollection.deleteMany({ _id: { $in: packageIds } })
    }
  }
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
