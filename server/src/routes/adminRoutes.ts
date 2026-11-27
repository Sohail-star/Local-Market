import { Router } from 'express';
import {
  createAnnouncementSchema,
  createPlatformAnnouncementHandler,
  deleteAdminCategoryHandler,
  getAdminAnalyticsHandler,
  getAdminOverviewHandler,
  getAdminUserDetailHandler,
  getPlatformSettingsHandler,
  listAdminAccountSessionsHandler,
  listAdminBookingsHandler,
  listAdminOrdersHandler,
  listAdminProvidersHandler,
  listPlatformAnnouncementsHandler,
  updateAdminBookingStatusHandler,
  updateAdminBookingStatusSchema,
  updateAdminOrderStatusHandler,
  updateAdminOrderStatusSchema,
  updateAdminProductDetailsHandler,
  updateAdminProductDetailsSchema,
  updateAdminServiceDetailsHandler,
  updateAdminServiceDetailsSchema,
  updateAdminUserProfileHandler,
  updateAdminUserProfileSchema,
  updateMarketplaceUserStatusHandler,
  updateMarketplaceUserStatusSchema,
  updatePlatformSettingsHandler,
  updatePlatformSettingsSchema,
} from '../controllers/adminControlController.ts';
import {
  createAdminCategoryHandler,
  createAdminLocationHandler,
  createCategorySchema,
  createLocationSchema,
  deleteAdminProductHandler,
  deleteAdminServiceHandler,
  listAdminCategoriesHandler,
  listAdminLocationsHandler,
  listAdminProductsHandler,
  listAdminServicesHandler,
  updateAdminCategoryHandler,
  updateAdminLocationHandler,
  updateAdminProductStatusHandler,
  updateAdminServiceStatusHandler,
  updateCategorySchema,
  updateLocationSchema,
  updateProductStatusSchema,
  updateServiceStatusSchema,
} from '../controllers/adminMarketplaceController.ts';
import {
  createAdminAccountSchema,
  createOrAssignAdminAccountHandler,
  listAbuseReportsHandler,
  listAdminAccountsHandler,
  listAdminAuditLogsHandler,
  listMarketplaceUsersHandler,
  updateAbuseReportHandler,
  updateAbuseReportSchema,
  updateAccountStatusHandler,
  updateAccountStatusSchema,
  updateAdminRoleAssignmentHandler,
  updateAdminRoleSchema,
  updateUserVerificationHandler,
  updateUserVerificationSchema,
} from '../controllers/adminManagementController.ts';
import {
  approveAdminAdvertisementHandler,
  archiveAdminAdvertisementHandler,
  createAdminAdvertisementHandler,
  createAdvertisementSchema,
  deleteAdminAdvertisementHandler,
  duplicateAdminAdvertisementHandler,
  exportAdvertisementAnalyticsCsvHandler,
  getAdminAdvertisementByIdHandler,
  getAdvertisementAnalyticsHandler,
  listAdminAdvertisementsHandler,
  pauseAdminAdvertisementHandler,
  publishAdminAdvertisementHandler,
  rejectAdminAdvertisementHandler,
  rejectAdvertisementSchema,
  resumeAdminAdvertisementHandler,
  scheduleAdminAdvertisementHandler,
  scheduleAdvertisementSchema,
  updateAdminAdvertisementHandler,
  updateAdminAdvertisementStatusHandler,
  updateAdvertisementSchema,
  updateAdvertisementStatusSchema,
  uploadAdImageSchema,
  uploadAdvertisementBannerHandler,
} from '../controllers/advertisementController.ts';
import {
  requireAdminAuth,
  requireAdminPermissions,
  requireAdminRoles,
} from '../middleware/adminAuthMiddleware.ts';
import { validateRequest } from '../middleware/validateRequest.ts';
import { adminAuthRoutes } from './adminAuthRoutes.ts';

const adminRoutes = Router();

// Separate admin authentication lifecycle
adminRoutes.use('/auth', adminAuthRoutes);

// All non-auth /api/admin/* endpoints require a verified server-side admin session
adminRoutes.use(requireAdminAuth);

// =============================================================================
// Overview & Real PostgreSQL Analytics
// =============================================================================

adminRoutes.get(
  '/overview',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'),
  getAdminOverviewHandler
);

adminRoutes.get(
  '/analytics',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'),
  getAdminAnalyticsHandler
);

// =============================================================================
// Admin Accounts, RBAC Role Governance & Login Session History
// =============================================================================

adminRoutes.get(
  '/accounts',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  listAdminAccountsHandler
);

adminRoutes.get(
  '/accounts/:userId/sessions',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  listAdminAccountSessionsHandler
);

adminRoutes.post(
  '/accounts',
  requireAdminRoles('SUPER_ADMIN'),
  validateRequest({ body: createAdminAccountSchema }),
  createOrAssignAdminAccountHandler
);

adminRoutes.patch(
  '/accounts/:userId/roles',
  requireAdminRoles('SUPER_ADMIN'),
  validateRequest({ body: updateAdminRoleSchema }),
  updateAdminRoleAssignmentHandler
);

adminRoutes.patch(
  '/accounts/:userId/status',
  requireAdminRoles('SUPER_ADMIN'),
  validateRequest({ body: updateAccountStatusSchema }),
  updateAccountStatusHandler
);

// =============================================================================
// Marketplace User & Service Provider Management
// =============================================================================

adminRoutes.get(
  '/users',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'SUPPORT'),
  listMarketplaceUsersHandler
);

adminRoutes.get(
  '/users/:userId',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'SUPPORT'),
  getAdminUserDetailHandler
);

adminRoutes.patch(
  '/users/:userId',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  validateRequest({ body: updateAdminUserProfileSchema }),
  updateAdminUserProfileHandler
);

adminRoutes.patch(
  '/users/:userId/status',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  validateRequest({ body: updateMarketplaceUserStatusSchema }),
  updateMarketplaceUserStatusHandler
);

adminRoutes.patch(
  '/users/:userId/verification',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'SUPPORT'),
  validateRequest({ body: updateUserVerificationSchema }),
  updateUserVerificationHandler
);

adminRoutes.get(
  '/providers',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'),
  listAdminProvidersHandler
);

// =============================================================================
// Marketplace Catalog, Products, Services, Categories & Locations
// =============================================================================

adminRoutes.get(
  '/marketplace/products',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  listAdminProductsHandler
);

adminRoutes.patch(
  '/marketplace/products/:id',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  validateRequest({ body: updateAdminProductDetailsSchema }),
  updateAdminProductDetailsHandler
);

adminRoutes.patch(
  '/marketplace/products/:id/status',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  validateRequest({ body: updateProductStatusSchema }),
  updateAdminProductStatusHandler
);

adminRoutes.delete(
  '/marketplace/products/:id',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  deleteAdminProductHandler
);

adminRoutes.get(
  '/marketplace/services',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  listAdminServicesHandler
);

adminRoutes.patch(
  '/marketplace/services/:id',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  validateRequest({ body: updateAdminServiceDetailsSchema }),
  updateAdminServiceDetailsHandler
);

adminRoutes.patch(
  '/marketplace/services/:id/status',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  validateRequest({ body: updateServiceStatusSchema }),
  updateAdminServiceStatusHandler
);

adminRoutes.delete(
  '/marketplace/services/:id',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  deleteAdminServiceHandler
);

adminRoutes.get(
  '/marketplace/categories',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  listAdminCategoriesHandler
);

adminRoutes.post(
  '/marketplace/categories',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  validateRequest({ body: createCategorySchema }),
  createAdminCategoryHandler
);

adminRoutes.patch(
  '/marketplace/categories/:id',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  validateRequest({ body: updateCategorySchema }),
  updateAdminCategoryHandler
);

adminRoutes.delete(
  '/marketplace/categories/:id',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  deleteAdminCategoryHandler
);

adminRoutes.get(
  '/marketplace/locations',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  listAdminLocationsHandler
);

adminRoutes.post(
  '/marketplace/locations',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  validateRequest({ body: createLocationSchema }),
  createAdminLocationHandler
);

adminRoutes.patch(
  '/marketplace/locations/:id',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  validateRequest({ body: updateLocationSchema }),
  updateAdminLocationHandler
);

// =============================================================================
// Order & Service Booking Governance
// =============================================================================

adminRoutes.get(
  '/orders',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'SUPPORT'),
  listAdminOrdersHandler
);

adminRoutes.patch(
  '/orders/:id/status',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  validateRequest({ body: updateAdminOrderStatusSchema }),
  updateAdminOrderStatusHandler
);

adminRoutes.get(
  '/bookings',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'SUPPORT'),
  listAdminBookingsHandler
);

adminRoutes.patch(
  '/bookings/:id/status',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  validateRequest({ body: updateAdminBookingStatusSchema }),
  updateAdminBookingStatusHandler
);

// =============================================================================
// Moderation, Abuse Reports, Announcements, Settings & Audit Logs
// =============================================================================

adminRoutes.get(
  '/reports',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'),
  listAbuseReportsHandler
);

adminRoutes.patch(
  '/reports/:reportId',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'),
  validateRequest({ body: updateAbuseReportSchema }),
  updateAbuseReportHandler
);

adminRoutes.get(
  '/announcements',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'),
  listPlatformAnnouncementsHandler
);

adminRoutes.post(
  '/announcements',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  validateRequest({ body: createAnnouncementSchema }),
  createPlatformAnnouncementHandler
);

adminRoutes.get(
  '/settings',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  getPlatformSettingsHandler
);

adminRoutes.put(
  '/settings',
  requireAdminRoles('SUPER_ADMIN'),
  validateRequest({ body: updatePlatformSettingsSchema }),
  updatePlatformSettingsHandler
);

// Immutable AdminAuditLog inspection
adminRoutes.get(
  '/audit-logs',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  listAdminAuditLogsHandler
);

// =============================================================================
// Role-Protected Advertisement Management & Analytics
// =============================================================================

adminRoutes.get(
  '/advertisements',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'),
  requireAdminPermissions('admin:ads:read'),
  listAdminAdvertisementsHandler
);

adminRoutes.get(
  '/advertisements/analytics',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'),
  requireAdminPermissions('admin:ads:analytics'),
  getAdvertisementAnalyticsHandler
);

adminRoutes.get(
  '/advertisements/analytics/export',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'),
  requireAdminPermissions('admin:ads:analytics'),
  exportAdvertisementAnalyticsCsvHandler
);

adminRoutes.post(
  '/advertisements/upload',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  requireAdminPermissions('admin:ads:upload'),
  validateRequest({ body: uploadAdImageSchema }),
  uploadAdvertisementBannerHandler
);

adminRoutes.post(
  '/advertisements',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  requireAdminPermissions('admin:ads:create'),
  validateRequest({ body: createAdvertisementSchema }),
  createAdminAdvertisementHandler
);

adminRoutes.get(
  '/advertisements/:id',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'),
  requireAdminPermissions('admin:ads:read'),
  getAdminAdvertisementByIdHandler
);

adminRoutes.put(
  '/advertisements/:id',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  requireAdminPermissions('admin:ads:update'),
  validateRequest({ body: updateAdvertisementSchema }),
  updateAdminAdvertisementHandler
);

adminRoutes.patch(
  '/advertisements/:id/status',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  validateRequest({ body: updateAdvertisementStatusSchema }),
  updateAdminAdvertisementStatusHandler
);

adminRoutes.post(
  '/advertisements/:id/approve',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  requireAdminPermissions('admin:ads:approve'),
  approveAdminAdvertisementHandler
);

adminRoutes.post(
  '/advertisements/:id/publish',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  requireAdminPermissions('admin:ads:approve'),
  publishAdminAdvertisementHandler
);

adminRoutes.post(
  '/advertisements/:id/pause',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  pauseAdminAdvertisementHandler
);

adminRoutes.post(
  '/advertisements/:id/resume',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  requireAdminPermissions('admin:ads:approve'),
  resumeAdminAdvertisementHandler
);

adminRoutes.post(
  '/advertisements/:id/schedule',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  requireAdminPermissions('admin:ads:update'),
  validateRequest({ body: scheduleAdvertisementSchema }),
  scheduleAdminAdvertisementHandler
);

adminRoutes.post(
  '/advertisements/:id/duplicate',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  requireAdminPermissions('admin:ads:create'),
  duplicateAdminAdvertisementHandler
);

adminRoutes.post(
  '/advertisements/:id/archive',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  requireAdminPermissions('admin:ads:update'),
  archiveAdminAdvertisementHandler
);

adminRoutes.post(
  '/advertisements/:id/reject',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN', 'MODERATOR'),
  validateRequest({ body: rejectAdvertisementSchema }),
  rejectAdminAdvertisementHandler
);

adminRoutes.delete(
  '/advertisements/:id',
  requireAdminRoles('SUPER_ADMIN', 'ADMIN'),
  requireAdminPermissions('admin:ads:delete'),
  deleteAdminAdvertisementHandler
);

export { adminRoutes };
