# QALICB reporting questions

Some facts the CDE reports to the CDFI Fund only the business knows. The QALICB portal's **Reporting Questions** page (`/qalicb/questions`) asks the QALICB for them. Its answers are suggestions for the CDE, never the filing itself. The CDE reviews each one in its own report and saves it there.

## What's asked

**TLR facts.** These are TLR project fields, asked by the field's guidance name, with the guidance's validations shown as help. Source: NMTC TLR Reporting Instructions for AMIS, May 2026, updated June 2026.

| Section | Fields | Guidance |
|---|---|---|
| Project cost | Total Project Cost; Public Sources; Private Investment | pp.76–77 |
| The business | Date Business Established; Jobs at Time of Loan/Investment; Minority-, Native American-, Women- and Low-Income-Owned or Controlled | pp.80–82, 90 |
| Real estate | Square Feet – Industrial/Manufacturing, Office, Retail | pp.98–99 |
| Housing | Housing Units – Sale, Rental; Affordable Housing Units – Sale, Rental | pp.99–100 |
| Community facility | Community Facility; capacity of educational, childcare, healthcare and arts facilities | pp.100–101 |

The list is in `server/src/lib/qalicbQuestions.ts`. The CDE's own fields aren't asked: note terms, Total Project Cost Other CDE, transaction costs and similar.

**Closeout facts.** The QEI Closeout Report's question on the status of the QALICB at the end of the period comes from the QEI Closeout Report guidance (February 2022, p.10). It's asked for each QEI funding the deal whose seven-year period ends by December 31 of the year after the reporting year.

- **Status options:** "placed into service" options for real-estate notes and "going concern" options for business notes, decided by the notes' latest TLR Purpose. If a deal has both kinds of note, or the Purpose is unknown, both sets are offered.
- **Comments:** the legal name and state is asked alongside. The QALICB is reminded when it's missing for a not-placed or no-longer-in-existence status.
- **After filing:** answers lock once the CDE records the closeout as certified in AMIS.

## Answers

- **Storage:** answers are kept per deal and year in `qalicb_facts`, with who answered.
- **Last year's answers:** the page offers each one with "Same as last year", so the QALICB doesn't have to retype static facts.
- **Validation:** whole numbers for unit counts and capacities, numbers of 0 or more, real dates, and options from the list.
- **Who can answer:** QALICB and Impact users. CDE users can read the answers but not change them.

## Where the CDE sees them

- **TLR editor:**
  - A banner offers **Fill from QALICB answers** for blank fields, and each field shows "QALICB's answer: …" with **Use**. Where a saved value differs, it says "The QALICB answered …".
  - Nothing is saved until the CDE presses Save.
  - A value saved from an answer is stored with `value_json = {source: "qalicb", qalicbFactId}` and shows a **From QALICB** tag. The server keeps that mark only if the value equals the answer.
- **QEI Closeout Report:**
  - Each note shows "The business answered: …" with **Use this answer**, which saves the status and comments to that note.
  - If the answer is from the other status set than the note's Purpose takes, the CDE is told to enter the note's status itself instead.

## Reminder task

An Impact compliance manager adds the yearly task from the deal's requirement builder ("Standard task: QALICB reporting questions"). It creates a published annual requirement, `QALICB_REPORTING_QUESTIONS`, due a set number of days after each calendar year ends (default 90, maximum 179). The cap leaves the CDE time to review answers before TLR Final Certification, which is due 180 days after the allocatee's fiscal year end (TLR guidance p.8). Instances are generated only for years whose due date hasn't passed, and adding the task again creates nothing new.

The task has no upload. The usual deadline sweep sends its reminders. The QALICB completes it from the Reporting Questions page by entering a signer name and clicking "Send answers". That saves any unsaved answers, then submits the task with an attestation, and Impact reviewers are notified as for any other submission. The task's page on the QALICB portal links to the questions page instead of showing an upload form.

When the QALICB sends its answers, every CDE admin and reviewer on the deal is also notified, in-app and by email (the notification type is `qalicb_answers_sent`). The notification names the deal and year and points the CDE to the deal's TLR, where the answers are tagged "From QALICB". It's listed in each user's notification preferences as "A QALICB sent its reporting answers".
