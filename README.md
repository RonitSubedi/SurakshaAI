# SurakshaAI

AI-assisted disaster information verification with alerts. SurakshaAI is a BIT final-year project with an Expo mobile app, an Express API, and a separate area for later Kaggle notebook work on the CrisisMMD dataset.

People register as a victim (user) or a rescuer, upload identity documents, and wait for an administrator to approve them. Approved accounts open the dashboard for their role. Administrator accounts are created with a seed script, not through public registration.

## Objectives

- Let victims and rescuers create accounts and sign in securely.
- Verify identity before a victim or rescuer dashboard is opened.
- Give administrators a separate dashboard to review applications.
- Keep disaster-report and AI model work ready to continue after authentication.

## Technology

| Part | Stack |
| --- | --- |
| Mobile | Expo SDK 58, React Native, React 19, TypeScript, Expo Router, NativeWind, MapLibre, MapTiler |
| API | Node.js, Express, TypeScript, JWT, Zod, bcrypt, Multer |
| Database | MongoDB with Mongoose |
| AI (later) | Kaggle notebooks, Python, scikit-learn, CrisisMMD v2.0 |

## Project structure

```
SurakshaAI/
├── mobile/          Expo app
│   ├── src/app/     Expo Router routes and navigators
│   ├── src/screens/ Login, registration, and dashboards
│   ├── assets/      Logo, icon, and splash images
│   └── .env.example
├── backend/         Express API
│   ├── src/         MVC API (routes, controllers, models, middleware)
│   └── .env.example
├── ai/              Kaggle notebook outlines. No dataset or model weights.
└── docs/            Diagrams and project reports
```

Screen components live in `mobile/src/screens`. Files in `mobile/src/app` re-export them so Expo Router remains the only navigation system.

## User roles

| Role | How the account is created | After sign-in |
| --- | --- | --- |
| User (victim) | Public registration with citizenship images | Verification screen until an admin approves the account, then the user tabs: Home, Alerts, Map, Reports, Profile |
| Rescuer | Public registration with citizenship and organisation documents | Verification screen until approval, then the rescuer dashboard |
| Admin | `npm run seed:admin` in `backend` | Admin dashboard |

Public registration always stores `role` as `user` or `rescuer` and `verificationStatus` as `pending`. A client cannot submit `role: admin`.

Suspended accounts cannot sign in.

## Authentication workflow

1. The splash screen restores a saved session from secure storage, or opens sign-in.
2. Sign-in accepts an email address or phone number. The API checks the password with bcrypt and returns an access token, a refresh token, and the user profile.
3. The app stores tokens in Expo SecureStore on a device, or in `localStorage` on web.
4. The app opens the screen for that role and verification status. It does not trust a role chosen on the device.
5. Expired access tokens are refreshed once. If refresh fails, the session ends and the app returns to sign-in.
6. Logout revokes the refresh token on the server and clears local tokens.
7. Forgot password emails a 6-digit code when SMTP is configured. If SMTP is left blank, or sending fails outside production, the API returns the code so it can be shown in the app. Reset then requires the code and a new password.

Protected mobile screens send people who are signed out back to sign-in. The user tab layout allows only the `user` role. The rescuer dashboard allows only an approved rescuer. The admin dashboard allows only an admin. The API repeats those checks with JWT middleware and role checks.

## MongoDB

Use MongoDB Atlas or a local MongoDB server. Put the connection string in `backend/.env` as `MONGODB_URI`. The database name in the example is `surakshaai`.

The API stores users, rescuers, and administrators in one `User` collection. The `role` field distinguishes them. Rescuer organisation details are on `rescuerProfile`. Verification uploads are described in `VerificationApplication` and the files themselves are stored on disk under `backend/storage/`, which is not committed.

## Environment variables

Copy the examples and edit the copies. Do not commit `.env` files.

```bash
cd backend
copy .env.example .env
```

```bash
cd mobile
copy .env.example .env
```

On macOS or Linux, use `cp` instead of `copy`.

### Backend (`backend/.env`)

| Variable | Purpose |
| --- | --- |
| `PORT` | API port. Default `5000` |
| `NODE_ENV` | `development` locally |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_ACCESS_SECRET` | Secret for access tokens. Use a long random value |
| `JWT_REFRESH_SECRET` | Secret for refresh tokens. Use a different long random value |
| `JWT_ACCESS_EXPIRES_IN` | Access token lifetime, for example `15m` |
| `JWT_REFRESH_EXPIRES_DAYS` | Refresh token lifetime in days |
| `PRIVATE_STORAGE_DIR` | Folder for identity documents. Default `./storage/private-documents` |
| `DOCUMENT_RETENTION_DAYS` | Retention metadata for uploaded documents |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | Optional password-reset email. Leave the host blank to show the reset code in the app |
| `ADMIN_FULL_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_PHONE` | Used only by `npm run seed:admin` |

Change `ADMIN_PASSWORD` before seeding. The value in `.env.example` is a placeholder.

### Mobile (`mobile/.env`)

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | API base URL, for example `http://localhost:5000` |
| `EXPO_PUBLIC_MAPTILER_API_KEY` | MapTiler key for the map. Use your own key |
| `EXPO_PUBLIC_MAPTILER_STYLE_ID` | MapTiler style, for example `streets-v2` |

`EXPO_PUBLIC_` values are bundled into the app. Do not put JWT secrets or the MongoDB password in the mobile `.env`.

On a physical device with Expo Go, a non-HTTPS development URL is rewritten to the computer address Expo is using, on the same port. A simulator or web browser on that computer can keep `http://localhost:5000`. An Android emulator that cannot reach `localhost` should use `http://10.0.2.2:5000`.

## Run the application

Use two terminals from the project root.

Backend:

```bash
cd backend
npm install
npm run seed:admin
npm run dev
```

The API listens on `http://localhost:5000`. `GET /health` returns `{ "success": true }` when the process is up. The seed command is only required the first time, or when you want to create the administrator again.

Mobile:

```bash
cd mobile
npm install
npx expo start
```

Open the project in Expo Go, an emulator, or the web bundler from that terminal.

## Testing

Backend unit and integration tests use an in-memory MongoDB server. They do not use your Atlas database or your SMTP password.

```bash
cd backend
npm run typecheck
npm test
```

Mobile:

```bash
cd mobile
npx tsc --noEmit
npx expo lint
```

Manual authentication check:

1. Start the API and the app.
2. Register a user and a rescuer. Both should land on the verification status screen, not a dashboard.
3. Sign in as the seeded admin and approve each application from the admin dashboard.
4. Sign in again as the user. Home, Alerts, Map, Reports, and Profile should open.
5. Sign in as the approved rescuer. The rescuer dashboard should open.
6. Sign out. The sign-in screen should show, and reopening the app without a stored token should not reopen a dashboard.
7. Try a wrong password. The API should reject it and the form should show the error.

## AI notebooks

Model training is done later on Kaggle. See `ai/README.md`. Dataset files and trained weights are gitignored.
