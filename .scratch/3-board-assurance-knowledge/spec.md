# Spec: Toolkit 3, Board, Assurance & Knowledge

## Problem Statement

A trustee often cannot tell what the law requires, what the regulator expects and what the board may choose for itself. Many do not know that they are unsure. In [the Charity Commission's 2026 survey](https://www.gov.uk/government/publications/research-into-public-trust-in-charities-and-research-with-charity-trustees-2026/research-with-trustees-2026), 99% of trustees were confident in their role, but only 33% answered correctly on when a trustee can be a paid employee.

The charity's own rules add to this. Policies go out of date, and a new trustee has to piece together how the board works.

## Solution

A trustee starts from a situation, such as "we want to pay a trustee for work", and sees three things side by side: what the board **must** do, what is **expected**, and what the charity's **own** documents say. Every line from the regulator shows its exact words.

The toolkit also keeps one list of the charity's documents with review dates, and prints a one-page introduction for a new trustee.

## User Stories

1. As a trustee facing a decision, I want to start from my situation, so that I do not have to read the whole guidance.
2. As a trustee, I want legal duties kept apart from good practice, so that I know where the board has a choice.
3. As a trustee, I want the regulator's exact words under each line, so that I can check the summary.
4. As a chair, I want our own rules beside the national ones, so that the board follows both.
5. As a trustee, I want the governing document shown as binding and policies as changeable, so that I do not treat them alike.
6. As a trustee, I want to search in everyday words and with spelling mistakes, so that I find the topic anyway.
7. As a trustee whose search finds nothing, I want to be told which word is missing and still see the topics, so that I am not stuck.
8. As a trustee of a very small charity, I want to see which duties depend on income or registration, so that I do not follow rules meant for others.
9. As a treasurer, I want to know whether this year's accounts need an independent examination or an audit, so that I can arrange one in time.
10. As a treasurer whose year ended before 30 September 2026, I want the old limits, so that I am not given the wrong answer.
11. As a secretary, I want one list of our documents with owners by role and review dates, so that nothing is forgotten.
12. As a secretary, I want reviews spread over the year, so that they do not all land in one meeting.
13. As a secretary, I want to import the list I already have, so that I do not retype it.
14. As a secretary, I want reminders in my calendar, dated in the future, so that they can remind somebody.
15. As a secretary, I want a review recorded in one window kept when I save in another, so that our history is right.
16. As a chair, I want a one-page introduction for a new trustee, chair or treasurer, so that they start well.
17. As a new trustee, I want eligibility checked before I start, so that nobody acts who may not.
18. As a trustee, I want to print one topic for a meeting with its limits on it, so that the paper does not mislead.
19. As a charity, I want what we type to stay in our browser and to be able to delete all of it, so that we stay in control.
20. As someone who mistypes a name into a role, I want to be warned, so that the records name posts and not people.
21. As a trustee outside England and Wales, I want to be told that this does not cover me, so that I look elsewhere.

## Implementation Decisions

- A rule is "must" only when its source says so and defines the word, or when it carries a caution that explains the doubt. Where the regulator's guidance and the Act disagree, the Act decides the label and the caution shows both.
- Guidance is a dated copy of Charity Commission and GOV.UK pages, one best source for each question. The build fails if a quotation differs from it. No check can tell whether our plain sentence is fair, so a person reviews every change to one.
- The Charity Governance Code is all rights reserved. Its principles are named and linked, never copied.
- Records hold documents and roles, never people. They stay in the browser. Exports follow the shared rule that deleted words are not repeated.
- The accounts check asks for the year end and an income band, and one more question about assets where it matters. It says what the governing document, a funder or company law may add.
- The three layers are told apart by shape and word as well as colour, and still differ in a black and white print.
- The charity register is not used to fill in answers. For this purpose it is too often blank or out of date.

## Testing Decisions

- A good test asks a trustee's question and checks the answer and its source.
- Two seams. The first is the built site in a browser, including print and accessibility. The second is the rules check that runs in the build, which compares every quotation and label with the guidance.
- The accounts check uses the ten worked examples prepared with the limits.
- Prior art: the search questions written in trustees' words, the one-page print test at the longest text the forms accept, and the export tests.

## Out of Scope

- Legal advice, and rules for Scotland or Northern Ireland.
- A score. The Code asks charities to apply or explain, so a score would mislead.
- Board packs, meetings, voting and e-signatures.
- A digital governance guide, a volunteer vetting tracker, a problem bank and a decision log. All were in the first plan. Each needs its own spec if the trial shows demand. A vetting tracker must hold status only, never the content of a check.

## Further Notes

This toolkit combines three hack day challenges: Trustee Onboarding Guide, Clear Trustee Guidance and, as the review list, Tech Abuse Resource Tracker. Review dates rest on one charity's request, so that part should stay small.
