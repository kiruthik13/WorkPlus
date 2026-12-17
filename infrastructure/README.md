# WorkPulse Intranet Infrastructure

This directory contains the deployment-ready self-hosted Supabase + NestJS Docker Compose stack, internal Nginx HTTPS reverse proxy, encrypted backup/restore scripts, and Prometheus monitoring configuration.

- **Important:** Do **not** start or deploy containers onto company infrastructure without IT approval.
- **No Public Exposure:** Only `intranet-proxy` binds port `443` on the approved `INTRANET_BIND_IP`. PostgreSQL, GoTrue, Storage, and Kong remain on the `internal: true` Docker network.
- **Secrets:** Copy `infrastructure/intranet/.env.example` to `infrastructure/intranet/.env` (gitignored) before running.
