# Test results

Run on 17 Dec 2026 against PostgreSQL 16 (Python 3.13, FastAPI 0.168, ReportLab 5.0, Node 22).

| Suite | Tests | Result |
| --- | --- | --- |
| Backend (Pytest) | 55 | all passed, 94% line coverage of `app/` |
| Frontend (Vitest) | 3 | all passed |
| Frontend typecheck (`tsc`) and production build | – | passed |

Commands: `cd backend && pytest --cov=app` and `cd frontend && npm test && npm run typecheck && npm run build`.

The test database is migrated with Alembic at the start of the run (`downgrade base` then `upgrade head`), so the migration itself is tested too. Tables are emptied between tests.

## What is covered

| Area | Examples |
| --- | --- |
| Success paths | submit + reference ID, list/search/filter/sort/paginate, detail, status change with history, remarks, resume download, analytics counts, certificate preview/PDF, AI summary, user creation |
| Validation failures | invalid name/email/phone/qualification/experience, missing resume, empty remark, weak password, future certificate date, unknown enum values |
| Upload attacks | wrong extension, wrong content type, renamed non-PDF (magic bytes), corrupted PDF, oversized file, empty file, path traversal filename |
| Permissions | every protected route without login → 401; HR on every Admin route → 403; expired token; token signed with wrong key; token claiming admin for an HR user; deactivated user's token |
| Concurrency | two parallel status updates on the same version → one 200, one 409, one history row |
| Business rules | duplicate pending application → 409, same status → 400, admin self-lockout → 400, AI never changes status, certificate text escaped |
| Rate limiting | apply and login limits return 429 |

## Backend test list

**tests/test_applications_public.py** (15)

- `test_submit_success_returns_reference_id`
- `test_reference_ids_are_unique`
- `test_invalid_fields_return_422_with_field_messages`
- `test_non_numeric_experience_is_rejected`
- `test_missing_resume_is_rejected`
- `test_wrong_extension_rejected`
- `test_wrong_content_type_rejected`
- `test_renamed_non_pdf_rejected_by_magic_bytes`
- `test_corrupted_pdf_rejected`
- `test_oversized_file_rejected`
- `test_empty_file_rejected`
- `test_path_traversal_filename_is_neutralised`
- `test_duplicate_pending_application_blocked`
- `test_status_lookup_requires_matching_email`
- `test_apply_rate_limit`

**tests/test_auth_permissions.py** (24)

- `test_login_sets_httponly_cookie`
- `test_wrong_password_and_unknown_email_give_same_error`
- `test_inactive_user_cannot_login`
- `test_logout_clears_cookie`
- `test_protected_routes_require_login[/api/v1/admin/applications]`
- `test_protected_routes_require_login[/api/v1/admin/applications/1]`
- `test_protected_routes_require_login[/api/v1/admin/applications/1/resume]`
- `test_protected_routes_require_login[/api/v1/admin/analytics/summary]`
- `test_protected_routes_require_login[/api/v1/admin/certificates]`
- `test_protected_routes_require_login[/api/v1/admin/users]`
- `test_protected_routes_require_login[/api/v1/admin/audit-logs]`
- `test_expired_token_rejected`
- `test_forged_token_rejected`
- `test_role_claim_in_token_is_not_trusted`
- `test_hr_blocked_from_admin_only_functions[get-/api/v1/admin/users-None]`
- `test_hr_blocked_from_admin_only_functions[post-/api/v1/admin/users-body1]`
- `test_hr_blocked_from_admin_only_functions[patch-/api/v1/admin/users/1-body2]`
- `test_hr_blocked_from_admin_only_functions[get-/api/v1/admin/audit-logs-None]`
- `test_admin_can_create_hr_user_who_can_then_login`
- `test_duplicate_user_email_conflict`
- `test_weak_password_rejected`
- `test_admin_cannot_deactivate_self`
- `test_deactivated_user_token_stops_working`
- `test_login_rate_limit`

**tests/test_certificates_ai.py** (5)

- `test_generate_preview_and_download_certificate`
- `test_certificate_requires_staff`
- `test_certificate_validation`
- `test_html_in_name_is_escaped_in_certificate`
- `test_ai_summary_is_advisory_and_does_not_change_status`

**tests/test_dashboard.py** (11)

- `test_list_search_filter_and_paginate`
- `test_invalid_filter_value_rejected`
- `test_detail_and_missing`
- `test_status_change_records_history_and_audit`
- `test_same_status_is_rejected`
- `test_stale_version_gives_409`
- `test_concurrent_updates_only_one_wins`
- `test_add_remark`
- `test_resume_download_is_authorised_and_logged`
- `test_analytics_counts_come_from_database`
- `test_admin_audit_log_view`

## Frontend test list

**src/test/ApplyForm.test.tsx** (3)

- shows errors for empty required fields
- normalises phone numbers and rejects bad ones
- rejects negative experience

## Manual end-to-end check

Driven in headless Chrome: submit application → success screen with reference ID → status lookup → admin sign-in → overview charts → open application → AI summary → change status → add remark → generate certificate and preview → audit log → HR blocked from Users page → mobile layout. Screenshots (desktop 1366 px and phone 390 px) are in `docs/screenshots/`.
