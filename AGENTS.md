# AuditFlow Agent Rules

## Response Style

- Always include a concise visualization section when reporting project status, monitoring results, architecture, workflows, risks, or implementation progress.
- Prefer Mermaid diagrams for flows, dependencies, and state transitions.
- Prefer compact tables for health checks, test results, risks, and next actions.
- Keep visualizations practical and decision-oriented; do not add decorative diagrams that obscure the main answer.
- If the user asks a very small factual question, include at least a tiny status table or one-line visual summary when useful.

## Project Monitoring

- Keep `live_dashboard/project_monitor.html` current during AuditFlow work.
- After meaningful code, test, baseline, or documentation changes, run `powershell -ExecutionPolicy Bypass -File scripts/update_project_monitor.ps1` from the repository root.
- For active Antigravity sessions, use `powershell -ExecutionPolicy Bypass -File scripts/update_project_monitor.ps1 -Watch` to refresh the dashboard continuously.
- Treat the monitor as the user's at-a-glance cockpit: show Git state, changed files, recent activity, validation status, and immediate next actions.
