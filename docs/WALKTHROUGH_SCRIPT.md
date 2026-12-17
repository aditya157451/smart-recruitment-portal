# 5–10 minute walkthrough outline

A suggested order for the screen recording the brief asks for. Speak in your own words.

1. **Intro (30 s)** — what the app does, the stack, how to run it (`docker compose up --build`).
2. **Candidate flow (1.5 min)** — submit the form empty to show validation; fill it in with
   `docs/sample_resume.pdf`; show the reference ID; check status on `/status`.
   Optional: try a renamed `.txt` file to show the server rejects it.
3. **HR flow (2 min)** — sign in as HR; overview charts; filter applications by status and
   search a skill; open one; preview the resume; change status; add a remark; show history.
4. **Concurrency (45 s)** — open the same application in two tabs, change status in one, then in the
   other: show the conflict message. Explain the `version` column.
5. **Certificate (45 s)** — generate a demo certificate, preview, download the PDF; point out the
   DEMO banner and disclaimer.
6. **Admin (1 min)** — sign in as Admin; create an HR user; show the audit log; then show HR gets
   "Access denied" and a 403 from the API (Swagger or curl).
7. **Code tour (2 min)** — `deps.py` role guards, `storage.py` upload checks, the optimistic-lock
   `UPDATE` in `applications.py`, the migration file, and a run of `pytest`.
8. **AI bonus (30 s)** — generate a summary; stress it is advisory and never changes status.
9. **Limitations and next steps (30 s)** — from `docs/DECISIONS.md`.
