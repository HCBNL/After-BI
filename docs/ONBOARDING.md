# HR onboarding

HR, Onboarding (`/app/onboarding`) sits in the HR menu beside Payroll, Salary accounts and Clock in sites.

## The structure

```
Company (CONTORIC LTD, Haiqing Classic Brands, GetSchool Technology)
  └── Letterhead           letterheads/{companyId}: logo, colour, contacts, who signs, footer
  └── Department           departments/{id}: HR can add one here (IT still can under Companies and branches)
        └── Job role       jobRoles/{id}: title, summary, reports to, location,
                           responsibilities, KPIs (title, target, how measured), do's, don'ts
              └── People   staffRoles/{uid}: the role each person holds, copied from the job role
Letters                    hrLetters/{id}: HL202612001, draft → issued (or withdrawn)
```

A *job role* (Sales support officer) is the work someone does. It is separate from their *access role*
in FounderBell (staff, manager, HR), which still decides what they may open.

## The flow

1. **Letterheads** – HR sets up each company once: upload the logo, pick the colour, add the address,
   phone, email, website, RC number, who signs and the footer line.
2. **Departments and roles** – pick a company, add a department if it is missing, then add job roles
   inside it with their KPIs, duties, do's and don'ts.
3. **Letters** – *New letter*, pick the company (its letterhead comes up) and a template:
   offer of employment, onboarding (role, KPIs and conduct), confirmation of appointment, or blank.
   Pick the person (a colleague on FounderBell, or type the name of a new candidate) and the job role.
   Shaded fields (name, job title, start date, salary, KPIs…) fill in by themselves; amber ones are
   still empty. Everything else is ordinary editable text with headings, bold, lists and alignment.
4. **Download PDF** – an A4 PDF on the letterhead, named `Offer letter - Adaeze Nwosu.pdf` by
   default (the name can be changed in the side panel).
5. **Issue** – the letter becomes final. If it was written to someone with a FounderBell account and
   a job role was chosen, they get that role: the KPIs appear on their home page (*My role* card and
   the *My role* page), framed as the minimum expected, not the limit, and their next appraisal
   sheet starts with one row per KPI. Their profile's position and department are updated too.
   *Give to a person* on a role does the same without a letter, for people already in post.

## Contracts, tables, signatures and the signed copy

- **Contract of employment** is the first template. It follows the group's contract layout: a terms table
  (designation, department, effective date, reporting line, probation, position objective), a pay
  table, then numbered sections in a two-column table (job description, authorization scope, work
  coordination, assessment index with the KPIs, work tools, assessment, termination, leave), the
  non-disclosure undertaking, the role's do's and don'ts, the declaration, signatures and acceptance.
- **Tables** – the editor's *Table* menu adds a *terms table* (labels left, terms right) or a *grid with
  headings*, and adds or deletes rows and columns, or turns a cell into a heading cell, around the
  cell the cursor is in. Tables pasted from Word are kept. In the PDF a row too tall for the page
  carries on at the top of the next page with its borders.
- **Faint logo** – each company's logo (uploaded under Letterheads, up to 640 px) heads the letter and
  lies at 4% strength in the middle of every page, on screen and in the PDF. It can be switched off
  per company.
- **Signatures** – under Letterheads, each company has an HR signatory and an MD/CEO. A photo of each
  signature is uploaded once; the paper is made see-through so only the ink prints. They are kept in
  `letterSignatures/{companyId}`, readable only by HR and management. A letter takes its own copy of the
  signatures the day it is issued (`hrLetters.signers`), so later changes never alter an issued letter.
  Drafts print the names over empty lines.
- **Employee acceptance** – the `acceptance` section prints "I accept / do not accept" and empty lines
  for name, signature and date. The person signs the printed copy by hand; HR, or the person from
  *My role*, uploads the scan or photo (`fileSignedCopy`), and the letter shows *signed copy filed*.

## Code

| Where | What |
| --- | --- |
| `src/types/onboarding.ts` | Records, fields, labels |
| `src/shared/oa/onboarding.ts` | Server actions: `saveLetterhead`, `saveHrDepartment`, `saveJobRole`, `assignJobRole`, `saveLetter`, `issueLetter`, `withdrawLetter` (HR only), `saveLetterSignatures` (HR or MD), `fileSignedCopy` (HR or the person) |
| `src/lib/letters/doc.ts` | Cleans letter HTML (whitelist) and turns it into blocks for preview and PDF |
| `src/lib/letters/pdf.ts` | The PDF on the letterhead (jsPDF, real text) |
| `src/lib/letters/templates.ts` | The starting letters |
| `src/pages/hr/onboarding/*` | Onboarding page, letter editor (`RichEditor.tsx`, table tools), roles, letterheads, signatures and signed copy (`signing.tsx`), My role |
| `firestore.rules` | Read rules for the four new collections; only the server writes |

Letter bodies are cleaned on every save, draw and print, so nothing pasted (scripts, styles) ever
reaches a screen. `npm run dev:memory` seeds letterheads for the three sample companies, a Sales
department with a *Sales support officer* role (6 KPIs), an issued onboarding letter to Ifeoma Uche
and a draft offer to Adaeze Nwosu.
