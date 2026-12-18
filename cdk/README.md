# Infrastructure

This directory defines the components to be deployed to AWS.

See [`package.json`](./package.json) for a list of available scripts.

Formatting and linting use the same Guardian presets across the repository.
From the repository root, run `npm ci` to install the tools. Type-aware linting
also requires the CDK and page-runner dependencies to be installed.
Run `npm run lint:fix` and `npm run format` to apply fixes, or `npm run lint`
and `npm run format:check` to check without editing files.
