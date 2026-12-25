# Spec: Toolkit 1, Place, Partnerships & Funding

## Problem Statement

A small charity spends scarce time applying to funders who are closed, have narrowed their criteria or only fund organisations they already know. It learns this late, after reading long guidance or writing the application. In [IVAR's 2026 survey](https://www.civilsociety.co.uk/news/charities-describe-applying-for-funding-as-soul-destroying-in-new-report.html), 84% of charities were significantly affected by more competition, 69% by narrower eligibility and 61% by funders pausing or closing. The survey was self-selected, so treat it as a sign of the problem and not its exact size.

Two smaller questions sit beside this one. Who nearby could we apply with or work with? What does our area need?

## Solution

Funding opens first. The charity describes itself and what it needs money for, and the toolkit helps it rule funders **out**: closed, paused, invitation-only, or with a rule that it does not meet. Each answer names the rule, the source and the date it was checked. What is left goes on a list of things to verify before applying.

Two supporting views give the application its substance. Partners compares possible partners on facts. Area picture shows what an area needs and who already works there.

## User Stories

1. As a fundraiser, I want to see first which funders are not worth my time, so that I do not write applications that cannot succeed.
2. As a fundraiser, I want each funder marked open, upcoming, paused, closed, invitation-only or unknown, so that I know where I stand.
3. As a fundraiser, I want to see the rule that I fail, in the funder's own words, so that I can judge whether it is right.
4. As a fundraiser, I want the date each funder was last checked, so that I do not trust an old answer.
5. As a fundraiser, I want an out-of-date check to stop ruling a funder out, so that I do not miss one that has reopened.
6. As a fundraiser, I want to see who has funded similar charities, how often, how much and how recently, so that I can judge the fit.
7. As a fundraiser, I want past awards labelled as history, so that I do not mistake them for an open fund.
8. As a fundraiser whose request is far from a funder's usual award, I want a prompt to check, so that I can ask for a sensible amount or move on.
9. As a fundraiser, I want to save a funder with what I still need to verify, so that I can finish later.
10. As a fundraiser, I want deadlines in my calendar, so that I do not miss one.
11. As a fundraiser with too few results, I want to know which filter removed the most, so that I can relax the right one.
12. As a charity outside London, I want award history for my part of the UK, so that national funders are described fairly.
13. As a charity manager, I want to shortlist any number of possible partners, so that I am not held to three.
14. As a charity manager, I want partners side by side on purpose, size, place and income, so that I can prepare a real conversation.
15. As a charity manager, I want to see why an organisation might fit and what is unknown, so that similarity alone does not persuade me.
16. As a charity manager, I want a quick way to check whether two boards share trustees, so that I notice a link without the toolkit handling names.
17. As a charity manager, I want to click an area and read its figures with their sources, so that I can describe local need in an application.
18. As anyone reading a figure, I want missing data shown as missing, so that I never read it as zero.
19. As someone signposting a person, I want every listed service to have a way to contact it and a last-checked date, so that I do not send them to a dead end.
20. As someone who finds a wrong listing, I want to report it, so that the next person is not misled.
21. As someone in an area with no service feed, I want to read "no feed here", so that I do not conclude that there are no services.
22. As a charity, I want a clear statement of which register each fact came from, so that I can correct it at source.

## Implementation Decisions

- Three views in this order: Funding, Partners, Area picture. They share one search bar for purpose, place and size.
- Only two things can rule a funder out: a reviewed programme page whose check is still in date, or a register status such as removed. Award history only prompts a question.
- A match is never presented as eligibility.
- Award data covers the whole UK and ships as static files. There is one source for award links, not two. Double-published awards are removed, and individual recipients are left out.
- Charity details come from the three official registers, copied into the app's own database with one command. Every result shows the date of the copy. The register's trustee file, which names people, is never downloaded.
- Purpose tags help to rank results and never exclude one, because many are assigned by machine.
- Trustees in common are counts made in advance, for London charities only. Any other pair is shown as not compared, never as none, with links to where each regulator lists the trustees.
- Area data is cut to the measures that support a funding or partnership decision. A registered address is not treated as the place where a charity works.
- Services load from Open Referral UK feeds. Coverage is thin, so filters appear only where enough records hold the field, and gaps are stated.
- The `Ask` and `Explain` chat tools, the limit of three partners, the hidden Place switch and the separate grants page are retired.
- The toolkit stays AGPL-3.0-or-later, because the code it grew from is.

## Testing Decisions

- A good test states a charity's situation and checks what the person is told. It does not check how a score was reached.
- Two seams. The first is the running app in a browser, for each of the three views. The second is the function that takes a charity's facts, reviewed programmes and today's date and returns what is ruled out and why. It has too many combinations to test on screen.
- Data scripts are tested on small invented cases, including missing values and duplicates.
- Prior art: the existing funding, funding-data and place test suites, and the browser suite.

## Out of Scope

- Writing applications, or a chat box.
- Accounts, team logs and alerts by email.
- Listing every UK fund. No open dataset shows which funds are open, so programmes are reviewed by hand.
- Resident referrals, casework or any personal data.
- Benchmarks against similar charities, and news feeds.
- A guide to statutory information holders, and need data for the whole UK. Both were in the first plan. Each needs its own spec if the trial shows demand.

## Further Notes

This toolkit grew out of the hack day's Charity Peer Finder challenge, and takes in the Signposting Directory challenge as a supporting layer. Funding moved to the front after the user research, because the evidence for that problem is much stronger than for partner finding.
