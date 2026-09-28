# Backend Package Guidance

Read the repository `AGENTS.md`, then `docs/agent/api.md`,
`docs/agent/network-contracts.md`, `docs/agent/adapters.md`,
`docs/agent/architecture.md`, and `docs/agent/testing.md` before changing this package.

Read `docs/agent/workbook-imports.md` before changing Workbook mapping or seed behavior.

Backend owns SQLite, HTTP, external mapping, and runtime composition.

Backend imports product code only from Core.
