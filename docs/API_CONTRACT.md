# AuditFlow API Contract (v1.0)

This document defines the interface between the Frontend (TypeScript) and Backend (Rust/Tauri). 
Adherence to this contract is mandatory to prevent "missing key" runtime errors and parameter mismatches.

## 1. Naming Convention Strategy

### Frontend (TypeScript)
- **Invoke Keys**: MUST use `camelCase`.
- **Reasoning**: This is the JavaScript standard and aligns with how Tauri deserializes arguments into Rust.

### Backend (Rust/Tauri)
- **Function Arguments**: MUST use `snake_case`. 
- **Structs (DTOs)**: If a struct is used as an argument, it MUST be annotated with `#[serde(rename_all = "camelCase")]`.
- **Reasoning**: Rust idiomatic style is `snake_case`. Tauri automatically maps `camelCase` JS keys to `snake_case` Rust arguments.

---

## 2. Parameter Mapping Guide

| Concept | Frontend Key (JS) | Backend Argument (Rust) |
| :--- | :--- | :--- |
| Project ID | `projectId` | `project_id` |
| Project Type | `projectType` | `project_type` |
| Session ID | `sessionId` | `session_id` |
| File Path | `filePath` | `file_path` |
| Selection ID | `signalId` | `signal_id` |
| Start Date | `periodStart` | `period_start` |
| End Date | `periodEnd` | `period_end` |
| Review Status | `status` | `status` |

---

## 3. Command Definition Registry (Selected)

| Command | Args (Frontend Keys) |
| :--- | :--- |
| `get_audit_issues` | `{ projectType: string }` |
| `get_dashboard_summary`| `{ projectId: string }` |
| `upload_audit_file` | `{ projectType: string, filePath: string }` |
| `run_audit_analysis` | `{ projectType: string, enableMasking: boolean, targetFileIds?: string[] }` |
| `create_audit_session` | `{ projectId: string, name: string, periodStart: string, periodEnd: string, includedObjectTypes: string }` |
| `promote_risk_v2` | `{ sessionId: string, signalId: string }` |
| `acknowledge_session_report` | `{ sessionId: string, reviewerName: string }` |
| `close_audit_session` | `{ sessionId: string }` |

---

## 4. Maintenance Rule
- **No Shadow Changes**: Any change to a parameter name in Rust REQUIRES an immediate update to this document and the corresponding Frontend `safeInvoke` call.
- **Fail Fast**: Use explicit types in TypeScript to catch key mismatches during compilation where possible.
