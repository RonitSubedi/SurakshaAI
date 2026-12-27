import { Router } from 'express';
import {
  getApplicationStatus,
  resubmitApplication,
  uploadDocument,
  viewOwnDocument,
} from '../controllers/verificationController';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { uploadRateLimiter } from '../middleware/rateLimiter';
import { documentUpload } from '../middleware/upload';

const router = Router();

router.use(authenticate);
router.use(authorizeRoles('user', 'rescuer'));

router.get('/status', getApplicationStatus);
router.post(
  '/documents',
  uploadRateLimiter,
  documentUpload.single('document'),
  uploadDocument
);
router.post(
  '/resubmit',
  uploadRateLimiter,
  documentUpload.fields([
    { name: 'citizenshipFront', maxCount: 1 },
    { name: 'citizenshipBack', maxCount: 1 },
    { name: 'employeeIdCard', maxCount: 1 },
    { name: 'professionalCertificate', maxCount: 1 },
  ]),
  resubmitApplication
);
router.get('/documents/:documentId', viewOwnDocument);

export default router;
