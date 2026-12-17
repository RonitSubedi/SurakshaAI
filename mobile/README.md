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

Expo Router owns URLs. Files in `src/app/` are routes and navigators only. Each route re-exports a screen from `src/screens/`, so login, dashboards, and tabs keep the same paths.

| Path | Role |
| --- | --- |
| `src/app/` | Expo Router routes and layouts, including the user tab navigator |
| `src/screens/authentication/` | Splash, login, registration, password recovery, verification status |
| `src/screens/user/` | Victim dashboard screens |
| `src/screens/rescuer/dashboard/` | Rescuer dashboard |
| `src/screens/admin/` | Admin dashboard and verification review |
| `src/screens/public/` | Guest emergency portal |
| `src/components/common/` | Header, status badges, document image |
| `src/components/cards/` | Upload card and sample-data notice |
| `src/components/forms/` | Fields, select modal, step indicator, registration wizard |
| `src/components/maps/` | MapLibre native canvas and Expo Go web view |
| `src/components/navigation/` | User dashboard top bar |
| `src/services/authentication/` | Auth API client |
| `src/config/api.ts` | API base URL, axios client, secure token storage |
| `src/config/map.ts` | MapTiler style URL and geocoding |
| `src/context/` | Auth session and user dashboard state |
| `assets/images/` | App icon, splash, and logos referenced by `app.json` |

Icons and splash images stay in `assets/` because `app.json` points there. They are not copied into `src/assets`.

There is no second navigation library. Rescuer and admin screens that are not built yet are not stubbed.
