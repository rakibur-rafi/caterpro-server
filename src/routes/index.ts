import { Router } from "express"
import { healthRoutes } from "../modules/health/health.routes.js"
import { categoryRoutes } from "../modules/categories/category.routes.js"
import { adminUserRoutes } from "../modules/admin-users/admin-user.routes.js"
import { packageRoutes } from "../modules/packages/package.routes.js"
import { bookingRoutes } from "../modules/bookings/booking.routes.js"
import { paymentRoutes } from "../modules/payments/payment.routes.js"
import { adminManagerRoutes } from "../modules/admin-managers/admin-manager.routes.js"
import { adminBookingRoutes } from "../modules/admin-bookings/admin-booking.routes.js"
import { adminPaymentRoutes } from "../modules/admin-payments/admin-payment.routes.js"
import { adminDashboardRoutes } from "../modules/admin-dashboard/admin-dashboard.routes.js"
import { profileRoutes } from "../modules/profile/profile.routes.js"
import { managerDashboardRoutes } from "../modules/manager-dashboard/manager-dashboard.routes.js"
import { managerPaymentRoutes } from "../modules/manager-payments/manager-payment.routes.js"
import { assistantRoutes } from "../modules/assistant/assistant.routes.js"

export const apiRoutes = Router()

apiRoutes.use(healthRoutes)
apiRoutes.use(categoryRoutes)
apiRoutes.use(adminUserRoutes)
apiRoutes.use(packageRoutes)
apiRoutes.use(bookingRoutes)
apiRoutes.use(paymentRoutes)
apiRoutes.use(adminManagerRoutes)
apiRoutes.use(adminBookingRoutes)
apiRoutes.use(adminPaymentRoutes)
apiRoutes.use(adminDashboardRoutes)
apiRoutes.use(profileRoutes)
apiRoutes.use(managerDashboardRoutes)
apiRoutes.use(managerPaymentRoutes)
apiRoutes.use(assistantRoutes)
