# Model request ledger and OOMOL billing replay guide

The built-in `oomol-insight` source reads the configured Insight balance and billing-statistics endpoints from the Electron main process. It uses the active runtime session only in memory. The session never enters IPC, logs, release assets or the ledger.

A valid session produces an account quota snapshot and a billing-total reconciliation row. The Insight response currently does not provide a per-model price catalog, so the adapter records `price-unavailable` and leaves model cost settlement unavailable. Missing or expired sessions produce `source-needs-auth` and stop the replay before any billing request is issued.

The generic normalized billing source contract remains available for providers that expose versioned per-model prices, quotas and invoice reconciliation. No default prices or local estimates are used.
