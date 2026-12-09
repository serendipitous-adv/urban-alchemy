# Contributing to Urban Alchemy

Urban Alchemy is an open-source platform intended to support many interfaces and independently developed modules. Contributions should make that future easier without making today's working application harder to maintain.

## Start here

1. Read the [Platform Contract](./docs/PLATFORM_CONTRACT.md).
2. Read the [Module Development Guide](./docs/MODULE_DEVELOPMENT.md).
3. Find the module or shared service that owns the behavior you want to change.
4. Keep the change narrow enough to review and verify independently.

The current web client lives in `web/`. It uses TypeScript, Vite, and Supabase. We intentionally avoid adding frameworks or dependencies unless a concrete requirement justifies them.

## Local development

From the `web/` directory:

```sh
npm install
npm run dev
```

Before opening a pull request:

```sh
npm run build
```

The build runs TypeScript checking and the production Vite build. Pull requests affecting `web/**` also run the Lobby CI workflow.

## Contribution principles

- **Preserve working behavior.** Prefer incremental changes over broad rewrites or speculative abstractions.
- **Respect ownership.** Change a module's domain through that module's service/API, not by writing directly to another module's tables.
- **Reuse shared capabilities.** Use the existing identity, profile, progress, preference, notification, storage, and realtime services where appropriate.
- **Keep infrastructure replaceable.** Supabase is the current adapter, not a reason to spread provider-specific assumptions into every module.
- **Keep interfaces replaceable.** Domain rules belong in services and trusted backend operations, not in a particular screen or HTML template.
- **Treat security as part of the feature.** Schema changes need reviewed migrations, RLS, grants, and a clear trusted-write path.
- **Do not expose secrets.** Browser code may use the Supabase publishable key only. Never commit service-role keys, tokens, or credentials.
- **Verify the real user journey.** Include the relevant mobile and permission checks in the pull request description.

## Pull request checklist

- [ ] The change has one clear purpose and a bounded scope.
- [ ] Domain ownership and module boundaries are respected.
- [ ] Any schema change has an additive, ordered migration and matching TypeScript types.
- [ ] Authorization is enforced by trusted services/database policies, not just hidden UI.
- [ ] Loading, empty, error, and success states are handled where relevant.
- [ ] `npm run build` passes.
- [ ] The description explains how the change was verified, including mobile behavior where relevant.

## Proposing larger changes

For a new shared service, module boundary, dependency, or architectural abstraction, explain the concrete problem it solves and identify its first real consumer. Prefer a small proposal and one working example over a framework built for hypothetical future use.

New contributors should be able to improve one part of Urban Alchemy without first understanding or rewriting the entire application. That is the standard we are working toward.
