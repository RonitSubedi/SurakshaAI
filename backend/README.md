# SurakshaAI API

Express and TypeScript API for authentication, identity verification, and the signed-in user portal. MongoDB access goes through Mongoose.

## Layout

```
src/
├── app.ts              Express app and route mounting
├── server.ts           Process entry, env check, database connection
├── config/             Environment variables and MongoDB connection
├── controllers/        HTTP handlers
├── models/             Mongoose schemas
├── routes/             Endpoint definitions
├── middleware/         Auth, roles, errors, rate limits, uploads, validation
├── services/           Tokens, email, audit log, private file storage, serializers
├── validators/         Zod request schemas
└── scripts/seedAdmin.ts
```

Existing modules:

| Area | Routes | Controller | Models |
| --- | --- | --- | --- |
| Authentication | `routes/authRoutes.ts` | `authController.ts` | `User`, `RefreshToken`, `PasswordResetToken`, `EmailVerificationOtp` |
| Verification | `routes/verificationRoutes.ts` | `verificationController.ts` | `VerificationApplication` |
| Admin | `routes/adminRoutes.ts` | `adminController.ts` | `User`, `AuditLog`, `VerificationApplication` |
| User portal | `routes/portalRoutes.ts` | `userController.ts`, `publicController.ts` | `User` |

Alerts, disaster reports, SOS, and rescuer operations are not separate API modules yet. Those controllers and schemas will be added when the features are built.

## Uploads

Verification documents are stored outside `src/`, in the directory set by `PRIVATE_STORAGE_DIR` (default `backend/storage/private-documents`). That folder is gitignored. It is not under `src/uploads` because TypeScript compiles `src/` into `dist/`, and private documents must stay out of the build output and out of git.

Multer still accepts files in memory in `middleware/upload.ts`. `services/storageService.ts` writes them to the private directory after validation.

## Commands

```bash
npm install
npm run dev          # tsx watch src/server.ts
npm run typecheck    # tsc --noEmit
npm test             # vitest
npm run build        # tsc
npm run seed:admin   # creates the initial administrator from .env
```

Copy `.env.example` to `.env` and set `MONGODB_URI` plus the JWT secrets before starting the server.
