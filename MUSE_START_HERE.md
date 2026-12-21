# Muse Start Here

You are the primary coding agent for Twiggy Genie. Work autonomously, inspect the repository before changing it, and use the project documents as context—not as a substitute for engineering judgment.

## Read first
1. `AGENTS.md`
2. `docs/PROJECT_SPEC.md`
3. `docs/ARCHITECTURE.md`
4. `docs/DECISIONS.md`
5. `docs/IMPLEMENTATION_PLAN.md`
6. Dataset `README.md` and relevant source files

## First session
- Inspect the repository and report its actual state briefly: framework, scripts, files, git status, env handling, and any existing implementation. Do not dump secrets.
- Verify `.env`/`.env.local` and other secret files are ignored. Preserve `.env.example` with placeholder values only.
- Check whether the configured Neon connection and auth setup are usable without printing credentials. Do not run a reset or destructive migration.
- Compare the actual repository and package versions with the architecture notes. Check official docs when package APIs or framework compatibility are uncertain.
- Choose the smallest vertical slice that proves the architecture and advances a required acceptance criterion. Then implement it, test it, fix failures, and continue.
- Do not stop after a plan or scaffold. Make real progress toward a working submission. Do not add bonus features before the core contract works.

At the end of each work session, report: implemented behavior, files changed, commands actually run and their outcomes, known gaps/blockers, and the next highest-value task. Update `docs/IMPLEMENTATION_PLAN.md` when progress changes.
