# WorkPulse Internal Android Deployment & Offline-Internet Audit

## 1. Public-Internet Runtime Dependency Audit
- **Fonts & Icons:** Uses native system typography and bundled `lucide-react-native` / `react-native-svg` vector icons (zero external Google Fonts CDN calls).
- **Auth, Tasks, Reports, Storage:** Served 100% by the internal NestJS API (`EXPO_PUBLIC_API_URL`) and internal self-hosted Supabase services.
- **Push Notifications:** Core notifications are persisted in PostgreSQL and delivered via authenticated API polling/refetching (`useBackendApi`); Firebase Cloud Messaging / Expo Push are **not** required.
- **OTA Updates:** Disabled in intranet production (`eas.json` `internal-preview` / `production` profiles).
- **Build-Time vs Runtime:** `eas build` or local Gradle/Expo compilation requires build-time tooling dependencies, while the **installed Android app runtime** operates with zero public internet access.

## 2. EAS Build Profiles (`eas.json`)
- `development`: Custom dev client (`EXPO_PUBLIC_USE_BACKEND_API=true`, simulator allowed).
- `internal-preview`: Internal APK distribution (`EXPO_PUBLIC_USE_BACKEND_API=true`, `EXPO_PUBLIC_ALLOW_NETWORK_SIMULATOR=false`).
- `production`: Internal production distribution (`EXPO_PUBLIC_USE_BACKEND_API=true`, `EXPO_PUBLIC_ALLOW_NETWORK_SIMULATOR=false`).

## 3. Custom Enterprise CA Trust
Because Expo Go does not automatically trust custom internal CAs, deploy a custom Expo Development Build or `internal-preview` APK with the company CA installed via Android MDM or Android Network Security Config.
