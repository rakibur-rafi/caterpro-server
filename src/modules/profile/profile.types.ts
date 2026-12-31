import type { ObjectId } from "mongodb"

export type ProfileUser = {
  _id: ObjectId | string
  name?: string
  email?: string
  image?: string | null
  phone?: string
  address?: string
  role?: "customer" | "manager" | "admin"
  status?: "active" | "inactive" | "suspended"
}

export type ProfileInput = {
  name?: unknown
  phone?: unknown
  address?: unknown
  image?: unknown
}

export function serializeProfile(user: ProfileUser) {
  return {
    id: String(user._id),
    name: user.name ?? "",
    email: user.email ?? "",
    image: user.image ?? null,
    phone: user.phone ?? "",
    address: user.address ?? "",
    role: user.role ?? "customer",
    status: user.status ?? "active",
  }
}
