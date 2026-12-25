# charity-toolkits

Four independent toolkits for UK charities. See `README.md` for the layout, licences and commands.

**New work starts from a ticket.** If none covers what you are about to do, write one first. Review fixes on an open pull request belong to the ticket that pull request delivers.

Each toolkit solves one main problem. Before you add anything, check it against the toolkit's spec, including "Out of Scope".

## Agent skills

### Issue tracker

Specs and tickets are Markdown files in `.scratch/`. List them, and what can start now, with `node scripts/tickets.mjs`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels, plus `claimed` and `resolved`. See `docs/agents/triage-labels.md`.

### Domain docs

One glossary per toolkit, created when it is needed. See `docs/agents/domain.md`.
