/**
 * The long copy of each feature page, loaded only by `/features/:slug`.
 *
 * Split from `features.ts` so the front page and the navigation, which need
 * only the names, do not carry every page's prose in the first download. Keyed
 * by slug; `npm run check:seo` checks every slug in `FEATURE_PAGES` has one.
 */

import { featureBySlug, type FeatureLink } from './features.ts';
import type { FeatureArt as FeatureArtKind } from './marketing';

export interface FeatureSection {
  heading: string;
  body: string;
  points?: string[];
}

export interface FeaturePage extends FeatureLink {
  /** The `<title>`, which is a sentence rather than a label. */
  title: string;
  /** The `<h1>`. */
  heading: string;
  /** The paragraph under the heading. */
  lead: string;
  /** The picture, reusing the art already on the front page. */
  art: FeatureArtKind;
  /** The body of the page. */
  sections: FeatureSection[];
  /** Two or three questions, which also become `FAQPage` markup. */
  faq: { q: string; a: string }[];
}

const DETAIL: Record<string, Omit<FeaturePage, keyof FeatureLink>> = {
  "getschool-ai": {
    title: "GetSchool AI: lesson notes and papers drafted in a minute",
    heading: "The first draft, written for the teacher",
    lead: "GetSchool AI takes the part of a teacher’s evening that never changes shape, the lesson note, the scheme of work and the question paper, and returns a first draft in the school’s own format in about a minute. The teacher edits it and the office approves it, exactly as before.",
    art: "notes",
    sections: [
      {
        heading: "What it drafts",
        body: "A teacher types the topic. The draft comes back in the school’s own format, for that subject and that class.",
        points: [
          "Lesson notes, with a lesson plan beside each one",
          "Schemes of work for a subject and a year group across a term",
          "Question papers with their marking schemes",
          "A handwritten note, photographed and typed out"
        ]
      },
      {
        heading: "The teacher stays in charge",
        body: "Every draft opens in an editor. Nothing leaves it until the teacher sends it, and nothing reaches a class until the office approves it.",
        points: [
          "It writes nothing to a child’s record",
          "It reads no marks",
          "It publishes nothing by itself"
        ]
      },
      {
        heading: "Inside your scheme of work",
        body: "A note is written against the week it belongs to and cannot wander outside it. No paper asks about a lesson nobody taught."
      },
      {
        heading: "The bill cannot surprise anybody",
        body: "The office buys the credits and sets the limits. Nothing is spent without being counted first, and the whole feature can be switched off."
      }
    ],
    faq: [
      {
        q: "Does GetSchool AI replace the teacher?",
        a: "No. It drafts; the teacher edits and submits, and an administrator approves. Most teachers change the examples to suit their own class, which is the point: the machine does the shape, the teacher does the teaching."
      },
      {
        q: "Can the school control how much it is used?",
        a: "Yes. The office buys the credits, sets a daily cap per teacher and a monthly cap for the school, and can switch the feature off entirely."
      },
      {
        q: "Does it work without a scheme of work?",
        a: "Yes. Without a scheme, the boundary is what the teacher says they will cover, and failing that, the topic alone. Filing the scheme is what makes the notes across a term hold together."
      }
    ]
  },
  "cbt-exams": {
    title: "CBT exams for schools: tests on a screen, marked instantly",
    heading: "Tests sat on a screen, marked before the bell",
    lead: "A class test costs a school a ream of paper, a photocopier queue and a teacher’s weekend with a red pen. The CBT Exam Hall takes the questions the school has already approved, puts them on any screen in the room, and hands back a marked score sheet the moment the last pupil submits.",
    art: "results",
    sections: [
      {
        heading: "How a pupil sits it",
        body: "The office opens a sitting for a class and prints a slip for every pupil. The pupil opens the exam link, types their admission number and PIN, and the paper starts. No accounts, no email addresses, nothing to forget.",
        points: [
          "A slip works for that exam, that class and that window only",
          "Questions and options shuffled for each pupil",
          "Every answer saved as it is chosen, so a flat battery loses nothing",
          "The clock is kept by the school’s server, not the pupil’s phone"
        ]
      },
      {
        heading: "Marked the moment it is submitted",
        body: "Objective questions are marked by the server as each pupil submits. Theory answers are kept for the teacher, who marks them on screen beside the pupil’s own words.",
        points: [
          "A score sheet for the class, printed in the same order as the broadsheet",
          "Highest, lowest and average for the sitting",
          "Nothing reaches the report card unless a teacher enters it"
        ]
      },
      {
        heading: "Built so nobody can cheat the door",
        body: "Five wrong PINs and a slip is locked until the office issues a new one. Answers are checked on the server, never trusted from the phone, and the scripts are cleared thirty days after the window closes, with the class summary kept."
      }
    ],
    faq: [
      {
        q: "Do pupils need email addresses or accounts?",
        a: "No. A pupil signs in with their admission number and the four digit PIN on their slip. The PIN works for one sitting only, so there is no password to keep and nothing a pupil can lend a friend for next week."
      },
      {
        q: "What happens if the network drops in the middle of a test?",
        a: "Every answer is saved as it is chosen. The pupil signs in again with the same slip and carries on from the question they were on, and the time already used still counts."
      },
      {
        q: "Do CBT scores go onto the report card by themselves?",
        a: "No, on purpose. The office prints the score sheet in broadsheet order and the teacher enters the marks, so the report card stays under the teacher’s control."
      }
    ]
  },
  "id-cards": {
    title: "Student ID cards for schools, printed from the portal",
    heading: "A proper ID card for every pupil, in minutes",
    lead: "Most schools send pupils to a print shop with a passport photo and a handwritten form, and wait a week. With GetSchool the office picks a pupil, adds a photo and downloads a finished card, front and back, ready to print and laminate the same day.",
    art: "family",
    sections: [
      {
        heading: "What is on the card",
        body: "The details come straight from the pupil's record, so names and admission numbers are spelt the way the school already has them.",
        points: [
          "The school's logo, name, motto and address",
          "The pupil's photo, cropped to passport shape",
          "Class, admission number and the session it is valid for",
          "A parent's phone number on the back, for a lost card",
          "The principal's signature and name"
        ]
      },
      {
        heading: "Print it any way the school likes",
        body: "Download the card at bank card size for a card printer or a print shop, or front and back side by side on A4 with cut marks, for an ordinary printer, scissors and a laminating pouch. The card colour can be set to match the school's uniform."
      },
      {
        heading: "Private by design",
        body: "The photo is read on the office computer and drawn straight into the PDF. It is never uploaded or stored, so the school keeps full control of pupils' pictures and nothing is left behind once the card is downloaded."
      }
    ],
    faq: [
      {
        q: "Do we need a special card printer?",
        a: "No. The A4 layout prints on any office printer with cut marks, and a laminating pouch finishes it. Schools with a card printer, or a print shop nearby, use the bank card size instead."
      },
      {
        q: "Are pupils' photos stored on GetSchool?",
        a: "No. The photo stays on the device used to make the card and goes only into the PDF that is downloaded. Nothing is uploaded."
      },
      {
        q: "Can we fix a detail just for the card?",
        a: "Yes. Any detail can be changed for that one card before it is downloaded, without changing the pupil's record."
      }
    ]
  },
  "school-fees": {
    title: "School fees tracking with receipts parents can see",
    heading: "Every naira received, receipted and accounted for",
    lead: "Fees are where a school most needs a record nobody can argue with. The bursar records a payment once. A numbered receipt is issued, the balance moves, and the parent sees it the same minute, without a phone call to the office.",
    art: "office",
    sections: [
      {
        heading: "The bursar’s desk",
        body: "Fees are set once per class per term, item by item. A payment is recorded against the child, and the receipt is issued with it.",
        points: [
          "Tuition, levies, PTA and books, with a due date",
          "The same fees applied to several classes at once",
          "Discounts with the reason written beside them",
          "Cash, bank transfer or POS, each with its reference"
        ]
      },
      {
        heading: "Nothing is ever deleted",
        body: "A payment entered by mistake is reversed with a reason, never erased. Its receipt stays, marked REVERSED, and every entry carries the name of the person who made it.",
        points: [
          "Receipt numbers run in order and never repeat",
          "Two bursars recording at the same moment cannot share a number",
          "The day book shows what came in, by day and by channel"
        ]
      },
      {
        heading: "What the parent sees",
        body: "The family portal shows each child’s fees for the term: what it costs, what has been paid, what is left and when it is due. Every receipt downloads as the same PDF the office prints.",
        points: [
          "A WhatsApp message to the parent, one tap from the office",
          "Overdue shown plainly after the due date",
          "Every child in the family behind the same login"
        ]
      }
    ],
    faq: [
      {
        q: "Can parents pay online through it?",
        a: "Not yet. Parents pay the school the way they already do, by transfer, POS or cash, and the office records it. What changes is that every payment gets a numbered receipt and the family can see it straight away."
      },
      {
        q: "What if a payment was recorded by mistake?",
        a: "It is reversed, with a reason. The balance corrects itself, the receipt is kept and marked REVERSED, and the family sees why. Nothing disappears from the record."
      },
      {
        q: "Can the accountant have the figures?",
        a: "Yes. Each class’s accounts download as a spreadsheet, and so does the day book of payments for any range of dates."
      }
    ]
  },
  "report-cards": {
    title: "Report card software for schools",
    heading: "Marks in once, report cards out",
    lead: "A term ends the same way in most schools: one person with a broadsheet, a calculator and a weekend. GetSchool does the adding up, the ranking and the layout, and it does them from the marks the teachers already entered.",
    art: "results",
    sections: [
      {
        heading: "What the teacher does",
        body: "Scores go into a grid built for a phone. It saves as it is typed and keeps working when the network does not.",
        points: [
          "Assessment weights set once per school, then applied to every sheet",
          "A grading scale per section, WAEC style for secondary and letters for primary",
          "Saved as you type, and again when the connection comes back",
          "Submitted when it is finished, and locked once the office signs it off"
        ]
      },
      {
        heading: "What the office gets",
        body: "One command turns every score sheet into a report card for every child. Run it again after a correction; the remarks a teacher wrote by hand survive.",
        points: [
          "Class broadsheet, downloadable as a spreadsheet",
          "Subject positions and overall position, computed rather than counted",
          "Class average beside each child, so a mark has something to mean",
          "Attendance for the term carried across from the registers actually taken"
        ]
      },
      {
        heading: "What the parent receives",
        body: "The result appears in the family’s portal the moment the school publishes it.",
        points: [
          "The school’s crest, colours and grading key on every card",
          "Printed at the school or opened on a phone at home",
          "No scratch card to buy, and nothing to lose before results day"
        ]
      }
    ],
    faq: [
      {
        q: "Can a mark be corrected after the report cards are compiled?",
        a: "Yes. An administrator corrects the score and compiles the class again, and the cards are rebuilt from the corrected marks. The teacher’s and head teacher’s written remarks are kept. Once a term is locked, only a super administrator can reopen it, and the change is recorded against their name."
      },
      {
        q: "Does it handle both primary and secondary grading?",
        a: "Yes, and it chooses between them from the section a class belongs to rather than from its name. Nursery, Toddler and the primary grades are marked on the letter scale; junior and senior secondary are marked on the WAEC style scale."
      },
      {
        q: "Can parents be stopped from seeing a result before results day?",
        a: "Yes. A compiled result is not a published one. Nothing reaches a family until the office publishes the class, which is one action taken when the school is ready."
      }
    ]
  },
  "lesson-notes": {
    title: "AI lesson notes and schemes of work",
    heading: "Lesson notes drafted from a topic, inside your scheme of work",
    lead: "A lesson note is an hour of a teacher’s evening spent on a document whose shape never changes. GetSchool AI writes the first draft, in the standard format, and the teacher spends that hour on the lesson instead.",
    art: "notes",
    sections: [
      {
        heading: "It cannot teach past the syllabus",
        body: "This is where most tools fail. The note is written against the week it belongs to, and the weeks either side stay where they are.",
        points: [
          "Objectives taken from the wording of the scheme entry, not invented beside it",
          "A thin topic is taught deeper, never wider",
          "So a question paper set from the term cannot ask about something nobody taught",
          "No scheme filed yet: the teacher’s own description of the lesson is the boundary instead"
        ]
      },
      {
        heading: "The format a head teacher signs",
        body: "Objectives through to evaluation, in the order a head teacher expects to read them. A section that does not apply to the topic is left out, not filled with “not applicable”.",
        points: [
          "A lesson plan of listed objectives beside the note, lifted from it so the two always agree",
          "Both shown to the approver, one tap apart",
          "Saved as a watermarked PDF for the school’s lesson note file",
          "African and British spelling, and examples from the room the lesson happens in"
        ]
      },
      {
        heading: "Three ways to start",
        body: "Few teachers start from nothing. A note borrowed from a colleague or lifted from a textbook is raised to standard rather than thrown away.",
        points: [
          "Write it for me, from a topic and a few questions",
          "Paste in a note you already have and have it laid out properly",
          "Photograph the pages of a handwritten note and have them typed out"
        ]
      },
      {
        heading: "The bill cannot surprise anybody",
        body: "The office sets a daily limit for each teacher and a monthly one for the school. Both are checked before a naira is spent."
      }
    ],
    faq: [
      {
        q: "Does the teacher have to accept what it writes?",
        a: "No. Every draft opens in an editor, and nothing is submitted until the teacher submits it. Most teachers change the examples to suit their own class, which is the point: the machine does the shape, the teacher does the teaching."
      },
      {
        q: "What if we have not filled in a scheme of work?",
        a: "It still works. Without a scheme, the boundary is what the teacher says they will cover, and failing that, the topic alone. Filing the scheme is what makes the notes across a term hold together."
      },
      {
        q: "Can it write a scheme of work as well?",
        a: "Yes, for a subject and a year group across a whole term, shared by every teacher who takes that subject."
      }
    ]
  },
  "attendance": {
    title: "Daily attendance register on a phone",
    heading: "The register, taken on a phone in under a minute",
    lead: "Attendance is the record most often kept twice: once in a book at 8am and once again in June, from memory, when the report cards are being written. Taking it here does both at the same time.",
    art: "register",
    sections: [
      {
        heading: "Marked in the room, not copied up later",
        body: "A class opens as a list of names. One tap each, and the register is in before the first lesson. Once sent, it cannot be quietly rewritten.",
        points: [
          "One register per class per day",
          "Amendments only by a super administrator, and recorded against their name",
          "Works with no signal and sends itself when the network returns"
        ]
      },
      {
        heading: "It counts what actually happened",
        body: "Days open are counted from the registers actually taken. A day nobody marked is not a day everybody was absent. It simply does not count.",
        points: [
          "Term totals carried onto every report card when the class is compiled",
          "Parents see their own child’s attendance in the family portal",
          "The office can see at a glance which classes have not marked today"
        ]
      }
    ],
    faq: [
      {
        q: "What happens if a teacher forgets to mark a register?",
        a: "Nothing is assumed. The day is not counted as open for that class, so nobody is recorded absent for a day that was never marked, and the office is shown that the register is outstanding."
      },
      {
        q: "Can a register be corrected?",
        a: "Yes, but only by a super administrator, and the correction is recorded in the activity log with the name of the person who made it. Attendance feeds the report cards, so it is treated as a record rather than as a note."
      }
    ]
  },
  "question-papers": {
    title: "Question bank and printable question papers",
    heading: "A question paper and its marking scheme, ready to photocopy",
    lead: "Setting a paper is an evening of work that produces two documents which must not be confused with each other. GetSchool drafts both from the subject a teacher already teaches, and keeps them as separate files.",
    art: "office",
    sections: [
      {
        heading: "Set from a topic, or across the term",
        body: "A class test sits on one topic. An end of term paper spreads across the whole term, visiting each week once, so nothing is asked twice and nothing is missed.",
        points: [
          "Objective questions with four options and one defensible answer",
          "Distractors that are mistakes a child in that class would actually make",
          "Theory questions with the points a marker looks for",
          "Marks per question, totalled on the paper"
        ]
      },
      {
        heading: "Two files, never one",
        body: "The paper and the marking scheme are separate files, and the scheme is watermarked on every page. One document carrying both answers and questions is one careless photocopy from disaster.",
        points: [
          "The school’s letterhead, the instruction line and ruled space to write in",
          "Laid out the way an African test paper is laid out",
          "Times throughout, so the file prints the same at a business centre as on a laptop"
        ]
      }
    ],
    faq: [
      {
        q: "Who writes the questions?",
        a: "Either. GetSchool AI drafts them from the topic and the teacher corrects them, or the teacher types each question and its options. Any question can carry a diagram, and the head approves the paper before it is printed or sat on CBT."
      },
      {
        q: "Can the teacher edit the questions?",
        a: "Yes. Every question and every option can be rewritten, and questions can be struck out before the paper is exported."
      }
    ]
  },
  "parent-portal": {
    title: "One parent login for the whole household",
    heading: "One login for the whole household",
    lead: "Most school portals give a family one code per child per term, sold at the gate, and lose a morning every results day to the ones that went missing. This is one account, made by the office when a child is admitted, that keeps working.",
    art: "family",
    sections: [
      {
        heading: "What a family sees",
        body: "Every child in the household behind one login. A parent, a guardian and the child can share it, because that is how a household actually works.",
        points: [
          "Published results, with the report card as a PDF",
          "The child’s own attendance for the term",
          "Notices the school has sent",
          "The child’s record: class, admission number, house"
        ]
      },
      {
        heading: "What the office keeps",
        body: "The school creates every account, so nobody signs themselves up as somebody’s parent. The office can reset one in seconds.",
        points: [
          "Results reach families in the portal the moment they are published",
          "Nothing is visible to a family until the school publishes it"
        ]
      }
    ],
    faq: [
      {
        q: "Do parents pay for a code to check results?",
        a: "No. The account is created by the school when the child is admitted and it stays. There is no card to buy and nothing to lose."
      },
      {
        q: "What about a family with three children in the school?",
        a: "One login, three children, switched between with a tap. Results, attendance and notices for each of them are under the same account."
      }
    ]
  },
};

/** The whole page for a slug, or undefined for one that does not exist. */
export function featurePage(slug: string | undefined): FeaturePage | undefined {
  const link = featureBySlug(slug);
  const detail = link && DETAIL[link.slug];
  return link && detail ? { ...link, ...detail } : undefined;
}
