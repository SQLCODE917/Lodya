# Application Package Guidance

Read the repository `AGENTS.md`, then `docs/agent/architecture.md`, `docs/agent/domain.md`, and `docs/agent/testing.md` before changing this package.

Application services orchestrate domain behavior through ports. They must not depend on concrete adapters or transport concerns.
