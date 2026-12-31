export type AssistantMessage = { role: "user" | "assistant"; content: string }
export type AssistantInput = { messages?: unknown }
export type AssistantPackage = {
  id: string
  name: string
  categoryName: string
  description: string
  pricePerPerson: number
  estimatedTotalBdt?: number
  minimumGuests: number
  menuItems: Array<{ name: string; foodCategory: string; description?: string }>
}
