# WorkPulse — Physical Android Acceptance Testing Guide (Windows)

## 1. Host & Expo Go Compatibility
- **Installed Native Modules:** `expo-file-system`, `expo-secure-store`, `expo-sharing`, `expo-splash-screen`, `expo-linear-gradient`, `react-native-gesture-handler`, `react-native-reanimated`, `react-native-safe-area-context`, `react-native-screens`, `react-native-svg` — all are bundled in **Expo Go (SDK 58)** for synthetic LAN development testing.
- **When a Custom Development Build (`internal-preview`) Is Required:** When testing against an internal HTTPS reverse proxy signed by a private enterprise Root CA (Expo Go does not trust custom internal CAs).
- **Local Workstation Status:** `java`, `adb`, `emulator`, `ANDROID_HOME`, and `docker` are not installed on this workstation; physical Android testing uses **Expo Go** over Wi-Fi or an `internal-preview` APK built via EAS when approved.

## 2. Exact Windows PowerShell Startup Commands

### Terminal 1 — Start NestJS Backend (Port `3001`)
```powershell
cd C:\Users\Kathik\Downloads\WorkPulse\backend
npm run build
npm run start:prod
```
Verify from PowerShell:
```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/v1/network/health
Invoke-RestMethod http://127.0.0.1:3001/api/v1/network/verify
```

### Terminal 2 — Start Expo in Live Backend Mode (`.env.local` Recommended)
`.env.local` (gitignored) persists your LAN configuration without storing any database passwords or service-role keys:
```dotenv
EXPO_PUBLIC_USE_BACKEND_API=true
EXPO_PUBLIC_ALLOW_NETWORK_SIMULATOR=false
EXPO_PUBLIC_API_URL=http://192.23.0.120:3001/api/v1
```
Then run:
```powershell
cd C:\Users\Kathik\Downloads\WorkPulse
npx expo start --lan --clear
```
*(Update `EXPO_PUBLIC_API_URL` in `.env.local` if your PC's Wi-Fi IPv4 changes. Use trusted HTTPS for production/staging; HTTP LAN preview is strictly for synthetic test data on an isolated local Wi-Fi network.)*

## 3. Synthetic Test Account Identifiers (Default Password = Employee Code)
- **CTO:** `arjunkumar.wp2601@gmail.com` (`WP-001`)
- **Manager 1:** `karthikraj.wp2602@gmail.com` (`WP-002`)
- **Team Lead (Backend):** `divyakrishnan.wp2605@gmail.com` (`WP-011`)
- **Team A Member (Backend):** `ajaymenon.wp2611@gmail.com` (`WP-101`)
- **Team B Member (Frontend):** `vigneshbabu.wp2613@gmail.com` (`WP-103`)

## 4. Step-by-Step 4-Role Manual Acceptance Checklist
1. **Network & Login:** Open app → verify Network Verification passes → confirm Quick Demo Access is **hidden** → sign in as **CTO** (`arjunkumar.wp2601@gmail.com` / `WP-001`).
2. **CTO:** Inspect CTO Dashboard → open Profile → **Enterprise Administration** → **Onboard New Employee** (verify validation & persistence) → **Audit Activity** → **Company Operational Settings** → Sign Out.
3. **Manager:** Sign in as `karthikraj.wp2602@gmail.com` (`WP-002`) → toggle **Management** / **My Work** → create a task & delegate → inspect Teams → Sign Out.
4. **Team Lead:** Sign in as `divyakrishnan.wp2605@gmail.com` (`WP-011`) → assign subtask to `ajaymenon.wp2611@gmail.com` → review submitted work (test **Request Rework** and **Approve**) → Sign Out.
5. **Team Member:** Sign in as `ajaymenon.wp2611@gmail.com` (`WP-101`) → start/pause/resume/stop Work Timer → submit task for review → submit Weekly Report → force-close & reopen app to confirm **SecureStore** session restoration and PostgreSQL persistence.
6. **Team Isolation:** Sign in as `vigneshbabu.wp2613@gmail.com` (`WP-103`, Team B) → verify Team A tasks and `/admin` routes are inaccessible.

## 5. Required Screenshots (Light & Dark Mode)
Capture actual device screenshots in both Light and Dark themes for: Login, Network Verification, CTO Dashboard, Manager (Management + My Work), Team Lead Dashboard, Member Focus Dashboard, Task List, Kanban, Calendar, Task Creation, Task Details, Team Workspace, People Directory, Organization Hierarchy, Review Inbox, Notifications, Weekly Report, Enterprise Admin Hub, Employee Onboarding, Audit Log, Settings, and Profile.
