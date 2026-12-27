---
name: system-design
description: Use when designing a system or infra before implementation.
version: 1.0.0
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags: [design, architecture, infrastructure, planning]
    related_skills: [plan, architecture-diagram]
---

# System Design

Write a thorough system/infra design **before any implementation**, when the user asks to "design thoroughly" (設計を徹底的に) or says "まだ実装に入らないで" (design only, no code).

Distinct from the `plan` skill: `plan` breaks an already-decided approach into bite-sized implementation tasks. This skill produces the *upstream* design — goals, tradeoffs, ADRs, open questions — no code, no task list.

## When to Use

Design-only work ahead of any code: the user asks to "design thoroughly", compares architecture options, or defers implementation. To turn a decided approach into implementation tasks, use the `plan` skill instead.

## Workflow

1. **Resolve decision forks with `clarify()` BEFORE writing.** A handful of forks (engine/library choice, tenancy model, who edits, domain scope) change the whole shape. Ask them as a single clarify() batch up front. Don't silently pick defaults — the user wants the answers, not a guess.
   - **On clarify() timeout, re-ask.** A timeout is ambiguous ("didn't answer" vs "didn't press Enter yet"). For high-stakes forks, re-ask rather than proceeding on assumptions — the user may simply not have submitted yet, and will be annoyed to find you guessed.
2. **Label every item Settled (`決定事項`) vs Open (`未確定事項`) separately.** Never present an assumption as a decision.
3. **Verify unfamiliar tech against primary docs** (architecture / storage / deployment pages), not just the README, so deployment-feasibility claims are grounded.
4. **Write `DESIGN.md`** (structure below) to a project dir: `/workspace/<project>/DESIGN.md`.
5. **Pair with an architecture diagram** using the `architecture-diagram` skill, wired to the same components/regions, then open it in the preview pane via `desktop_preview(action="open", url="/abs/path.html")`.
6. **End with a numbered open-questions list**, and recommend the ONE to resolve next — the one that unlocks the others (e.g. host choice, which determines the IaC provider).

## DESIGN.md structure

0. Settled decisions table (項目 / 決定 / 理由)
1. Goal / non-goals (explicit やらないこと)
2. System overview (ASCII diagram)
3. Infra design — host comparison table + recommendation, DB, media/CDN, image pipeline, network topology
4. Security — auth, roles, admin isolation, API keys, CORS, CSRF/rate-limit, secrets, WAF
5. Data model — collections, fields, relations, locale, workflow
6. Delivery flow — how a decoupled front-end consumes content
7. Ops — backup/DR (RPO/RTO table), migrations, logging/monitoring/alerting/SLO, cron
8. Horizontal-scaling / IaC — repo layout (monorepo vs template), IaC tool, secrets injection, CI/CD, new-project playbook
9. Risks / tradeoffs / lock-in (table: risk / impact / mitigation)
10. ADR log
11. Open questions
12. Roadmap (phases, explicitly no implementation yet)

## Pitfalls

- **Don't reuse `plan`'s task-by-task format.** A design doc is goals/ADR/tradeoffs, not "Task 1: write failing test". Mixing them buries the decisions the user asked for.
- **"Adjacent project supports X" ≠ "this project supports X."** A sibling/lib (e.g. TanStack Start) may deploy to a target (Cloudflare Workers) while the actual project's reference deployment is elsewhere (Node). Verify the *specific* project's deployment docs before promising feasibility.
- **Host choice and auth choice are the two most fork-prone, most consequential decisions.** Host determines IaC provider and billing; auth determines role/workflow depth. Resolve both before drafting infra/security sections.
- **Secrets in a dual-bundle config must be read lazily**, not at module scope, when the file is imported by both client and server bundles.
- **When a decision flips mid-design, sweep the WHOLE doc for the old choice.** A switch like Terraform→Pulumi leaves stale mentions beyond the section that named it — the settled table, the ASCII architecture diagram, the ADR log, the roadmap, and CLI snippets all repeat the term. After the edit, grep the doc for the old name and fix every occurrence, keeping only deliberate contrast/comparison mentions. In the same pass re-sync the settled-vs-open lists: promote newly-settled rows and drop resolved open questions.
