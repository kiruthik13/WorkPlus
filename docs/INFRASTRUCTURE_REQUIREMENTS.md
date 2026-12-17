# WorkPulse Infrastructure & Capacity Requirements

> **Note:** Hardware figures below are engineering capacity estimates for planning and IT sizing; actual production capacity must be validated via controlled load testing on approved internal hardware.

| Deployment Tier | Concurrent Users | Total vCPU | RAM | Fast SSD / NVMe | Attachment Volume |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Internal Pilot** | 10–25 | 2 vCPU | 4 GB | 40 GB | 20 GB |
| **Small / Medium** | ~50 | 4 vCPU | 8 GB | 80 GB | 50 GB |
| **Department / Growth** | ~100 | 6 vCPU | 16 GB | 150 GB | 100 GB |
| **Enterprise Scale** | ~250 | 8–12 vCPU | 32 GB | 300 GB | 250+ GB |

## Service Allocation Notes
- **PostgreSQL (`supabase/postgres:15.8.1.044`):** 40–50% of host RAM (`shared_buffers` ~25% RAM).
- **NestJS API (`workpulse-api`):** 1–2 vCPU, 1–2 GB RAM, `pg.Pool` `max: 20` connections.
- **Supabase GoTrue + Storage + Kong + Nginx:** 1–2 vCPU, 2–3 GB RAM combined.
- **Backup Storage:** Separate encrypted mount sized at >= 3x primary DB + attachment volume.
