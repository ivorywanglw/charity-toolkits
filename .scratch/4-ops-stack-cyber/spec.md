# Spec: Toolkit 4, Ops, Stack & Cyber Readiness

## Problem Statement

A small charity with no IT staff depends on an outside IT supplier and cannot tell whether that supplier does the basics. Nobody knows what to ask or what a good answer sounds like. In [the government's 2025/26 survey](https://www.gov.uk/government/statistics/cyber-security-breaches-survey-20252026/cyber-security-breaches-survey-20252026), 25% of charities had experienced phishing in the past year, but only 9% had reviewed the cyber risks of their immediate suppliers.

Two smaller worries sit beside this one: paying for software that nobody needs or that no longer gets security updates, and not knowing what to do with a suspicious message.

## Solution

The person who looks after IT sends the supplier six plain questions, compares each reply with a good answer and the warning signs, and prints one page for the trustees.

Two supporting tools sit below it. The software list shows renewals, spare seats, possible overlaps, charity prices and unsupported software. The message check asks six questions and ends in a safe next step.

## User Stories

1. As an office manager with no IT background, I want to know what to ask our supplier, so that I can start the conversation.
2. As an office manager, I want to copy the questions into an email, so that sending them takes a minute.
3. As an office manager, I want an example of a good answer and the warning signs, so that I can judge the reply.
4. As an office manager, I want "not sure" to be a full answer with a next step, so that I do not have to pretend.
5. As an office manager, I want to record what the supplier promised and by when, so that I can follow it up.
6. As a trustee, I want one printed page in plain English, so that the board can discuss it.
7. As a trustee, I want the page to show when an answer was marked good without a reply, so that I am not falsely reassured.
8. As an office manager, I want to see which contracts renew soon and the last day to cancel, so that we do not pay for another year by accident.
9. As an office manager, I want to import our software from a spreadsheet and be told what was not read, so that I can trust the list.
10. As an office manager, I want to be asked whether we need two tools that may do the same job, so that I can decide for myself.
11. As an office manager, I want to know which charity prices we may qualify for, with a link to the conditions, so that we do not overpay.
12. As an office manager, I want software that no longer gets security updates pointed out, so that we replace it.
13. As an office manager, I want to know that no warning does not mean supported, so that I do not rely on a gap in the list.
14. As a volunteer on a shared inbox, I want to be told what to do with a suspicious message, so that I do not have to decide whether it is real.
15. As a volunteer, I want every warning sign kept on screen even after someone confirms the message, so that a scammer's confirmation cannot clear it.
16. As a volunteer who is rushing, I want my answers shown with the result, so that I can correct a wrong click.
17. As a manager, I want a note I can forward when money or personal details are involved, so that a second person checks.
18. As an office manager, I want everything kept in our own browser with a backup I can download, so that supplier details stay private.
19. As an office manager, I want deleting a supplier to delete their replies everywhere, so that deleting is real.
20. As a charity, I want to export confirmed facts in the shared format, so that another tool can read them.

## Implementation Decisions

- The supplier check leads. The home page has one main action, and the other tools sit below it.
- Six questions first, and more only for those who want them. Most come from Supplier Check-Up, under its MIT licence. Its server is not used, because it has no sign-in.
- The message check follows fixed rules. It never says that a message is safe, and its mildest result is never green or blue. No message text is collected.
- Overlap is a question and not a finding. The toolkit compares the job a tool does, not its features.
- Prices say "you may qualify" and link to the conditions. The page says so when a source does not mention the UK.
- Support dates come from the makers' own pages. The list is partial, and the page says so whether or not it finds something.
- Records stay in the browser. Export history holds no words that a person typed. Exports follow the shared rule for withdrawn records.

## Testing Decisions

- A good test follows a person's answers and checks what they are told to do next.
- Two seams. The first is the built site in a browser. The second is the pure rules behind the message check, because every combination of answers must be tried.
- Spreadsheet reading uses the shared set of real-looking test files with their expected answers.
- Prior art: the message check test over all combinations, the shared file tests, the summary and export tests, and the browser suite in both screen sizes.

## Out of Scope

- Scanning or monitoring systems, or certifying a supplier.
- Rebuilding what the National Cyber Security Centre already offers free. Link to its [Cyber Action Toolkit](https://www.ncsc.gov.uk/cyberactiontoolkit).
- Supplier accounts, or one answer shared by many charities.
- Peer reviews of software, until charities offer some.
- Digests of cyber advisories, a Cyber Essentials comparison and a record of online abuse. All were in the first plan. Each needs its own spec if the trial shows demand. The abuse record also needs a conversation with the organisation that raised it, because it would hold distressing personal material.

## Further Notes

This toolkit answers the hack day's IT Provider Check Up challenge, and takes in Tech Stack Optimiser, Tech Library and Scam Spotter as supporting tools.
