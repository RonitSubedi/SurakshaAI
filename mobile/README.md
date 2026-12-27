# SurakshaAI mobile

Expo SDK 58 app using Expo Router, React 19, TypeScript, NativeWind, and MapLibre with MapTiler.

## Commands

```bash
npm install
npx expo start
npx tsc --noEmit
npx expo lint
```

Set `EXPO_PUBLIC_API_URL` in `.env` (see `.env.example`). In Expo Go on a device, development builds use the LAN host from Expo when the configured URL is not a remote `https` address.

## Where code lives

Expo Router owns URLs. Files in `src/app/` are routes and navigators only. Each route re-exports a screen from `src/screens/`.

| Path | Role |
| --- | --- |
| `src/app/` | Expo Router routes for splash, authentication, verification, and admin approval |
| `src/screens/authentication/` | Splash landing screen, login, registration, password recovery, verification status |
| `src/screens/admin/` | Administrator approval of identity applications |
| `src/components/common/` | Header, status badges, document image |
| `src/components/cards/` | Upload card and sample-data notice |
| `src/components/forms/` | Fields, select modal, step indicator, registration wizard |
| `src/services/authentication/` | Auth API client |
| `src/config/api.ts` | API base URL, axios client, secure token storage |
| `src/context/` | Auth session |
| `assets/images/` | App icon, splash, and logos referenced by `app.json` |

Icons and splash images stay in `assets/` because `app.json` points there. They are not copied into `src/assets`.

There is no second navigation library. Victim and rescuer dashboards are not part of this published tree.
