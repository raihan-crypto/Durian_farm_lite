# Security, Authentication & Authorization Specification

> **Status**: `VERIFIED` (Disinkronkan dari audit keamanan aktual `durian-farm-api` @ `e1cd11c` pada `2026-11-25`; Verdict: `APPROVED WITH OBSERVATIONS` — terdapat 8 temuan backlog `SEC-01` s/d `SEC-08`)

## Daftar Dokumen

- [`RBAC_AND_SECURITY_MATRIX.md`](./RBAC_AND_SECURITY_MATRIX.md) — Matriks RBAC aktual (5 role aktif + 3 legacy, 27 permissions), `RoleHierarchyService`, `TerritoryScopeService`, kontrol keamanan terverifikasi, dan backlog `SEC-01` s/d `SEC-08`.
- [`WEB_LOGIN_SESSION_SPEC.md`](./WEB_LOGIN_SESSION_SPEC.md) — Spesifikasi dan implementasi sesi aktif web idle 15 menit serta pemulihan tanpa kredensial melalui cookie `HttpOnly` status login harian sampai pukul 23.59.59 `Asia/Jakarta`; logout manual mencabut status harian di semua tab.

## Referensi Baseline

- Security Sprint 1 (`RSK-01` s/d `RSK-08`) — commit `ab30642` di `durian-farm-api`.
- Security Sprint 2 (`VULN-01` s/d `VULN-08` + post-audit fixes & QR deactivation micro-fix) — commit `e1cd11c` di `durian-farm-api`.
- Laporan Audit Phase 2: [`../development/PHASE_2_SECURITY_AUDIT.md`](../development/PHASE_2_SECURITY_AUDIT.md).
- Tata kelola keamanan umum: [`../../standards/SECURITY_GOVERNANCE.md`](../../standards/SECURITY_GOVERNANCE.md).
