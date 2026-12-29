import { Router } from "express"
import { healthRoutes } from "../modules/health/health.routes.js"
import { categoryRoutes } from "../modules/categories/category.routes.js"
import { adminUserRoutes } from "../modules/admin-users/admin-user.routes.js"
import { packageRoutes } from "../modules/packages/package.routes.js"
import { bookingRoutes } from "../modules/bookings/booking.routes.js"
import { paymentRoutes } from "../modules/payments/payment.routes.js"

export const apiRoutes = Router()

apiRoutes.use(healthRoutes)
apiRoutes.use(categoryRoutes)
apiRoutes.use(adminUserRoutes)
apiRoutes.use(packageRoutes)
apiRoutes.use(bookingRoutes)
apiRoutes.use(paymentRoutes)
