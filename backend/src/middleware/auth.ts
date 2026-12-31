import { NextFunction, Request, Response } from 'express';
import { IUser, User, UserRole, VerificationStatus } from '../models/User';
import { verifyAccessToken } from '../services/tokenService';

declare global {
  namespace Express {
    interface Request {
      authUser?: IUser;
    }
  }
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        message: 'Authentication required. Please sign in.',
      });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({
        success: false,
        message: 'Invalid authorization header.',
      });
      return;
    }

    const payload = verifyAccessToken(token);
    const user = await User.findById(payload.sub);

    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Account no longer exists.',
      });
      return;
    }

    if (user.accountStatus === 'suspended') {
      res.status(403).json({
        success: false,
        code: 'ACCOUNT_SUSPENDED',
        message: 'Your account has been suspended by an administrator.',
      });
      return;
    }

    if (!user.emailVerified) {
      res.status(403).json({
        success: false,
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Verify your email before signing in.',
      });
      return;
    }

    req.authUser = user;
    next();
  } catch {
    res.status(401).json({
      success: false,
      message: 'Session expired or invalid token. Please sign in again.',
    });
  }
}

export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
      return;
    }

    if (!allowedRoles.includes(user.role)) {
      res.status(403).json({
        success: false,
        code: 'FORBIDDEN_ROLE',
        message: 'You do not have permission to access this resource.',
      });
      return;
    }

    next();
  };
}

export function requireVerificationStatus(...allowedStatuses: VerificationStatus[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
      return;
    }

    if (!allowedStatuses.includes(user.verificationStatus)) {
      res.status(403).json({
        success: false,
        code: 'VERIFICATION_REQUIRED',
        verificationStatus: user.verificationStatus,
        message:
          'Identity verification approval is required before accessing this feature.',
      });
      return;
    }

    next();
  };
}
