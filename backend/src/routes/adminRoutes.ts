import { Router } from 'express';
import {
  approveApplication,
  getApplicationDetail,
  getDashboardStats,
  listApplications,
  listAuditLogs,
  listRescuers,
  listUsers,
  rejectApplication,
  requestApplicationResubmission,
  updateAccountStatus,
  viewApplicationDocument,
} from '../controllers/adminController';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  adminAccountStatusSchema,
  adminDecisionReasonSchema,
} from '../validators/authValidators';

const router = Router();

// Strictly enforce authenticated Admin role for ALL admin endpoints
router.use(authenticate);
router.use(authorizeRoles('admin'));

router.get('/stats', getDashboardStats);
router.get('/users', listUsers);
router.get('/rescuers', listRescuers);
router.get('/applications', listApplications);
router.get('/applications/:id', getApplicationDetail);
router.get('/documents/:applicationId/:documentId', viewApplicationDocument);

router.patch('/applications/:id/approve', approveApplication);
router.patch(
  '/applications/:id/reject',
  validateBody(adminDecisionReasonSchema),
  rejectApplication
);
router.patch(
  '/applications/:id/request-resubmission',
  validateBody(adminDecisionReasonSchema),
  requestApplicationResubmission
);

router.patch(
  '/accounts/:userId/status',
  validateBody(adminAccountStatusSchema),
  updateAccountStatus
);

router.get('/audit-logs', listAuditLogs);

export default router;
