# WorkPulse Intranet Architecture

## 1. End-to-End Topology (Zero Public Internet Required)

```mermaid
flowchart LR
    Mobile["WorkPulse Android / Mobile App"] -->|"HTTPS 443 (Company Wi-Fi / LAN)"| Proxy["Nginx Internal TLS Proxy"]
    Proxy -->|"HTTP :3001 (intranet_edge)"| API["NestJS Modular Monolith API (workpulse-api)"]
    API -->|"PostgreSQL :5432 (workpulse_runtime + SET LOCAL ROLE workpulse_app)"| DB["Self-Hosted PostgreSQL 15.8.1"]
    API -->|"HTTP :8000 (internal_services)"| Kong["Internal Kong Gateway"]
    Kong --> Auth["Supabase GoTrue Auth v2.164.0"]
    Kong --> Storage["Supabase Storage API v1.11.13"]
    Storage --> Volume["Persistent Private Storage Volume"]
```

## 2. Environment Separation

| Environment | Database | Auth | Network Guard | Mock / Demo UI |
| :--- | :--- | :--- | :--- | :--- |
| **Demo** | Synthetic in-memory / AsyncStorage | Simulated | `MockNetworkAccessService` (dev only) | Enabled |
| **Cloud Development** | Supabase `tfusbdsbuymzbbintpsk` | Supabase Auth (14 synthetic users) | `BackendNetworkAccessService` | Disabled when `EXPO_PUBLIC_USE_BACKEND_API=true` |
| **Intranet Staging** | Self-hosted Postgres (`compose.yaml`) | Self-hosted GoTrue | `IntranetGuard` + Nginx TLS | Disabled |
| **Company Production** | Approved internal Postgres | Approved internal GoTrue + enterprise accounts | Firewall/VLAN + `IntranetGuard` + Nginx TLS | Disabled (fail closed) |
