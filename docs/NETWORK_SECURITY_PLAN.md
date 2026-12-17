# WorkPulse Network Security, Firewall & Internal HTTPS Plan

## 1. Network Segmentation & Port Matrix

| Source Segment | Destination | Port / Protocol | Policy |
| :--- | :--- | :--- | :--- |
| **Employee Wi-Fi / LAN** | `intranet-proxy` (`workpulse-api.company.internal`) | `443 / TCP (HTTPS)` | **ALLOW** |
| **Guest Wi-Fi / Internet / Cellular** | `intranet-proxy` | `443 / TCP` | **DENY** |
| **Employee Wi-Fi / LAN** | `postgres` (`5432`), `kong` (`8000`), `auth` (`9999`), `storage` (`5000`) | Any | **DENY** (Internal Docker network `internal: true`) |
| **Admin Management VLAN** | Host SSH / Monitoring | `22 / TCP` (restricted) | **ALLOW (Admins only)** |

## 2. Security Controls
- **No SSID-only Trust:** `NetworkAccessProvider` + `BackendNetworkAccessService` verifies live reachability and `WORKPULSE_SERVER_IDENTITY` against `/api/v1/network/verify`, failing closed when unreachable.
- **No Spoofed Headers:** `IntranetGuard` inspects `req.socket.remoteAddress`, never trusting arbitrary `X-Forwarded-For` headers from clients.
- **Internal CA Trust on Android:** Production Android devices must trust the company Root CA (installed via MDM or Android Network Security Config in a custom Expo development/production build — Expo Go does not automatically trust custom enterprise CAs).
- **No Public Tunnels:** Ngrok, Cloudflare Tunnels, and public port forwarding are strictly prohibited.
