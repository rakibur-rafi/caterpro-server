import type { ObjectId } from "mongodb"

export type UserRole = "customer" | "manager" | "admin"
export type UserStatus = "active" | "inactive" | "suspended"

export type RoleChange = {
  fromRole: UserRole
  toRole: Exclude<UserRole, "customer">
  actorId: ObjectId | string
  changedAt: Date
}

export type AccountUser = {
  _id: ObjectId | string
  name: string
  email: string
  emailVerified?: boolean
  image?: string | null
  phone?: string
  role?: string
  status?: string
  createdAt?: Date | string
  updatedAt?: Date | string
  roleHistory?: RoleChange[]
  statusHistory?: Array<{ fromStatus: UserStatus; toStatus: Exclude<UserStatus, "suspended">; actorId: ObjectId | string; changedAt: Date }>
}

export type UserRoleInput = { role?: unknown }

export function serializeAdminUser(user: AccountUser) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    ...(user.image ? { image: user.image } : {}),
    ...(user.phone ? { phone: user.phone } : {}),
    emailVerified: user.emailVerified ?? false,
    role: user.role ?? "customer",
    status: user.status ?? "active",
    ...(user.createdAt ? { createdAt: new Date(user.createdAt).toISOString() } : {}),
  }
}
