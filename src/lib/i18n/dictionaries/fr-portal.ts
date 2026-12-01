/**
 * Français — the portal.
 *
 * `fr.ts` is the public site: the pages a school reads before it signs up.
 * This is everything behind the sign-in — the screens a head teacher, an
 * office clerk, a teacher and a parent actually work in all day. It is far
 * the larger half, which is why it is a file of its own rather than another
 * two thousand lines on the end of the other one.
 *
 * Everything in `fr.ts`'s header applies here too, and the glossary there is
 * binding: élève, bulletin, fiche de leçon, progression, trimestre, relevé
 * de notes, appel. A term translated two ways across two screens is worse
 * than one left in English, because the reader cannot tell whether they are
 * looking at the same thing.
 *
 * WHAT IS DELIBERATELY NOT HERE
 *
 * Anything the school typed in itself. Pupil, staff, class and subject names,
 * the school's own name and address, remarks a teacher wrote, notice bodies —
 * none of it passes through `t()` at all, so none of it can appear here. The
 * app's own wording changes language; the school's data never does. A key
 * missing from this file falls back to English, so an entry left out is a
 * screen in English, never a broken one.
 *
 * Sample and demonstration content is left out on purpose for the same
 * reason — a specimen address on an ID card mock-up or a qualification on a
 * sample staff record is standing in for something a school will type, and
 * translating it would be translating data.
 */

import type { Dictionary } from "../translate";

const frPortal: Dictionary = {
  /* ------------------------------------------------- sentence fragments */
  /*
   * These are the tails of sentences broken by an inline tag — a bold pupil
   * name or a date in the middle of a paragraph leaves the words after it as
   * their own string. They read oddly on their own, and they are kept in the
   * same order as the English on purpose: the element before them is a noun
   * in both languages, so the continuation lands in the same place.
   */
  ", readable in full and free — there is nothing to buy and no code to enter.":
    ", lisible intégralement et gratuitement — il n’y a rien à acheter ni aucun code à saisir.",
  ", start": ", début",
  ", then redeploy.": ", puis redéployez.",
  ", weekdays only": ", jours ouvrables uniquement",
  ". A class is now just its year group, in five: Toddler, Nursery, Grade, Junior and Secondary. Arms go, Primary 4 becomes Grade 4, and SSS 2 becomes SS 2. Every pupil, mark and report card stays exactly where it is.":
    ". Une classe n’est plus que son niveau, réparti en cinq : Toddler, Nursery, Grade, Junior et Secondary. Les sections disparaissent, Primary 4 devient Grade 4 et SSS 2 devient SS 2. Chaque élève, chaque note et chaque bulletin restent exactement où ils sont.",
  ". A screenshot does not move.": ". Une capture d’écran, elle, ne bouge pas.",
  ". A teacher cannot use a note until it is approved.":
    ". Un enseignant ne peut pas utiliser une fiche tant qu’elle n’est pas approuvée.",
  ". It is not transferable. If found, please return it to:":
    ". Elle n’est pas transmissible. En cas de perte, merci de la retourner à :",
  ". One form takes the child and the family together, and makes the family’s sign-in as it saves. This screen is for handing that sign-in over, and for teachers.":
    ". Un seul formulaire enregistre l’enfant et la famille ensemble, et crée l’accès de la famille au moment de l’enregistrement. Cet écran sert à remettre cet accès, et à gérer les enseignants.",
  ". They work exactly as they do today; converting them simply puts them on the single Parent/Guardian account the rest of the school now uses.":
    ". Ils fonctionnent exactement comme aujourd’hui ; les convertir ne fait que les basculer sur le compte Parent/Tuteur unique qu’utilise désormais le reste de l’établissement.",
  ". This child now shows up there alongside their brothers and sisters — there is no new password to hand over.":
    ". Cet enfant apparaît désormais aux côtés de ses frères et sœurs — il n’y a aucun nouveau mot de passe à remettre.",
  ". Until then no parent can open them, and the marks underneath can still be corrected.":
    ". D’ici là, aucun parent ne peut les ouvrir, et les notes sous-jacentes peuvent encore être corrigées.",
  ": marks, report cards, registers, schemes of work, lesson notes, question papers, CBT exams, fees and payments. Pupils, staff, families and classes are not touched. This cannot be undone.":
    " : notes, bulletins, appels, progressions, fiches de leçon, sujets d’examen, examens CBT, frais et paiements. Les élèves, le personnel, les familles et les classes ne sont pas touchés. Cette action est irréversible.",

  /* ------------------------------------------------------------- A */
  "A Parent/Guardian account was created. Write this down and hand it over before you close this box — the password is not kept anywhere and cannot be shown again.":
    "Un compte Parent/Tuteur a été créé. Notez ces informations et remettez-les avant de fermer cette fenêtre — le mot de passe n’est conservé nulle part et ne pourra plus être affiché.",
  "A child does not need a login of their own. They sign in on this one, which is where a parent would rather they were: the same report card, the same photograph, one password to remember instead of two.":
    "Un enfant n’a pas besoin de son propre accès. Il se connecte sur celui-ci, ce que les parents préfèrent : le même bulletin, la même photo, un seul mot de passe à retenir au lieu de deux.",
  "A household appears once the family has a sign-in. A child admitted without an email address has no sign-in yet, so they are on the roll under Students but in no household. Give the family an address on the child&rsquo;s record, or from Sign-ins, and they appear here.":
    "Un foyer apparaît dès que la famille dispose d’un accès. Un enfant inscrit sans adresse e-mail n’a pas encore d’accès : il figure donc sur la liste sous Élèves, mais dans aucun foyer. Renseignez une adresse pour la famille sur la fiche de l’enfant, ou depuis Accès, et le foyer apparaîtra ici.",
  "A published report card has already been shown to a parent, so its remark is fixed. Ask the office to unpublish the class if one has to be corrected.":
    "Un bulletin publié a déjà été présenté à un parent : son appréciation est donc figée. Demandez au secrétariat de dépublier la classe si une correction est nécessaire.",
  "A real check shows the time now, ticking each second":
    "Une vérification authentique affiche l’heure actuelle, qui défile chaque seconde",
  "A register cannot be changed once the teacher has sent it. If a child here is wrong, a super administrator can amend it — every amendment is recorded against their name.":
    "Un appel ne peut plus être modifié une fois envoyé par l’enseignant. Si un élève y figure à tort, un super administrateur peut le rectifier — chaque rectification est enregistrée à son nom.",
  "A scheme of work belongs to a term. Once the office has set this session's terms and marked one as current, yours appears here.":
    "Une progression est rattachée à un trimestre. Dès que le secrétariat aura défini les trimestres de l’année et marqué l’un d’eux comme en cours, la vôtre apparaîtra ici.",
  "A to F · 80, 70, 60, 50, 40": "A à F · 80, 70, 60, 50, 40",
  "A1 to F9 · the nine-point WAEC scale":
    "A1 à F9 · le barème WAEC en neuf points",
  About: "À propos",
  "About ID cards": "À propos des cartes",
  "About class fees": "À propos des frais de classe",
  "About closed terms": "À propos des trimestres clos",
  "About subjects": "À propos des matières",
  "About the class name": "À propos du nom de la classe",
  "About the final copy": "À propos de la version définitive",
  "About the guide": "À propos du guide",
  "About the score sheet": "À propos de la grille de notes",
  "About twenty seconds. The words appear here as they come.":
    "Une vingtaine de secondes. Le texte apparaît ici au fur et à mesure.",
  Absent: "Absent",
  "Academic Session": "Année scolaire",
  Account: "Compte",
  Active: "Actif",
  Add: "Ajouter",
  "Add a class": "Ajouter une classe",
  "Add a file": "Ajouter un fichier",
  "Add a subject": "Ajouter une matière",
  "Add an item": "Ajouter un élément",
  "Add another": "En ajouter un autre",
  "Add classes first. Registers appear here once teachers start marking them.":
    "Ajoutez d’abord des classes. Les appels apparaîtront ici dès que les enseignants commenceront à les faire.",
  "Add objective": "Ajouter un objectif",
  "Add the first one": "Ajouter le premier",
  "Add the ones this school teaches. English and Mathematics are a start; Igbo, French, Further Mathematics and anything your workshop runs all belong here too.":
    "Ajoutez celles que cet établissement enseigne. L’anglais et les mathématiques sont un début ; l’igbo, le français, les mathématiques approfondies et tout ce que propose votre atelier ont également leur place ici.",
  "Add theory": "Ajouter une question de rédaction",
  "Added to the family's existing account":
    "Ajouté au compte existant de la famille",
  Address: "Adresse",
  "Admission No.": "N° de matricule",
  "Admission number": "Numéro de matricule",
  "Admit a new student": "Inscrire un nouvel élève",
  "Admit a sibling": "Inscrire un frère ou une sœur",
  "Admit student": "Inscrire l’élève",
  "Admit them on the": "Inscrivez-le depuis l’écran",
  Admitted: "Inscrit",
  "Admitting a new child?": "Vous inscrivez un nouvel enfant ?",
  All: "Tout",
  "All sittings": "Toutes les sessions",
  "Allergies and conditions": "Allergies et antécédents",
  "Already marked for today": "Déjà fait pour aujourd’hui",
  "Amend it": "Rectifier",
  "Amend this register?": "Rectifier cet appel ?",
  Amended: "Rectifié",
  "Amount (₦)": "Montant (₦)",
  "Answers deleted": "Réponses supprimées",
  "Any child’s report card as a PDF — to send on WhatsApp, print, or hand over — for families who do not use the portal or email.":
    "Le bulletin de n’importe quel enfant en PDF — à envoyer sur WhatsApp, à imprimer ou à remettre en main propre — pour les familles qui n’utilisent ni le portail ni la messagerie.",
  "Any child's report card as a PDF — to send on WhatsApp, print, or hand over — for families who do not use the portal or email.":
    "Le bulletin de n’importe quel enfant en PDF — à envoyer sur WhatsApp, à imprimer ou à remettre en main propre — pour les familles qui n’utilisent ni le portail ni la messagerie.",
  "Any colour": "Toute couleur",
  "Any status": "Tout statut",
  "Anything a teacher must know in a hurry. Asthma, peanuts, a medicine they cannot take.":
    "Tout ce qu’un enseignant doit savoir dans l’urgence. Asthme, arachides, un médicament contre-indiqué.",
  Appearance: "Apparence",
  Approvals: "Approbations",
  Approve: "Approuver",
  Approved: "Approuvé",
  Archived: "Archivé",
  Ask: "Poser la question",
  "Ask how to do anything in GetSchool, or what is wrong with your setup. You get step-by-step directions with a button to each screen. Each question uses one GetSchool AI credit, and the chat stays on this device for a week.":
    "Demandez comment faire quoi que ce soit dans GetSchool, ou ce qui cloche dans votre configuration. Vous obtenez des instructions pas à pas, avec un bouton vers chaque écran. Chaque question consomme un crédit GetSchool AI, et la conversation reste sur cet appareil pendant une semaine.",
  "Ask the school office to link your children to your sign-in.":
    "Demandez au secrétariat de rattacher vos enfants à votre accès.",
  "Ask the school office to link your children to your sign-in. It takes them a minute.":
    "Demandez au secrétariat de rattacher vos enfants à votre accès. Cela leur prend une minute.",
  "Ask the school office to set them.":
    "Demandez au secrétariat de les définir.",
  Attendance: "Assiduité",
  "Attendance below the school threshold":
    "Assiduité inférieure au seuil de l’établissement",
  Average: "Moyenne",
  Back: "Retour",
  "Back to students": "Retour aux élèves",
  "Back up your pupils": "Sauvegarder vos élèves",
  Badge: "Badge",
  "Balance after:": "Solde après :",
  "Below the usual threshold": "En dessous du seuil habituel",
  "Birth certificate": "Acte de naissance",
  "Blood group": "Groupe sanguin",
  Booking: "Réservation",
  "Break after week": "Pause après la semaine",
  Cancel: "Annuler",
  "Cancel sitting": "Annuler la session",
  "Cancel this sitting?": "Annuler cette session ?",
  "Card colour": "Couleur de la carte",
  Categories: "Catégories",
  Category: "Catégorie",
  Change: "Modifier",
  "Change home screen": "Changer d’écran d’accueil",
  "Change this note": "Modifier cette fiche",
  "Change this test": "Modifier ce test",
  "Changing this changes every balance in the class at once. Payments already recorded are untouched.":
    "Modifier ce montant recalcule tous les soldes de la classe d’un coup. Les paiements déjà enregistrés ne sont pas touchés.",
  "Changing this here changes it for": "Le modifier ici le modifie pour",
  "Chat with GetSchool on WhatsApp": "Discuter avec GetSchool sur WhatsApp",
  "Chat with us on WhatsApp": "Discutez avec nous sur WhatsApp",
  Check: "Vérifier",
  "Check the connection and try again. If it keeps happening, ask the school office.":
    "Vérifiez la connexion et réessayez. Si cela persiste, adressez-vous au secrétariat.",
  "Checking the balance": "Vérification du solde",
  "Checking what is done": "Vérification de ce qui est fait",
  Children: "Enfants",
  "Choose a child": "Choisissez un enfant",
  "Choose a class": "Choisissez une classe",
  "Choose a class and a student to see their card.":
    "Choisissez une classe et un élève pour afficher sa carte.",
  "Choose a class, or find a pupil":
    "Choisissez une classe, ou cherchez un élève",
  "Choose a class…": "Choisissez une classe…",
  "Choose a set…": "Choisissez un ensemble…",
  "Choose a student and add a photo; the card fills in from their record. Edits here are for this card only. Nothing is saved: the photo stays on this device and is gone when you leave the page. Download the PDF and print it at 100%.":
    "Choisissez un élève et ajoutez une photo ; la carte se remplit à partir de sa fiche. Les modifications faites ici ne valent que pour cette carte. Rien n’est enregistré : la photo reste sur cet appareil et disparaît dès que vous quittez la page. Téléchargez le PDF et imprimez-le à 100 %.",
  "Choose a year group…": "Choisissez un niveau…",
  "Choose files": "Choisir des fichiers",
  "Choose the class first": "Choisissez d’abord la classe",
  "Choose your home screen": "Choisissez votre écran d’accueil",
  City: "Ville",
  Class: "Classe",
  "Class average": "Moyenne de la classe",
  "Class avg": "Moy. classe",
  "Class high": "Meilleure note",
  Classes: "Classes",
  "Classes & subjects": "Classes et matières",
  "Clear approved": "Effacer les fiches approuvées",
  "Clear chat": "Effacer la conversation",
  "Clear it": "Effacer",
  "Clear them": "Les effacer",
  "Clear this term's approved notes?":
    "Effacer les fiches approuvées de ce trimestre ?",
  "Close now": "Clôturer maintenant",
  "Close sitting": "Clôturer la session",
  "Close the scanner": "Fermer le scanner",
  "Close this sitting now?": "Clôturer cette session maintenant ?",
  Closed: "Clôturé",
  Closes: "Clôture",
  Collected: "Encaissé",
  "Colour theme": "Thème de couleur",
  Compile: "Compiler",
  "Compiling the figures": "Compilation des résultats",
  "Computer-based test": "Épreuve sur ordinateur",
  "Conduct and skills": "Comportement et compétences",
  "Contact details": "Coordonnées",
  "Contact details are kept against each child, so a parent with three children here has three copies. Saving writes all of them at once, which is what stops one child&rsquo;s record going stale when a number changes.":
    "Les coordonnées sont conservées sur la fiche de chaque enfant : un parent de trois enfants inscrits ici en a donc trois exemplaires. L’enregistrement les met tous à jour en une fois, ce qui évite qu’une fiche reste périmée quand un numéro change.",
  Continue: "Continuer",
  Convert: "Convertir",
  Copy: "Copier",
  "Corrections are stamped with your name and the time, and a locked record refuses the write.":
    "Les corrections sont horodatées et portent votre nom ; un enregistrement verrouillé refuse l’écriture.",
  "Could not create the account": "Impossible de créer le compte",
  "Could not fetch the families": "Impossible de récupérer les familles",
  "Could not load this": "Impossible de charger cet élément",
  "Could not load this class": "Impossible de charger cette classe",
  "Could not load your children": "Impossible de charger vos enfants",
  "Could not open the register": "Impossible d’ouvrir l’appel",
  "Could not open the report card": "Impossible d’ouvrir le bulletin",
  "Could not open the score sheet": "Impossible d’ouvrir la grille de notes",
  "Counted as present. Recorded separately so the school can see a pattern.":
    "Compté comme présent. Enregistré à part pour que l’établissement puisse repérer une habitude.",
  "Counted out of the": "Calculé sur les",
  Create: "Créer",
  "Create a session": "Créer une session",
  "Create the session": "Créer la session",
  "Create your school on": "Créez votre établissement sur",
  "Create your school ·": "Créez votre établissement ·",
  "Credits left this month": "Crédits restants ce mois-ci",
  "Cropped to passport shape from the centre. Not uploaded.":
    "Recadrée au format photo d’identité depuis le centre. Non téléversée.",
  "Date of birth": "Date de naissance",
  "Date paid": "Date du paiement",
  "Dates, times, where to be. Bold and lists are available above the box.":
    "Dates, horaires, lieux. Le gras et les listes sont disponibles au-dessus du champ.",
  Day: "Jour",
  "Days absent": "Jours d’absence",
  "Days away": "Jours d’absence",
  "Days late": "Jours de retard",
  "Days open": "Jours d’ouverture",
  "Days present": "Jours de présence",
  "Days the school opens": "Jours d’ouverture de l’établissement",
  Delete: "Supprimer",
  "Delete this lesson note?": "Supprimer cette fiche de leçon ?",
  "Delete this test?": "Supprimer ce test ?",
  Department: "Service",
  "Details on the card": "Informations figurant sur la carte",
  "Diagram for this question": "Schéma pour cette question",
  Discard: "Abandonner",
  Discount: "Remise",
  "Discount (₦)": "Remise (₦)",
  Dismiss: "Ignorer",
  "Do this next": "À faire ensuite",
  Documents: "Documents",
  "Does my child need their own login?":
    "Mon enfant a-t-il besoin de son propre accès ?",
  "Does this change my other child?": "Cela modifie-t-il mon autre enfant ?",
  "Done — next pupil": "Terminé — élève suivant",
  Download: "Télécharger",
  "Download PDF": "Télécharger le PDF",
  "Download pupils (spreadsheet)": "Télécharger les élèves (tableur)",
  "Download statement (PDF)": "Télécharger le relevé (PDF)",
  Draft: "Brouillon",
  "Drafts used today": "Brouillons utilisés aujourd’hui",
  "Drag to move. Fit the face inside the oval.":
    "Faites glisser pour déplacer. Placez le visage dans l’ovale.",
  "Due date (optional)": "Date d’échéance (facultatif)",
  "Each teacher can draft a set number of notes a day, and the school has a monthly total. Both limits are set on the deployment, not here. Ask whoever set the site up to change them.":
    "Chaque enseignant peut rédiger un nombre défini de fiches par jour, et l’établissement dispose d’un total mensuel. Ces deux limites sont fixées au niveau du déploiement, et non ici. Adressez-vous à la personne qui a installé le site pour les modifier.",
  Edit: "Modifier",
  "Edit it yourself": "Le modifier vous-même",
  "Edit record": "Modifier la fiche",
  "Edit this record": "Modifier cette fiche",
  "Email me about results and announcements":
    "M’avertir par e-mail des résultats et des annonces",
  "Emergency contact": "Contact d’urgence",
  Ended: "Terminé",
  Ends: "Fin",
  "English or French, for your own screens only — this is not saved for the school. Everyone chooses their own, here or from the menu on any screen. What changes is the app's own wording: buttons, headings and labels. Names you have typed in — the school, pupils, staff, classes and subjects — stay exactly as they were entered.":
    "Anglais ou français, pour vos écrans uniquement — ce choix n’est pas enregistré pour l’établissement. Chacun choisit le sien, ici ou depuis le menu de n’importe quel écran. Ce qui change, c’est le vocabulaire de l’application : boutons, titres et libellés. Les noms que vous avez saisis — établissement, élèves, personnel, classes et matières — restent exactement tels qu’ils ont été enregistrés.",
  "Enter moves down · Ctrl+D copies the mark above · paste a block from Excel":
    "Entrée descend d’une ligne · Ctrl+D recopie la note du dessus · collez un bloc depuis Excel",
  "Enter ↵": "Entrée ↵",
  Established: "Fondé en",
  "Every CBT sitting that class has had this term.":
    "Toutes les sessions CBT qu’a passées cette classe ce trimestre.",
  "Every household with a sign-in, and the children on it.":
    "Chaque foyer disposant d’un accès, et les enfants qui y sont rattachés.",
  "Every pupil in it, with what they owe and what they have paid.":
    "Chaque élève de la classe, avec ce qu’il doit et ce qu’il a payé.",
  "Every pupil moves up one class automatically. Change this only for a special case.":
    "Chaque élève monte automatiquement d’une classe. Ne modifiez ceci que pour un cas particulier.",
  "Every pupil on record, with their class and their parents' contact details, as one spreadsheet that opens in Excel. Keep a copy at the end of every term.":
    "Tous les élèves enregistrés, avec leur classe et les coordonnées de leurs parents, dans un seul tableur qui s’ouvre dans Excel. Conservez-en une copie à la fin de chaque trimestre.",
  "Every school is paid up.":
    "Tous les établissements sont à jour de leurs paiements.",
  "Every year group this school runs is already on the list.":
    "Tous les niveaux proposés par cet établissement figurent déjà sur la liste.",
  "Everyone is marked present. Tap only the children who are not here — once for absent, again for late. Sending is final: it cannot be changed afterwards, and only a super administrator can amend it.":
    "Tout le monde est marqué présent. Ne touchez que les enfants absents — une fois pour absent, une seconde fois pour en retard. L’envoi est définitif : il ne pourra plus être modifié ensuite, et seul un super administrateur pourra le rectifier.",
  "Everything below still works. This is usually the connection.":
    "Tout ce qui se trouve en dessous fonctionne toujours. Il s’agit généralement de la connexion.",
  "Everything else on this page still works. This is usually the connection.":
    "Tout le reste de cette page fonctionne toujours. Il s’agit généralement de la connexion.",
  Expected: "Attendu",
  Export: "Exporter",
  "Export CSV": "Exporter en CSV",
  "Export broadsheet": "Exporter le relevé de notes",
  Families: "Familles",
  "Family search needs a one-time setup":
    "La recherche de familles nécessite une configuration unique",
  Female: "Féminin",
  "Fetching approved sets": "Récupération des ensembles approuvés",
  "Fetching payments": "Récupération des paiements",
  "Fetching sittings": "Récupération des sessions",
  "Fetching the children": "Récupération des enfants",
  "Fetching the class": "Récupération de la classe",
  "Fetching the families…": "Récupération des familles…",
  "Fetching the fees": "Récupération des frais",
  "Fetching the file": "Récupération du fichier",
  "Fetching the notice": "Récupération de l’annonce",
  "Fetching the notice board": "Récupération du tableau d’affichage",
  "Fetching the record": "Récupération de la fiche",
  "Fetching the report card": "Récupération du bulletin",
  "Fetching the roll": "Récupération de la liste",
  "Fetching the score sheet": "Récupération de la grille de notes",
  "Fetching the subjects": "Récupération des matières",
  "Fetching what is waiting": "Récupération des éléments en attente",
  "Fetching your classes": "Récupération de vos classes",
  "Fetching your staff": "Récupération de votre personnel",
  "Find a child": "Trouver un enfant",
  "Find a family already at the school":
    "Trouver une famille déjà inscrite dans l’établissement",
  "Find a pupil": "Trouver un élève",
  "Find a student…": "Trouver un élève…",
  "Find anything": "Tout rechercher",
  "Find the child. Their guardian’s details come from the admission form, and a sibling on the same email joins the same sign-in automatically.":
    "Trouvez l’enfant. Les coordonnées de son tuteur proviennent du dossier d’inscription, et un frère ou une sœur enregistré avec la même adresse e-mail rejoint automatiquement le même accès.",
  "Finding your notes": "Recherche de vos fiches",
  "Finding your tests": "Recherche de vos tests",
  Finish: "Terminer",
  "First name": "Prénom",
  "First password": "Premier mot de passe",
  "Flyer or photo": "Affiche ou photo",
  "For the report card, where there is no room for the name. Left empty, it is made from the name.":
    "Pour le bulletin, où le nom complet ne tient pas. Laissé vide, il est construit à partir du nom.",
  From: "De",
  "From GetSchool": "De la part de GetSchool",
  "From their own sign-in, never past the close":
    "Depuis leur propre accès, jamais après la clôture",
  "From the school office": "De la part du secrétariat",
  "From your school": "De votre établissement",
  Gender: "Sexe",
  General: "Général",
  "Generate another password": "Générer un autre mot de passe",
  Genotype: "Génotype",
  "Get your school running": "Mettez votre établissement en route",
  "GetSchool AI is reading the objectives from your note":
    "GetSchool AI lit les objectifs de votre fiche",
  "GetSchool AI is reading your pages": "GetSchool AI lit vos pages",
  "GetSchool AI is running without a cap for this school. An allowance on the school record limits what can be spent in a month.":
    "GetSchool AI fonctionne sans plafond pour cet établissement. Une enveloppe inscrite sur la fiche de l’établissement limite ce qui peut être dépensé en un mois.",
  "GetSchool AI is still writing":
    "GetSchool AI est encore en train de rédiger",
  "GetSchool AI is thinking": "GetSchool AI réfléchit",
  "GetSchool AI is writing your note": "GetSchool AI rédige votre fiche",
  "GetSchool AI is writing your questions": "GetSchool AI rédige vos questions",
  "GetSchool AI notes": "Fiches GetSchool AI",
  "Getting pupils in": "Chargement des élèves",
  "Go there": "Y aller",
  "Going to:": "Destinataires :",
  Grade: "Note",
  "Grading and position": "Notation et rang",
  "Grading key": "Légende des notes",
  "Grading scale": "Barème de notation",
  Graduated: "Sorti",
  "Guardian’s phone": "Téléphone du tuteur",
  "Hand in your paper?": "Rendre votre copie ?",
  "Handed in": "Rendu",
  Health: "Santé",
  "Held — nothing has gone out yet": "En attente — rien n’a encore été envoyé",
  "Hide the setup list": "Masquer la liste de configuration",
  Highest: "Maximum",
  "Highest average": "Meilleure moyenne",
  "Hold it at the top of the board": "L’épingler en haut du tableau",
  "Home address": "Adresse du domicile",
  House: "Maison",
  "How are AI credits shared?": "Comment les crédits IA sont-ils partagés ?",
  "How credits work": "Fonctionnement des crédits",
  "How do I mark the register?": "Comment faire l’appel ?",
  "How the school can reach you.": "Comment l’établissement peut vous joindre.",
  "How the school reaches you": "Comment l’établissement vous joint",
  "How these dates are used": "Utilisation de ces dates",
  "I have written it down": "Je l’ai noté",
  "If this session was only for testing, it can be deleted":
    "Si cette année n’a servi qu’à des essais, elle peut être supprimée",
  "If your school calls": "Si votre établissement appelle",
  "Improve mine": "Améliorer la mienne",
  "Interface colour": "Couleur de l’interface",
  Interpretation: "Interprétation",
  "Is this child&rsquo;s family already at the school?":
    "La famille de cet enfant est-elle déjà inscrite dans l’établissement ?",
  "Issue new PIN": "Émettre un nouveau code",
  "It appears on score sheets, lesson notes and report cards for the groups you tick.":
    "Elle figure sur les grilles de notes, les fiches de leçon et les bulletins des niveaux que vous cochez.",
  "It may have been cancelled.": "Elle a peut-être été annulée.",
  "It may have been removed by the school office. Anything still current is on the notices screen.":
    "Elle a peut-être été retirée par le secrétariat. Tout ce qui est encore d’actualité se trouve sur l’écran des annonces.",
  Item: "Poste",
  "Its report cards are frozen and parents keep a saved copy. Reopen it only to correct something; the school stays in the term it is in now.":
    "Ses bulletins sont figés et les parents en conservent une copie. Ne le rouvrez que pour corriger quelque chose ; l’établissement reste dans le trimestre où il se trouve actuellement.",
  "Keep it": "La conserver",
  "Keep it bookmarked — if a class is ever emptied or a term rolls over, the step that needs doing turns itself back on. Nothing here is a stored flag; every tick is counted from what is actually in the school.":
    "Gardez cette page en favori — si une classe est vidée ou qu’un trimestre bascule, l’étape concernée se réactive d’elle-même. Rien ici n’est un indicateur enregistré ; chaque coche est calculée à partir de ce qui se trouve réellement dans l’établissement.",
  "Keep writing": "Continuer à rédiger",
  Kind: "Type",
  Language: "Langue",
  /* The header's flag button: it shows the flag of the language the tap goes
     to, so the label names the destination rather than the current language. */
  "Switch to {language}": "Passer en {language}",
  "Last 7 days": "7 derniers jours",
  "Last signed in": "Dernière connexion",
  Late: "En retard",
  Later: "Plus tard",
  "Leave all of these off to send it to the whole school.":
    "Ne cochez aucune de ces cases pour l’envoyer à tout l’établissement.",
  "Leave all three untouched if every stream takes it. Plenty of schools do not stream at all.":
    "Ne touchez à aucune des trois si toutes les séries la suivent. Beaucoup d’établissements n’ont pas de séries du tout.",
  "Lesson notes can now pick a topic from this by week.":
    "Les fiches de leçon peuvent désormais y puiser un sujet, semaine par semaine.",
  "Let teachers draft lesson notes with GetSchool AI":
    "Autoriser les enseignants à rédiger des fiches de leçon avec GetSchool AI",
  Loading: "Chargement",
  Locked: "Verrouillé",
  Lowest: "Minimum",
  Male: "Masculin",
  Mark: "Note",
  "Mark ranges": "Plages de notes",
  "Marking guide": "Barème de correction",
  "Marking guide:": "Barème de correction :",
  "Marking scheme PDF": "Barème de correction en PDF",
  Marks: "Notes",
  "Mid-term break": "Congé de mi-trimestre",
  "Middle name": "Deuxième prénom",
  "Minutes each pupil gets": "Minutes accordées à chaque élève",
  More: "Plus",
  Motto: "Devise",
  "Move earlier": "Avancer",
  "Move later": "Reculer",
  "Move up to the next class (normal)":
    "Passer à la classe supérieure (cas normal)",
  "Moving a child here moves them on the register and the broadsheet too.":
    "Déplacer un enfant ici le déplace aussi sur l’appel et sur le relevé de notes.",
  "Mr.": "M.",
  "Mrs.": "Mme",
  "My children": "Mes enfants",
  "My classes": "Mes classes",
  Name: "Nom",
  "Name or admission no.": "Nom ou n° de matricule",
  "Needs you": "Requiert votre attention",
  "Never closed. A school runs one session at a time.":
    "Jamais clôturée. Un établissement ne mène qu’une année scolaire à la fois.",
  "New PIN": "Nouveau code",
  "New enquiries": "Nouvelles demandes",
  "New lesson note": "Nouvelle fiche de leçon",
  "New note": "Nouvelle fiche",
  "New session": "Nouvelle année scolaire",
  "New test": "Nouveau test",
  "Next picture": "Image suivante",
  "Next term begins": "Rentrée du prochain trimestre",
  "No PIN": "Aucun code",
  "No answer.": "Pas de réponse.",
  "No approved": "Aucune approuvée",
  "No break set": "Aucun congé défini",
  "No card compiled for this term": "Aucun bulletin compilé pour ce trimestre",
  "No child here matches “": "Aucun enfant ici ne correspond à « ",
  "No child is linked to this account":
    "Aucun enfant n’est rattaché à ce compte",
  "No child matches “": "Aucun enfant ne correspond à « ",
  "No child names this account yet. Admit one above, or tick this family against a child on Sign-ins.":
    "Aucun enfant ne désigne encore ce compte. Inscrivez-en un ci-dessus, ou cochez cette famille sur la fiche d’un enfant depuis Accès.",
  "No children linked yet. Ask the school office.":
    "Aucun enfant rattaché pour l’instant. Adressez-vous au secrétariat.",
  "No class note yet": "Aucune fiche de classe pour l’instant",
  "No classes in this section.": "Aucune classe dans cette section.",
  "No classes yet": "Aucune classe pour l’instant",
  "No family matches that. Fill the details below and a new sign-in is made.":
    "Aucune famille ne correspond. Renseignez les informations ci-dessous et un nouvel accès sera créé.",
  "No fees published yet": "Aucun frais publié pour l’instant",
  "No fees set for": "Aucun frais défini pour",
  "No lesson notes yet this term": "Aucune fiche de leçon ce trimestre",
  "No logo yet": "Aucun logo pour l’instant",
  "No monthly limit": "Aucune limite mensuelle",
  "No objectives yet": "Aucun objectif pour l’instant",
  "No payment recorded this term.": "Aucun paiement enregistré ce trimestre.",
  "No payment was recorded as paid on these dates.":
    "Aucun paiement n’a été enregistré à ces dates.",
  "No picture": "Aucune image",
  "No question typed": "Aucune question saisie",
  "No questions yet": "Aucune question pour l’instant",
  "No register for that day": "Aucun appel pour ce jour",
  "No register has been taken yet this term":
    "Aucun appel n’a encore été fait ce trimestre",
  "No remark yet.": "Aucune appréciation pour l’instant.",
  "No results compiled for this class yet.":
    "Aucun résultat compilé pour cette classe pour l’instant.",
  "No results compiled yet": "Aucun résultat compilé pour l’instant",
  "No results have been published yet": "Aucun résultat n’a encore été publié",
  "No sign-in was created": "Aucun accès n’a été créé",
  "No subjects are offered to this class yet":
    "Aucune matière n’est encore proposée à cette classe",
  "No subjects yet": "Aucune matière pour l’instant",
  "No such sitting": "Session introuvable",
  "No summary was recorded.": "Aucun résumé n’a été enregistré.",
  "No tests set this term": "Aucun test prévu ce trimestre",
  "Nobody has drafted anything yet this month.":
    "Personne n’a encore rien rédigé ce mois-ci.",
  "Nobody has this year group on their profile yet. Set it under Teachers.":
    "Personne n’a encore ce niveau sur son profil. Définissez-le sous Enseignants.",
  "Nobody here matches that.": "Personne ici ne correspond.",
  "Nobody matches that search": "Personne ne correspond à cette recherche",
  "Nobody matches “": "Personne ne correspond à « ",
  None: "Aucun",
  "Not answered:": "Sans réponse :",
  "Not marked": "Non noté",
  "Not now": "Pas maintenant",
  "Not read yet": "Pas encore lu",
  "Not ready for parents yet": "Pas encore prêt pour les parents",
  "Not saved": "Non enregistré",
  "Not sent to the school yet": "Pas encore envoyé à l’établissement",
  "Not set": "Non défini",
  Note: "Remarque",
  "Nothing compiled for this class yet":
    "Rien de compilé pour cette classe pour l’instant",
  "Nothing here matches &ldquo;": "Rien ici ne correspond à « ",
  "Nothing is deleted and no password changes. A child who had their own login keeps signing in with it — it just stops being a separate kind of account, and their record is attached to it properly instead of by a field nothing else reads.":
    "Rien n’est supprimé et aucun mot de passe ne change. Un enfant qui disposait de son propre accès continue de s’y connecter — ce compte cesse simplement d’être d’un type à part, et sa fiche y est rattachée correctement, au lieu de l’être par un champ que rien d’autre ne lit.",
  "Nothing is waiting": "Rien en attente",
  "Nothing is waiting. You are up to date.":
    "Rien en attente. Vous êtes à jour.",
  "Nothing needs you": "Rien ne vous attend",
  "Nothing left on this list": "Plus rien sur cette liste",
  "Nothing matches “": "Rien ne correspond à « ",
  "Nothing on file yet": "Rien au dossier pour l’instant",
  "Nothing paid yet this term.": "Aucun paiement effectué ce trimestre.",
  "Nothing received": "Rien reçu",
  "Nothing to choose from": "Aucun choix disponible",
  "Nothing to read": "Rien à lire",
  Notice: "Annonce",
  Notices: "Annonces",
  Notifications: "Notifications",
  Objectives: "Objectifs",
  Occupation: "Profession",
  "Offline — kept on this computer": "Hors ligne — conservé sur cet ordinateur",
  "Older accounts to tidy up": "Anciens comptes à régulariser",
  "On the roll": "Sur la liste",
  Onboarding: "Prise en main",
  "Once the office admits children into this class they show up here.":
    "Dès que le secrétariat inscrira des enfants dans cette classe, ils apparaîtront ici.",
  "One computer per pupil. If your PIN will not work, put your hand up — do not keep trying.":
    "Un ordinateur par élève. Si votre code ne fonctionne pas, levez la main — n’insistez pas.",
  "One line. This is what shows on the board and the bell.":
    "Une seule ligne. C’est ce qui s’affiche sur le tableau et sur la cloche.",
  "One picture, shown under the notice. A poster, a circular, a photograph. Keep it under 2 MB.":
    "Une seule image, affichée sous l’annonce. Une affiche, une circulaire, une photographie. Ne dépassez pas 2 Mo.",
  "One thing still to do": "Une chose reste à faire",
  "One topic per line. Two weeks usually covers more than one. Leave a block empty if nothing is taught in it — a mid-term break, or exams.":
    "Un sujet par ligne. Deux semaines en couvrent généralement plusieurs. Laissez un bloc vide si rien n’y est enseigné — un congé de mi-trimestre, ou des examens.",
  "Only a super administrator can amend a sent register.":
    "Seul un super administrateur peut rectifier un appel déjà envoyé.",
  "Only certain classes": "Seulement certaines classes",
  "Only the school's super administrator can delete a session together with its records. Ask them, or close the session instead: nothing is lost and every report card stays readable.":
    "Seul le super administrateur de l’établissement peut supprimer une année scolaire avec ses enregistrements. Adressez-vous à lui, ou clôturez plutôt l’année : rien n’est perdu et tous les bulletins restent consultables.",
  "Only these groups will be offered it.":
    "Seuls ces niveaux se la verront proposer.",
  "Open PDF": "Ouvrir le PDF",
  "Open a CBT sitting": "Ouvrir une session CBT",
  "Open a sitting": "Ouvrir une session",
  "Open score grid": "Ouvrir la grille de notes",
  "Open sitting": "Ouvrir la session",
  "Open the full picture": "Ouvrir l’image en entier",
  "Open the score sheet": "Ouvrir la grille de notes",
  "Open this address on every lab computer. Pupils type their admission number and the PIN on their slip.":
    "Ouvrez cette adresse sur chaque ordinateur de la salle. Les élèves saisissent leur numéro de matricule et le code figurant sur leur coupon.",
  "Opening the register": "Ouverture de l’appel",
  "Opening the scheme": "Ouverture de la progression",
  "Opening the sitting": "Ouverture de la session",
  Opens: "Ouverture",
  Optional: "Facultatif",
  "Optional. A meeting notice should go once the meeting has happened.":
    "Facultatif. Une annonce de réunion doit disparaître une fois la réunion passée.",
  "Optional. Diamond, Ruby, Set B. The year group stays underneath.":
    "Facultatif. Diamond, Ruby, Set B. Le niveau reste indiqué en dessous.",
  "Or write your own": "Ou rédigez la vôtre",
  Outstanding: "Reste à payer",
  Overview: "Vue d’ensemble",
  "PDF or photo, up to": "PDF ou photo, jusqu’à",
  "PIN slips (PDF)": "Coupons de code (PDF)",
  "PINs for new pupils": "Codes pour les nouveaux élèves",
  Page: "Page",
  "Paid by": "Payé par",
  "Paid in full": "Intégralement payé",
  "Paid so far": "Payé à ce jour",
  "Paid, but it is not showing?": "Vous avez payé, mais rien ne s’affiche ?",
  "Parent / guardian": "Parent / tuteur",
  "Parent and student logins made before the two became one account.":
    "Accès parent et élève créés avant que les deux ne soient fusionnés en un seul compte.",
  "Pass rate": "Taux de réussite",
  "Past sessions": "Années précédentes",
  "Paste your note here, then press Improve mine.":
    "Collez votre fiche ici, puis appuyez sur Améliorer la mienne.",
  "Payments and receipts": "Paiements et reçus",
  "Payments appear once the school office records them — usually the same day. If a transfer is not here after that, send the office your transfer reference.":
    "Les paiements apparaissent dès que le secrétariat les enregistre — en général le jour même. Si un virement n’y figure toujours pas ensuite, transmettez au secrétariat votre référence de virement.",
  "Payments this term": "Paiements de ce trimestre",
  "Personal details": "Informations personnelles",
  Photo: "Photo",
  "Photograph your note": "Photographiez votre fiche",
  "Pick a class to see every child in it, or type a surname or admission number to find one child anywhere in the school.":
    "Choisissez une classe pour en voir tous les enfants, ou saisissez un nom de famille ou un numéro de matricule pour trouver un enfant où qu’il soit dans l’établissement.",
  "Pick any colour": "Choisissez n’importe quelle couleur",
  "Pick one on the left to set what it pays this term.":
    "Choisissez-en une à gauche pour définir ce qu’elle paie ce trimestre.",
  "Picture uploads are not set up on this deployment yet. Add":
    "L’envoi d’images n’est pas encore configuré sur ce déploiement. Ajoutez",
  Pinned: "Épinglé",
  "Point the camera at the QR square": "Dirigez la caméra vers le carré QR",
  Pos: "Rang",
  "Pos.": "Rang",
  "Position in class": "Rang dans la classe",
  "Position in each subject is always printed — it tells a parent where to put the extra lesson. This governs the single overall ranking only, the one that says a child came 20th of 24. Switching it off hides it from the report card and the parent portal; staff still see it on the broadsheet and the results screen, because the office needs it to run the school.":
    "Le rang dans chaque matière est toujours imprimé — il indique au parent où placer les cours de soutien. Ce réglage ne concerne que le classement général unique, celui qui dit qu’un enfant est 20e sur 24. Le désactiver le masque sur le bulletin et sur le portail des parents ; le personnel continue de le voir sur le relevé de notes et sur l’écran des résultats, car le secrétariat en a besoin pour faire fonctionner l’établissement.",
  "Prepare family search": "Préparer la recherche de familles",
  Present: "Présent",
  "Press New note to start one.":
    "Appuyez sur Nouvelle fiche pour en commencer une.",
  "Press New test to set one.": "Appuyez sur Nouveau test pour en créer un.",
  "Press Write it with GetSchool AI. It takes about twenty seconds.":
    "Appuyez sur Rédiger avec GetSchool AI. Cela prend une vingtaine de secondes.",
  Preview: "Aperçu",
  Previous: "Précédent",
  "Previous picture": "Image précédente",
  Principal: "Chef d’établissement",
  "Print on": "Imprimer sur",
  "Print the school stamp under the head's comment":
    "Imprimer le cachet de l’établissement sous l’appréciation du chef d’établissement",
  "Printed on every report card, on screen and in the PDF. A square PNG with a transparent background looks best. Under 2 MB.":
    "Imprimé sur chaque bulletin, à l’écran comme dans le PDF. Un PNG carré à fond transparent donne le meilleur résultat. Moins de 2 Mo.",
  Proprietor: "Promoteur",
  "Psychomotor and affective ratings":
    "Évaluations psychomotrices et comportementales",
  "Publish class": "Publier la classe",
  Published: "Publié",
  "Publishing now sends them with those parts blank.":
    "Publier maintenant les envoie avec ces parties vides.",
  "Pull back": "Retirer",
  "Pull it back": "Le retirer",
  "Pull this sheet back?": "Retirer cette grille ?",
  "Pupils sign in at the exam address with their admission number and a PIN issued now.":
    "Les élèves se connectent à l’adresse de l’examen avec leur numéro de matricule et un code émis maintenant.",
  "QR code for the exam address": "Code QR vers l’adresse de l’examen",
  Qualification: "Diplôme",
  Question: "Question",
  "Question 4 has two correct options. The theory section needs one more question.":
    "La question 4 comporte deux bonnes réponses. La partie rédaction nécessite une question de plus.",
  "Question bank": "Banque de questions",
  "Question paper PDF": "Sujet d’examen en PDF",
  "Question set": "Jeu de questions",
  "Questions and options in a different order on each screen, so neighbours cannot copy.":
    "Questions et réponses dans un ordre différent sur chaque écran, pour que les voisins ne puissent pas copier.",
  Ratings: "Évaluations",
  "Read the": "Consultez le",
  "Read the objectives from my note": "Lire les objectifs de ma fiche",
  "Read them again from the note": "Les relire depuis la fiche",
  Receipt: "Reçu",
  "Receipt PDF": "Reçu en PDF",
  Received: "Reçu",
  "Record a payment": "Enregistrer un paiement",
  "Record and issue receipt": "Enregistrer et délivrer le reçu",
  "Recorded against the wrong child.": "Enregistré sur le mauvais enfant.",
  Ref: "Réf.",
  Refills: "Recharges",
  Refresh: "Actualiser",
  Register: "Appel",
  Registers: "Appels",
  Remark: "Appréciation",
  "Remarks & ratings": "Appréciations et évaluations",
  Remove: "Retirer",
  "Remove it": "Le retirer",
  "Remove picture": "Retirer l’image",
  "Remove the image": "Retirer l’image",
  "Remove this document?": "Retirer ce document ?",
  "Remove this notice?": "Retirer cette annonce ?",
  "Remove this question": "Retirer cette question",
  "Remove your photograph": "Retirer votre photographie",
  Reopen: "Rouvrir",
  "Reopen this term": "Rouvrir ce trimestre",
  "Repeat this class": "Redoubler cette classe",
  "Report cards for this class have not been built yet":
    "Les bulletins de cette classe n’ont pas encore été établis",
  "Reset from record": "Réinitialiser depuis la fiche",
  "Reset link goes to": "Le lien de réinitialisation est envoyé à",
  Results: "Résultats",
  "Results notices, fee reminders and the call nobody wants to make all go here. Teachers cannot see this page — only the office can.":
    "Les annonces de résultats, les rappels de frais et l’appel que personne n’a envie de passer vont tous ici. Les enseignants ne voient pas cette page — seul le secrétariat y a accès.",
  Retire: "Archiver",
  Reverse: "Annuler",
  "Reverse it": "L’annuler",
  Reversed: "Annulé",
  "Reversed by the school:": "Annulé par l’établissement :",
  "Review and submit": "Vérifier et envoyer",
  "Running low. When credits run out, teachers can still write by hand. Only the drafting stops.":
    "Bientôt épuisés. Une fois les crédits consommés, les enseignants peuvent toujours rédiger à la main. Seule la rédaction assistée s’arrête.",
  "STUDENT ID CARD": "CARTE D’ÉLÈVE",
  "Same fees for": "Mêmes frais pour",
  "Same order as the": "Même ordre que",
  Sat: "Sam",
  "Sat this paper but no longer on this class’s roll":
    "A passé cette épreuve mais ne figure plus sur la liste de cette classe",
  Save: "Enregistrer",
  "Save PDF": "Enregistrer le PDF",
  "Save and close": "Enregistrer et fermer",
  "Save as PDF": "Enregistrer en PDF",
  "Save changes": "Enregistrer les modifications",
  "Save dates": "Enregistrer les dates",
  "Save details": "Enregistrer les informations",
  "Save draft": "Enregistrer le brouillon",
  "Save fees": "Enregistrer les frais",
  "Save for the school": "Enregistrer pour l’établissement",
  "Save it as a PDF and teach from it. It stays here for the rest of the term.":
    "Enregistrez-la en PDF et faites cours avec. Elle reste ici jusqu’à la fin du trimestre.",
  "Save ratings": "Enregistrer les évaluations",
  "Save the amendment": "Enregistrer la rectification",
  "Save the name": "Enregistrer le nom",
  "Save the scheme": "Enregistrer la progression",
  Saved: "Enregistré",
  "Saved as": "Enregistré sous",
  "Saved before": "Déjà enregistré",
  "Saved to your device. It does not change, and opening it costs nothing. The school office can export the day-by-day records behind it.":
    "Enregistré sur votre appareil. Il ne change pas, et l’ouvrir ne coûte rien. Le secrétariat peut exporter le détail jour par jour qui le sous-tend.",
  Saving: "Enregistrement",
  "Saving updates all": "L’enregistrement met à jour les",
  "Scheme of work": "Progression",
  "Scholarship, sibling, staff child…": "Bourse, fratrie, enfant du personnel…",
  "School logo": "Logo de l’établissement",
  "Score (/": "Note (/",
  "Score range": "Plage de notes",
  "Score sheet": "Grille de notes",
  "Score sheet (PDF)": "Grille de notes (PDF)",
  Scores: "Notes",
  "Scores marked * are objectives plus whatever theory has been marked so far. Mark the rest before you type them in.":
    "Les notes suivies d’un * correspondent aux QCM plus la rédaction corrigée à ce jour. Corrigez le reste avant de les saisir.",
  "Search a name, staff number or subject…":
    "Rechercher un nom, un matricule d’agent ou une matière…",
  "Search by parent name, phone or email":
    "Rechercher par nom de parent, téléphone ou e-mail",
  "Search by surname, first name, phone or email":
    "Rechercher par nom, prénom, téléphone ou e-mail",
  "Search families": "Rechercher des familles",
  "Search name or admission number…":
    "Rechercher un nom ou un numéro de matricule…",
  "Search teachers": "Rechercher des enseignants",
  "Search the comment bank by number or word":
    "Rechercher dans la banque d’appréciations par numéro ou par mot",
  "Section A: objectives (": "Partie A : QCM (",
  "Section B: theory (": "Partie B : rédaction (",
  "Send back": "Renvoyer",
  "Send it back": "Le renvoyer",
  "Send it now": "L’envoyer maintenant",
  "Send now": "Envoyer maintenant",
  "Send the register": "Envoyer l’appel",
  "Send this test back": "Renvoyer ce test",
  "Send today's register?": "Envoyer l’appel du jour ?",
  Sent: "Envoyé",
  "Sent back by the office": "Renvoyé par le secrétariat",
  "Sent back to you": "Vous a été renvoyé",
  "Sent by GetSchool to every school on the platform. Your school's office did not write this and cannot change it.":
    "Envoyé par GetSchool à tous les établissements de la plateforme. Le secrétariat de votre établissement n’en est pas l’auteur et ne peut pas le modifier.",
  "Sent for approval": "Envoyé pour approbation",
  Session: "Année scolaire",
  "Session name": "Nom de l’année scolaire",
  "Set separately for the two halves of the school.":
    "Défini séparément pour les deux cycles de l’établissement.",
  "Set the fees": "Définir les frais",
  "Set up your school": "Configurez votre établissement",
  Settings: "Paramètres",
  "Setup is the part with an order. What follows is a rhythm, and it is short:":
    "La configuration est la partie qui suit un ordre précis. Ce qui vient ensuite est un rythme, et il est court :",
  "Short code": "Code court",
  "Short name": "Nom abrégé",
  Shortcuts: "Raccourcis",
  "Show more families": "Afficher plus de familles",
  "Show the child's overall position in the class":
    "Afficher le rang général de l’enfant dans la classe",
  "Show the class highest, average and lowest":
    "Afficher la meilleure note, la moyenne et la plus basse de la classe",
  "Show the objective score on submit": "Afficher la note des QCM à la remise",
  "Showing the first": "Affichage des",
  "Shuffle for each pupil": "Mélanger pour chaque élève",
  "Sign in to your exam": "Connectez-vous à votre examen",
  "Signature &amp; date": "Signature et date",
  "Signed in": "Connecté",
  "So the app around you will not change when you save this. Everybody else&rsquo;s will.":
    "L’application ne changera donc pas d’aspect pour vous lorsque vous enregistrerez. Elle changera pour tous les autres.",
  "Some classes are still on the old names":
    "Certaines classes portent encore les anciens noms",
  "Some theory is not marked yet":
    "Une partie de la rédaction n’est pas encore corrigée",
  "Somebody signed in with this admission number and PIN somewhere else. The answers are safe — they moved with it. If that was not you, tell the invigilator now.":
    "Quelqu’un s’est connecté ailleurs avec ce numéro de matricule et ce code. Les réponses sont intactes — elles ont suivi. Si ce n’était pas vous, prévenez le surveillant immédiatement.",
  "Staff no.": "N° d’agent",
  Start: "Début",
  "Start exam": "Commencer l’examen",
  "Start typing to find the child.":
    "Commencez à saisir pour trouver l’enfant.",
  Starts: "Début",
  "State of origin": "Région d’origine",
  "Statement PDF": "Relevé en PDF",
  Status: "Statut",
  "Step down one class": "Redescendre d’une classe",
  Stop: "Arrêter",
  "Stop showing it after": "Cesser de l’afficher après le",
  Streams: "Séries",
  Student: "Élève",
  "Student Terminal Report Sheet": "Bulletin trimestriel de l’élève",
  "Student not found": "Élève introuvable",
  "Student record": "Fiche de l’élève",
  Students: "Élèves",
  "Students screen": "Écran des élèves",
  "Students taught": "Élèves enseignés",
  Subject: "Matière",
  Subjects: "Matières",
  "Subjects are attached to a section under Subjects. Once this class's section has some, they appear here.":
    "Les matières sont rattachées à une section sous Matières. Dès que la section de cette classe en comportera, elles apparaîtront ici.",
  Submitted: "Remis",
  "Suggest one": "En proposer une",
  Summary: "Résumé",
  Surname: "Nom de famille",
  "Take a photo": "Prendre une photo",
  "Take down": "Retirer",
  "Take it down": "La retirer",
  "Take it now": "Le faire maintenant",
  "Tap Ratings beside a child to score psychomotor and affective traits 1 to 5. They print on the report card.":
    "Touchez Évaluations à côté d’un enfant pour noter de 1 à 5 les aptitudes psychomotrices et comportementales. Elles figurent sur le bulletin.",
  "Tap a child to move them between present and absent. It changes what their report card says, so it is written to the activity log against your name and counted on the register itself.":
    "Touchez un enfant pour le faire passer de présent à absent. Cela modifie ce qu’indique son bulletin : l’opération est donc inscrite au journal d’activité à votre nom et comptabilisée sur l’appel lui-même.",
  Teachers: "Enseignants",
  "Tell the parent on WhatsApp": "Prévenir le parent sur WhatsApp",
  "Teller or transfer reference (optional)":
    "Référence du versement ou du virement (facultatif)",
  Term: "Trimestre",
  "Term average": "Moyenne du trimestre",
  Test: "Test",
  "That notice is gone": "Cette annonce n’existe plus",
  "The count starts again at 1am.": "Le décompte repart à 1 h du matin.",
  "The email address becomes their sign-in. If they already have one for another child, this child is added to it and no second account is made.":
    "L’adresse e-mail devient leur accès. S’ils en ont déjà un pour un autre enfant, celui-ci y est ajouté et aucun second compte n’est créé.",
  "The fees could not be loaded": "Les frais n’ont pas pu être chargés",
  "The mid-term break is not a teaching week: the week counter, the term card and every scheme of work skip it, and nobody is asked for a register that week. Attendance is counted out of the days the school opens, and the date the next term begins is printed on report cards.":
    "Le congé de mi-trimestre n’est pas une semaine de cours : le compteur de semaines, la fiche du trimestre et toutes les progressions l’ignorent, et personne n’a d’appel à faire cette semaine-là. L’assiduité est calculée sur les jours d’ouverture de l’établissement, et la date de la rentrée du trimestre suivant est imprimée sur les bulletins.",
  "The notice": "L’annonce",
  "The office cannot send these to parents until they are done.":
    "Le secrétariat ne peut pas les envoyer aux parents tant qu’ils ne sont pas terminés.",
  "The office compiles results once every subject teacher has entered their marks. Your remarks can be written the moment that is done.":
    "Le secrétariat compile les résultats une fois que tous les enseignants ont saisi leurs notes. Vos appréciations peuvent être rédigées dès que c’est fait.",
  "The office has it. You will see it move to Approved, or come back with a reason. Edit it to make a change and send again.":
    "Le secrétariat l’a reçu. Vous le verrez passer à Approuvé, ou vous revenir avec un motif. Modifiez-le pour y apporter un changement, puis renvoyez-le.",
  "The office says which subjects and year groups you take. Once they have, your scheme of work appears here.":
    "Le secrétariat détermine les matières et les niveaux dont vous avez la charge. Une fois que ce sera fait, votre progression apparaîtra ici.",
  "The oldest of these has been waiting":
    "Le plus ancien d’entre eux attend depuis",
  "The one that is actually switched on.": "Celui qui est réellement activé.",
  "The pupil sees how many objectives they got right. Theory is still marked by the teacher.":
    "L’élève voit combien de QCM il a réussis. La rédaction reste corrigée par l’enseignant.",
  "The pupils’ answers were deleted thirty days after the sitting closed. This summary is what is kept.":
    "Les réponses des élèves ont été supprimées trente jours après la clôture de la session. Ce résumé est ce qui en est conservé.",
  "The school has no current term":
    "L’établissement n’a pas de trimestre en cours",
  "The school has not released this term's report card yet. You will be notified when they do.":
    "L’établissement n’a pas encore publié le bulletin de ce trimestre. Vous serez prévenu dès qu’il le fera.",
  "The school nurse and the class teacher see this. It is the only place they will look if something happens on the field.":
    "L’infirmier scolaire et le professeur principal y ont accès. C’est le seul endroit qu’ils consulteront s’il se passe quelque chose sur le terrain.",
  "The session and its three terms are removed. If anything has been filed in it, such as marks, registers or report cards, you will be told before anything else happens.":
    "L’année scolaire et ses trois trimestres sont supprimés. Si quoi que ce soit y a été enregistré — notes, appels ou bulletins — vous en serez averti avant toute autre opération.",
  "The standard term is": "Le trimestre standard compte",
  "The subject teacher fills these in under Remarks. You can publish anyway, and the card will go out with those parts blank.":
    "L’enseignant de la matière les renseigne sous Appréciations. Vous pouvez publier malgré tout : le bulletin partira avec ces parties vides.",
  "Then the term itself": "Puis le trimestre lui-même",
  Theory: "Rédaction",
  "Theory to mark": "Rédaction à corriger",
  There: "Là",
  "There is nothing to choose here yet. Go back and pick something else, or ask an administrator to set this up.":
    "Il n’y a encore rien à choisir ici. Revenez en arrière et sélectionnez autre chose, ou demandez à un administrateur de le configurer.",
  These: "Ces",
  "These cards are not finished": "Ces bulletins ne sont pas terminés",
  "They will be able to enter marks for": "Il pourra saisir des notes pour",
  "This card is the property of": "Cette carte est la propriété de",
  "This child has missed enough school to affect their marks. Consider contacting the guardian.":
    "Cet enfant a manqué suffisamment de cours pour que ses notes s’en ressentent. Envisagez de contacter son tuteur.",
  "This class is not finished": "Cette classe n’est pas terminée",
  "This exam moved to another computer":
    "Cet examen est passé sur un autre ordinateur",
  "This register is read-only": "Cet appel est en lecture seule",
  "This sitting could not be opened": "Cette session n’a pas pu être ouverte",
  "This term is closed": "Ce trimestre est clos",
  "This test has no questions.": "Ce test ne comporte aucune question.",
  "Tidy them up": "Les régulariser",
  "Tidy up the class names": "Régulariser les noms de classe",
  "Time left": "Temps restant",
  "Time ran out. Everything you had answered was saved and handed in.":
    "Le temps est écoulé. Tout ce que vous aviez répondu a été enregistré et remis.",
  "Times late": "Retards",
  Tips: "Conseils",
  Title: "Civilité",
  To: "À",
  "To do": "À faire",
  Today: "Aujourd’hui",
  "Today&apos;s register for": "Appel du jour pour",
  "Today's register": "Appel du jour",
  "Top of the class": "Premier de la classe",
  Total: "Total",
  "Total for the term": "Total du trimestre",
  "Total per pupil": "Total par élève",
  "Two years, like 2026/2027.": "Deux années, par exemple 2026/2027.",
  "Type a name or admission number":
    "Saisissez un nom ou un numéro de matricule",
  "Type a number — 39 — or a word like homework":
    "Saisissez un numéro — 39 — ou un mot comme devoirs",
  "Type it instead": "La saisir à la place",
  "Type it out": "La saisir",
  "Type the session name to confirm":
    "Saisissez le nom de l’année scolaire pour confirmer",
  "Type your answer here. It saves as you go.":
    "Saisissez votre réponse ici. Elle est enregistrée au fur et à mesure.",
  "Typing out what is on each photo.":
    "Transcription du contenu de chaque photo.",
  Undo: "Annuler",
  Unmetered: "Illimité",
  Unsaved: "Non enregistré",
  "Until then this screen loads every family at once, which gets slow as the school grows. It takes a minute and only needs doing once.":
    "D’ici là, cet écran charge toutes les familles d’un coup, ce qui devient lent à mesure que l’établissement grandit. L’opération prend une minute et n’est à faire qu’une fois.",
  "Up to four pages": "Jusqu’à quatre pages",
  "Use photo on record": "Utiliser la photo du dossier",
  "Use the admission number and the four-digit PIN on your slip. Your time starts as soon as you sign in.":
    "Utilisez le numéro de matricule et le code à quatre chiffres figurant sur votre coupon. Votre temps démarre dès la connexion.",
  "Use the school&rsquo;s colour myself":
    "Utiliser moi-même la couleur de l’établissement",
  "Use this remark": "Utiliser cette appréciation",
  "Used on report cards and admission numbers.":
    "Utilisé sur les bulletins et les numéros de matricule.",
  "Valid for": "Valable",
  Video: "Vidéo",
  Week: "Semaine",
  "Week 1": "Semaine 1",
  Weeks: "Semaines",
  "Weeks of teaching": "Semaines de cours",
  "What a full-mark answer contains":
    "Ce que contient une réponse notée au maximum",
  "What can only I do?": "Qu’est-ce que je suis seul à pouvoir faire ?",
  /* Names the loader in a timeout message: "… did not answer within N seconds." */
  "What is waiting": "Ce qui est en attente",
  "What do you need help with?": "Sur quoi avez-vous besoin d’aide ?",
  "What does this hide?": "Qu’est-ce que cela masque ?",
  "What each class is charged, what each pupil has paid, and the receipts — families see the same figures in their portal.":
    "Ce qui est facturé à chaque classe, ce que chaque élève a payé, et les reçus — les familles voient les mêmes montants dans leur portail.",
  "What happens to the old logins?": "Qu’advient-il des anciens accès ?",
  "What is here is what a teacher can be given, what a score sheet offers, and what a report card can print.":
    "Ce qui figure ici correspond à ce qui peut être confié à un enseignant, à ce que propose une grille de notes et à ce qu’un bulletin peut imprimer.",
  "What is it?": "De quoi s’agit-il ?",
  "What it drafts": "Ce qu’il rédige",
  "What needs changing?": "Que faut-il modifier ?",
  "What the portal wears for everybody at this school — pick one of the four, or your school's own colour. Any colour works: the app keeps your hue but chooses each shade's lightness so text on it stays readable. Pale colours such as yellow come out as a deeper gold. Report cards and printed papers are not affected.":
    "L’habillage du portail pour tout le monde dans cet établissement — choisissez l’une des quatre, ou la couleur propre à votre établissement. N’importe quelle couleur convient : l’application conserve votre teinte mais ajuste la clarté de chaque nuance pour que le texte reste lisible. Les couleurs pâles comme le jaune ressortent en doré plus soutenu. Les bulletins et les documents imprimés ne sont pas concernés.",
  "What they teach": "Ce qu’ils enseignent",
  "What this school calls it": "Le nom que lui donne cet établissement",
  "What this term costs, what has been paid, and a receipt for every payment.":
    "Ce que coûte ce trimestre, ce qui a été payé, et un reçu pour chaque paiement.",
  "When a teacher sends a lesson note or a test up for approval it appears here, oldest first.":
    "Lorsqu’un enseignant envoie une fiche de leçon ou un test pour approbation, celui-ci apparaît ici, du plus ancien au plus récent.",
  "When the school publishes a term's results they show up here straight away. There is nothing to buy and no code to enter.":
    "Dès que l’établissement publie les résultats d’un trimestre, ils apparaissent ici immédiatement. Il n’y a rien à acheter ni aucun code à saisir.",
  "When this session closes": "À la clôture de cette année scolaire",
  "Where does this go?": "Où cela apparaît-il ?",
  "Which child is this for?": "Pour quel enfant ?",
  "Who can see this?": "Qui peut voir ceci ?",
  "Who gets it": "Qui le reçoit",
  "Who has read it": "Qui l’a lu",
  "Who has used it this month": "Qui l’a utilisé ce mois-ci",
  "Who is taught it": "À qui elle est enseignée",
  "Who they are": "Qui ils sont",
  Why: "Motif",
  "Why is a child missing from here?": "Pourquoi un enfant manque-t-il ici ?",
  "Why you are sending it back": "Pourquoi vous le renvoyez",
  "Why?": "Pourquoi ?",
  Withdrawn: "Radié",
  "Working out the steps for your school.":
    "Détermination des étapes adaptées à votre établissement.",
  Write: "Rédiger",
  "Write a notice": "Rédiger une annonce",
  "Write them with AI, or add your own.":
    "Rédigez-les avec l’IA, ou ajoutez les vôtres.",
  "Year group": "Niveau",
  "Year groups": "Niveaux",
  "You answered": "Vous avez répondu à",
  "You are a super administrator, so two things on this list are yours alone: locking a record so nobody can change it, and amending a register after a teacher has sent it. Both are written to the activity log against your name.":
    "Vous êtes super administrateur : deux actions de cette liste vous sont donc réservées — verrouiller un enregistrement pour que personne ne puisse le modifier, et rectifier un appel après qu’un enseignant l’a envoyé. Les deux sont inscrites au journal d’activité à votre nom.",
  "You can amend this": "Vous pouvez rectifier ceci",
  "You have answered": "Vous avez répondu à",
  "You have your own colour set": "Vous avez défini votre propre couleur",
  "You will not be asked again today.":
    "La question ne vous sera plus posée aujourd’hui.",
  "Your drafts today": "Vos brouillons du jour",
  "Your marks are safe on this device and will go up when the connection returns.":
    "Vos notes sont en sécurité sur cet appareil et seront envoyées dès le retour de la connexion.",
  "Your numbers did not load": "Vos chiffres n’ont pas pu être chargés",
  "Your paper has been handed in": "Votre copie a été remise",
  "Your question": "Votre question",
  "Your school's notices could not be fetched.":
    "Les annonces de votre établissement n’ont pas pu être récupérées.",
  "Your subjects have not been set yet":
    "Vos matières n’ont pas encore été définies",
  "Your teacher marks this part.": "Votre enseignant corrige cette partie.",
  "Your teacher will mark the theory. This is not your final score.":
    "Votre enseignant corrigera la rédaction. Ceci n’est pas votre note définitive.",
  Zoom: "Zoom",
  "Zoom in": "Agrandir",
  "Zoom out": "Réduire",

  /* --------------------------------- lower-case tails and inline fragments */
  "a register has been taken this term, not out of the whole term — a day nobody marked is not a day anybody was absent.":
    "un appel a été fait ce trimestre, et non sur le trimestre entier — un jour que personne n’a pointé n’est pas un jour d’absence.",
  account: "compte",
  "already published — those are read-only now.":
    "déjà publiés — ceux-là sont désormais en lecture seule.",
  and: "et",
  answered: "répondu",
  card: "bulletin",
  classes: "classes",
  "comes off the board for everybody, including the people who have already read it. The record of who opened it goes with it.":
    "disparaît du tableau pour tout le monde, y compris pour ceux qui l’ont déjà lue. Le relevé de qui l’a ouverte disparaît avec elle.",
  "compiled ·": "compilés ·",
  complete: "terminé",
  correct: "correct",
  day: "jour",
  "days marked so far. Most schools expect 85% or better. If any of the days below is wrong, tell the school office — they can correct the register.":
    "jours pointés à ce jour. La plupart des établissements attendent 85 % ou plus. Si l’un des jours ci-dessous est erroné, signalez-le au secrétariat — il peut corriger l’appel.",
  done: "terminé",
  "e.g. GS/2024/0142": "ex. GS/2024/0142",
  "has been sent. It cannot be marked again.":
    "a été envoyé. Il ne peut plus être refait.",
  "have already gone out, so families may have opened them. Taking them down hides them again while you correct something — it does not undo anyone having read one. Nothing is deleted: the marks, the remarks and the ratings all stay.":
    "sont déjà partis, et les familles les ont peut-être ouverts. Les retirer les masque à nouveau le temps d’une correction — cela n’efface pas le fait que quelqu’un en ait lu un. Rien n’est supprimé : les notes, les appréciations et les évaluations restent toutes en place.",
  in: "dans",
  "is closed · final copy": "est clos · version définitive",
  issued: "émis",
  mark: "note",
  "min ·": "min ·",
  more: "de plus",
  new: "nouveau",
  "no subjects or year groups set, so they cannot open a score sheet until they do.":
    "aucune matière ni aucun niveau défini : ils ne peuvent donc pas ouvrir de grille de notes tant que ce n’est pas fait.",
  obj: "QCM",
  objective: "QCM",
  of: "sur",
  "only. If you have another child at the school, switch to them above and change it there too — the school keeps a contact record per child so that a guardian can differ between them.":
    "uniquement. Si vous avez un autre enfant dans l’établissement, sélectionnez-le ci-dessus et modifiez-le également — l’établissement conserve une fiche de contact par enfant, afin que le tuteur puisse différer de l’un à l’autre.",
  "payments. Choose fewer days to see them all.":
    "paiements. Choisissez moins de jours pour tous les voir.",
  published: "publié",
  pupil: "élève",
  "questions.": "questions.",
  "questions. Once you submit you cannot change anything.":
    "questions. Une fois votre copie remise, vous ne pourrez plus rien modifier.",
  rated: "évalués",
  remarks: "appréciations",
  report: "bulletin",
  "sat · average": "passé · moyenne",
  "score entry sheet. Type straight down the column.":
    "grille de saisie des notes. Saisissez les notes en descendant la colonne.",
  "so far today. Each one uses one of the school’s credits.":
    "jusqu’ici aujourd’hui. Chacun consomme un crédit de l’établissement.",
  "something else, such as Diamond or Set B, type it here and everyone sees that name.":
    "autrement, par exemple Diamond ou Set B, saisissez-le ici et tout le monde verra ce nom.",
  "stays underneath, so promotions and filed report cards are untouched.":
    "reste indiqué en dessous : les passages de classe et les bulletins archivés ne sont donc pas touchés.",
  student: "élève",
  subject: "matière",
  subjects: "matières",
  teacher: "enseignant",
  teachers: "enseignants",
  "test this term. A test has to be approved before a class can sit it on screen —":
    "test ce trimestre. Un test doit être approuvé avant qu’une classe puisse le passer à l’écran —",
  time: "fois",
  to: "à",
  topic: "sujet",
  "used so far. One credit is one draft.":
    "utilisés à ce jour. Un crédit équivaut à un brouillon.",
  "weeks of teaching; set anything from":
    "semaines de cours ; indiquez une valeur entre",
  "· GetSchool Technology Ltd": "· GetSchool Technology Ltd",
  "· Later": "· Plus tard",
  "· Section": "· Section",
  "· Total": "· Total",
  "· change term": "· changer de trimestre",
  "· paid": "· payé",
  "· theory to mark": "· rédaction à corriger",
  "— every class": "— toutes les classes",
  "’s contact": " — coordonnées de",
  "”. Numbers for this list run": " ». Les numéros de cette liste vont de",

  /* ------------------------------------------------- the menu's sections */
  /*
   * The six headings on the laptop rail, from `GROUP_ORDER` in tiles.ts.
   * Each has to read as a category at a glance in a 232px column, so they
   * are nouns, short, and none of them wraps: "Vie scolaire" rather than
   * the literal "Quotidien", which says when rather than what.
   */
  Daily: "Au quotidien",
  Academics: "Pédagogie",
  People: "Personnes",
  Platform: "Plateforme",
  Content: "Contenu",
  "Nothing matches that": "Aucun résultat",

  /* ------------------------------------------------------------ toasts */
  /*
   * The confirmation and failure messages. Short, read in a hurry, and the
   * one place the app speaks to somebody who has just pressed a button and
   * is waiting — so the failures say what did not happen rather than naming
   * an error, and the confirmations are past tense and plain.
   */
  "A record needs a surname and a first name.":
    "Une fiche doit comporter un nom et un prénom.",
  "Address copied": "Adresse copiée",
  "Broadsheet exported": "Relevé de notes exporté",
  "Check it against the paper, then open the Lesson plan tab.":
    "Vérifiez-la par rapport au document papier, puis ouvrez l’onglet Plan de leçon.",
  "Check them over, then submit.": "Vérifiez-les, puis envoyez.",
  "Class note ready": "Fiche de classe prête",
  "Colour saved": "Couleur enregistrée",
  Copied: "Copié",
  "Could not add it": "Impossible de l’ajouter",
  "Could not add that file": "Impossible d’ajouter ce fichier",
  "Could not add the image": "Impossible d’ajouter l’image",
  "Could not admit": "Impossible d’inscrire",
  "Could not amend it": "Impossible de le rectifier",
  "Could not build the PDF": "Impossible de générer le PDF",
  "Could not build the receipt": "Impossible de générer le reçu",
  "Could not build the statement": "Impossible de générer le relevé",
  "Could not clear them": "Impossible de les effacer",
  "Could not compile": "Impossible de compiler",
  "Could not convert them": "Impossible de les convertir",
  "Could not copy": "Impossible de copier",
  "Could not delete it": "Impossible de le supprimer",
  "Could not merge them": "Impossible de les fusionner",
  "Could not prepare it": "Impossible de le préparer",
  "Could not publish": "Impossible de publier",
  "Could not pull it back": "Impossible de le retirer",
  "Could not remove it": "Impossible de le retirer",
  "Could not remove that": "Impossible de retirer cet élément",
  "Could not retire it": "Impossible de l’archiver",
  "Could not save": "Impossible d’enregistrer",
  "Could not save it": "Impossible de l’enregistrer",
  "Could not save it here": "Impossible de l’enregistrer ici",
  "Could not save that": "Impossible d’enregistrer cet élément",
  "Could not save that remark": "Impossible d’enregistrer cette appréciation",
  "Could not save the marks": "Impossible d’enregistrer les notes",
  "Could not save those ratings": "Impossible d’enregistrer ces évaluations",
  "Could not send it": "Impossible de l’envoyer",
  "Could not send reset link":
    "Impossible d’envoyer le lien de réinitialisation",
  "Could not take it down": "Impossible de le retirer",
  "Could not upload it": "Impossible de le téléverser",
  "Could not upload one of them": "Impossible de téléverser l’un d’entre eux",
  Deleted: "Supprimé",
  "Discount saved": "Remise enregistrée",
  "Do it again to rewrite with the new details.":
    "Recommencez pour régénérer avec les nouvelles informations.",
  "Document added": "Document ajouté",
  "Download cancelled": "Téléchargement annulé",
  "Download ready": "Téléchargement prêt",
  "Everybody who has not picked their own sees it from their next page.":
    "Tous ceux qui n’ont pas choisi la leur la verront dès leur page suivante.",
  "Everyone keeps their password, their children and their results.":
    "Chacun conserve son mot de passe, ses enfants et ses résultats.",
  "Export failed": "Échec de l’exportation",
  "Export ready": "Exportation prête",
  "Family account created": "Compte famille créé",
  "Family search is ready": "La recherche de familles est prête",
  "Fees saved": "Frais enregistrés",
  "Give the notice a title — it is the line everybody reads first.":
    "Donnez un titre à l’annonce — c’est la ligne que tout le monde lit en premier.",
  "Hand over the password before you leave this screen. It is not kept anywhere.":
    "Remettez le mot de passe avant de quitter cet écran. Il n’est conservé nulle part.",
  "ID card downloaded": "Carte téléchargée",
  "It is on every score sheet and lesson note from now.":
    "Elle figure désormais sur chaque grille de notes et chaque fiche de leçon.",
  "Joined an existing family account": "Rattaché à un compte famille existant",
  "Lesson note saved": "Fiche de leçon enregistrée",
  "Lesson notes can now pick the topic straight from the week.":
    "Les fiches de leçon peuvent désormais reprendre le sujet directement depuis la semaine.",
  "Lesson plan ready": "Plan de leçon prêt",
  "Marked unfinished again. Nothing was erased.":
    "De nouveau marqué comme inachevé. Rien n’a été effacé.",
  "No child names this household yet, so there was nothing to write.":
    "Aucun enfant ne désigne encore ce foyer : il n’y avait donc rien à enregistrer.",
  "Not recorded": "Non enregistré",
  "Not reversed": "Non annulé",
  "Nothing was saved to the school’s records.":
    "Rien n’a été enregistré dans les dossiers de l’établissement.",
  "Notice removed": "Annonce retirée",
  "Picture uploaded": "Image téléversée",
  "Pulled back": "Retiré",
  "Ratings saved": "Évaluations enregistrées",
  "Record updated": "Fiche mise à jour",
  "Register amended": "Appel rectifié",
  "Register sent": "Appel envoyé",
  "Remark saved": "Appréciation enregistrée",
  "Remember to save the article.": "Pensez à enregistrer l’article.",
  "Remember to save.": "Pensez à enregistrer.",
  Removed: "Retiré",
  "Report card downloaded": "Bulletin téléchargé",
  "Report card saved": "Bulletin enregistré",
  "Reset link sent": "Lien de réinitialisation envoyé",
  "Save cancelled": "Enregistrement annulé",
  "Saved to your browser instead":
    "Enregistré dans votre navigateur à la place",
  "Scheme saved": "Progression enregistrée",
  "Session deleted": "Année scolaire supprimée",
  "Sitting cancelled": "Session annulée",
  "Sitting closed": "Session clôturée",
  "Sitting opened": "Session ouverte",
  "Taken down": "Retiré",
  "That did not go through": "L’opération n’a pas abouti",
  "That session was not deleted": "Cette année scolaire n’a pas été supprimée",
  "That was the last script.": "C’était la dernière copie.",
  "The change is in the activity log against your name.":
    "La modification est inscrite au journal d’activité à votre nom.",
  "The family is updated": "La famille est mise à jour",
  "Theory marked": "Rédaction corrigée",
  "These are the objectives your note actually teaches.":
    "Voici les objectifs que votre fiche enseigne réellement.",
  "These were saved on this device but never reached the school.":
    "Ces éléments ont été enregistrés sur cet appareil mais ne sont jamais parvenus à l’établissement.",
  "Unsent marks restored": "Notes non envoyées restaurées",
  Updated: "Mis à jour",
  "Write it down instead.": "Notez-le plutôt.",
  "You can change them again whenever you like.":
    "Vous pouvez les modifier de nouveau quand vous le souhaitez.",
  "Your details are updated": "Vos informations sont à jour",
  "Your pages are typed out": "Vos pages sont transcrites",

  /* ------------------------------------------------------- placeholders */
  /*
   * Specimen text in an empty box, which a reader does read — so it is
   * translated, unlike the specimen *records* elsewhere (a name on a mock-up
   * ID card, a qualification on a sample staff file). Those stand in for
   * something a school will type, and translating them would be translating
   * data. These stand in for something a school will write.
   */
  "PTA meeting — Saturday 14th, 10am":
    "Réunion de l’association de parents — samedi 14, 10 h",
  "The termly PTA meeting holds on Saturday the 14th at 10am in the school hall.\n\nPlease come with your child’s report card.":
    "La réunion trimestrielle de l’association de parents se tiendra le samedi 14 à 10 h dans la salle des fêtes de l’établissement.\n\nMerci de vous munir du bulletin de votre enfant.",

  /* ===================================================================== */
  /*  THE ACTION CATALOGUE — src/lib/tiles.ts                              */
  /*                                                                       */
  /*  Every rail row, home tile, bottom-bar slot and group heading in the   */
  /*  portal. These are the entries that made the navigation half-French:   */
  /*  `tiles.ts` holds the wording as data and the rail renders             */
  /*  `t(action.label)`, so the key never appears next to a `t(` anywhere   */
  /*  in the source and no scanner could report it missing. The labels that */
  /*  happened to be typed as `t('Notices')` on some other screen got       */
  /*  French; their neighbours in the same list did not.                    */
  /*                                                                       */
  /*  `npm run check:i18n-coverage` is the thing that finds these now.      */
  /*  Class B in its report is exactly this failure.                        */
  /* ===================================================================== */

  /* ---------------------------------------------------------- groups */
  School: "Établissement",

  /* ------------------------------------------- labels: the school portal */
  Home: "Accueil",
  Menu: "Menu",
  Profile: "Profil",
  "Take a register": "Faire l’appel",
  "Enter scores": "Saisir les notes",
  Broadsheet: "Relevé de classe",
  "Report cards": "Bulletins",
  "Lesson notes": "Fiches de leçon",
  "Schemes of work": "Progressions",
  "CBT exams": "Examens sur ordinateur",
  "ID cards": "Cartes d’élève",
  "Sign-ins": "Identifiants",
  "School fees": "Frais de scolarité",
  "Publish results": "Publier les résultats",
  "Set up school": "Configurer l’établissement",
  "GetSchool AI": "GetSchool AI",

  /* ----------------------------------------- labels: the platform console */
  Schools: "Établissements",
  Enquiries: "Demandes",
  CRM: "CRM",
  Proposals: "Propositions",
  Pricing: "Tarifs",
  "Field staff": "Personnel de terrain",
  HR: "RH",
  "Company info": "Infos société",
  "API balance": "Solde API",
  Website: "Site web",
  Blog: "Blog",

  /* ------------------------------------------------------- descriptions */
  /* One sentence under each row in the rail and under each tile. They are
     the longest run of wording in the portal and the one nobody notices is
     English until they open the menu in French. */
  "Mark this morning. Everyone starts present; you only tap who is away.":
    "Faites l’appel du matin. Tout le monde est présent par défaut ; vous ne touchez que les absents.",
  "Mark this morning for any class, the same way a teacher does.":
    "Faites l’appel du matin pour n’importe quelle classe, comme le ferait un enseignant.",
  "Any class, any day. A super administrator can amend one that was sent in error.":
    "N’importe quelle classe, n’importe quel jour. Un super administrateur peut corriger un appel envoyé par erreur.",
  "Key in tests and exam marks, one subject at a time, totalled for you.":
    "Saisissez les notes de devoirs et d’examens, une matière à la fois ; les totaux sont calculés pour vous.",
  "Key marks into any class’s sheet yourself — a subject with no teacher, a correction, or the whole term.":
    "Saisissez vous-même les notes de n’importe quelle classe : une matière sans enseignant, une correction, ou tout le trimestre.",
  "The whole class on one sheet. Compile, check, then publish.":
    "Toute la classe sur une seule feuille. Compilez, vérifiez, puis publiez.",
  "Your remark and the psychomotor and affective ratings on each report card.":
    "Votre appréciation et les évaluations psychomotrices et affectives sur chaque bulletin.",
  "The class teacher’s remark and the psychomotor and affective ratings, for any class.":
    "L’appréciation du professeur principal et les évaluations psychomotrices et affectives, pour n’importe quelle classe.",
  "The plan and the class note, drafted for you and sent for approval.":
    "La fiche de préparation et la fiche de leçon, rédigées pour vous et envoyées à l’approbation.",
  "Every note and plan this term, by class, subject and week.":
    "Toutes les fiches de leçon et de préparation du trimestre, par classe, matière et semaine.",
  "What you teach each fortnight. Lesson notes can pick a topic from it by week.":
    "Ce que vous enseignez toutes les deux semaines. Les fiches de leçon y puisent un thème selon la semaine.",
  "What each teacher plans to cover this term, by subject and year group.":
    "Ce que chaque enseignant prévoit de traiter ce trimestre, par matière et par niveau.",
  "The classes and subjects allocated to you this term.":
    "Les classes et les matières qui vous sont attribuées ce trimestre.",
  "Set a test with GetSchool AI or type your own, with diagrams. Used for printed papers and CBT.":
    "Composez un sujet avec GetSchool AI ou saisissez le vôtre, schémas compris. Sert aux épreuves imprimées et aux examens sur ordinateur.",
  "Every test set this term, by section and subject.":
    "Tous les sujets composés ce trimestre, par cycle et par matière.",
  "Open a computer-based sitting from an approved test, print PIN slips and the score sheet.":
    "Ouvrez une épreuve sur ordinateur à partir d’un sujet approuvé, imprimez les codes et la feuille de notes.",
  "Mark theory answers from a CBT sitting and print the score sheet in broadsheet order.":
    "Corrigez les réponses rédigées d’une épreuve sur ordinateur et imprimez la feuille de notes dans l’ordre du relevé.",
  "Every child on the roll: admit, edit, move a class, view a full record.":
    "Tous les élèves inscrits : admettre, modifier, changer de classe, consulter un dossier complet.",
  "Make a student ID card as a PDF: pick a student, add a photo, print. Nothing is saved.":
    "Créez une carte d’élève en PDF : choisissez un élève, ajoutez une photo, imprimez. Rien n’est enregistré.",
  "Staff records, and which classes and subjects each teacher takes.":
    "Les dossiers du personnel, et les classes et matières de chaque enseignant.",
  "A household at a time: the children on one sign-in, and the parent’s details.":
    "Un foyer à la fois : les enfants rattachés à un identifiant, et les coordonnées du parent.",
  "Sign-ins for teachers and families, and the passwords to hand over.":
    "Les identifiants des enseignants et des familles, et les mots de passe à leur remettre.",
  "Year groups and the subjects taught in each.":
    "Les niveaux et les matières enseignées dans chacun.",
  "What this school teaches. Add Igbo, French, or anything your workshop runs.":
    "Ce que cet établissement enseigne. Ajoutez l’igbo, le français, ou toute autre matière de votre programme.",
  "Any child’s report card as a PDF — send it on WhatsApp, print it, or hand it over.":
    "Le bulletin de n’importe quel élève en PDF : à envoyer sur WhatsApp, à imprimer ou à remettre en main propre.",
  "Set each class’s fees, record payments, issue receipts and see the day’s collections.":
    "Fixez les frais de chaque classe, enregistrez les paiements, délivrez les reçus et consultez les encaissements du jour.",
  "Release a term’s report cards to parents and students.":
    "Mettez les bulletins du trimestre à la disposition des parents et des élèves.",
  "Lesson notes and tests waiting for you to read and approve.":
    "Les fiches de leçon et les sujets qui attendent votre lecture et votre approbation.",
  "Credits and usage, and Ask GetSchool AI: step-by-step help with anything in the app.":
    "Crédits et consommation, et Demander à GetSchool AI : une aide pas à pas sur tout ce que fait l’application.",
  "Credits and your drafts, and Ask GetSchool AI: step-by-step help with anything in the app.":
    "Crédits et brouillons, et Demander à GetSchool AI : une aide pas à pas sur tout ce que fait l’application.",
  "The whole setup in order: term, classes, subjects, teachers, students, schemes.":
    "Toute la configuration dans l’ordre : trimestre, classes, matières, enseignants, élèves, progressions.",
  "School details, session and term, crest, colours and grading.":
    "Les coordonnées de l’établissement, l’année et le trimestre, l’écusson, les couleurs et le barème.",
  "Messages from the school office — meetings, closures, reminders. Everyone sees the same board.":
    "Les messages de l’administration : réunions, fermetures, rappels. Tout le monde voit le même panneau.",

  /* ------------------------------------------- descriptions: the family */
  "Your child’s report card, term by term. Switch children at the top.":
    "Le bulletin de votre enfant, trimestre par trimestre. Changez d’enfant en haut de l’écran.",
  "Which days your child was in school, and which days they were not.":
    "Les jours où votre enfant était présent, et ceux où il ne l’était pas.",
  "Their photograph, class, and the medical details the school should have.":
    "Sa photographie, sa classe et les informations médicales que l’établissement doit avoir.",

  /* ----------------------------------------- descriptions: the platform */
  "Every school on the platform: size, subscription, credits, and the way in.":
    "Tous les établissements de la plateforme : effectif, abonnement, crédits et accès.",
  "Schools that asked about GetSchool, from the wizard and the calendar. Filed even when the email fails.":
    "Les établissements qui se sont renseignés sur GetSchool, depuis le formulaire et le calendrier. Enregistrés même si l’e-mail échoue.",
  "Every school your field staff visited, what each one said, and what happens next. Search by person or school.":
    "Tous les établissements visités par votre personnel de terrain, ce que chacun a dit et la suite à donner. Recherche par personne ou par établissement.",
  "Write a school a three-page proposal on GetSchool paper and download it as a PDF.":
    "Rédigez une proposition de trois pages à en-tête GetSchool et téléchargez-la en PDF.",
  "Plans in naira, per pupil per term, and what every school on the platform pays.":
    "Les formules en nairas, par élève et par trimestre, et ce que paie chaque établissement de la plateforme.",
  "Accounts for your people who visit schools. They get a demo dashboard, proposals and their own ID card.":
    "Des comptes pour vos collaborateurs qui visitent les établissements. Ils disposent d’un tableau de bord de démonstration, des propositions et de leur propre carte professionnelle.",
  "Staff salaries, resumption dates, holidays, clock-ins, and the payroll for any month.":
    "Les salaires, les dates de reprise, les congés, les pointages et la paie de n’importe quel mois.",
  "GetSchool’s bank account and company details, each a tap to copy.":
    "Le compte bancaire et les informations légales de GetSchool, copiables d’une touche.",
  "What is left of the Anthropic credit the schools are spending, and when it runs out.":
    "Ce qu’il reste du crédit Anthropic consommé par les établissements, et la date à laquelle il sera épuisé.",
  "How a credit is spent, what the ceilings are, and where each school stands.":
    "Comment un crédit est consommé, quels sont les plafonds et où en est chaque établissement.",
  "The moving line above every home screen, on every school, until the day you set.":
    "Le bandeau défilant au-dessus de chaque écran d’accueil, dans tous les établissements, jusqu’à la date que vous fixez.",
  "The walkthrough video and the photographs on getschool.app.":
    "La vidéo de présentation et les photographies de getschool.app.",
  "Write, publish and take down articles on getschool.app/blog.":
    "Rédigez, publiez et retirez des articles sur getschool.app/blog.",

  /* ===================================================================== */
  /*  THE HOME SCREEN'S SUMMARY CARDS — src/pages/home/PortalHome.tsx      */
  /*                                                                       */
  /*  These were built as plain English inside data objects and rendered   */
  /*  raw by `HomeSlides`, so no `t()` was involved at either end: the      */
  /*  three cards stayed in English under a fully French rail. Class C in   */
  /*  `check:i18n-coverage`.                                               */
  /*                                                                       */
  /*  The counted sentences are whole sentences with named slots rather     */
  /*  than English fragments glued round a number, because French puts the  */
  /*  parts in a different order and an "s" on the end of a word is not how */
  /*  it makes a plural agree.                                              */
  /* ===================================================================== */

  /* ------------------------------------------------- the office's three */
  "{teachers} teacher across {classes} classes.":
    "{teachers} enseignant pour {classes} classes.",
  "{teachers} teachers across {classes} classes.":
    "{teachers} enseignants pour {classes} classes.",
  "+ Admit a student": "+ Inscrire un élève",
  "View students": "Voir les élèves",
  "Built this term.": "Établis ce trimestre.",
  "Built this term. {percent}% of the roll.":
    "Établis ce trimestre. {percent} % des inscrits.",
  "+ Compile results": "+ Compiler les résultats",
  "View results": "Voir les résultats",
  "Waiting for you": "En attente",
  "A lesson note a teacher has sent up for approval.":
    "Une fiche de leçon soumise à votre approbation par un enseignant.",
  "Lesson notes a teacher has sent up for approval.":
    "Des fiches de leçon soumises à votre approbation par des enseignants.",
  "Nothing is waiting to be approved.": "Rien n’est en attente d’approbation.",
  "Read and approve": "Lire et approuver",

  /* -------------------------------------------------- the family's three */
  "Your child": "Votre enfant",
  "Your children": "Vos enfants",
  "Their classes, health details and how the school reaches you.":
    "Leurs classes, leurs informations médicales et la façon dont l’établissement vous joint.",
  "{name}\u2019s class, health details and how the school reaches you.":
    "Pour {name} : sa classe, ses informations médicales et la façon dont l’établissement vous joint.",
  "No register has been taken this term yet.":
    "Aucun appel n’a encore été fait ce trimestre.",
  "{name} this term. {present} of {open} days.":
    "Pour {name} ce trimestre : {present} jours sur {open}.",
  "See the days": "Voir les jours",
  "Published and ready to read.": "Publiés et consultables.",
  "Nothing published yet. It appears here the moment the school releases it.":
    "Rien n’est encore publié. Le bulletin apparaît ici dès que l’établissement le met à disposition.",
  "Read them": "Les lire",

  /* ------------------------------------------------- the teacher's three */
  "Your classes": "Vos classes",
  "{count} subject on your profile.": "{count} matière sur votre profil.",
  "{count} subjects on your profile.": "{count} matières sur votre profil.",
  "The office has not put you on a class yet.":
    "L’administration ne vous a pas encore affecté à une classe.",
  "Open my classes": "Ouvrir mes classes",
  "Written this term.": "Rédigées ce trimestre.",
  "+ New lesson note": "+ Nouvelle fiche de leçon",
  "Subjects you can enter marks for this term.":
    "Les matières dont vous pouvez saisir les notes ce trimestre.",
  "+ Enter marks": "+ Saisir les notes",


  /* ------------------------------------------------------- the greeting */
  /* Returned as a key by `greeting()` in AppShell and HomeHero, which are
     module-level functions and so cannot translate themselves. The first
     line every person reads, and it was English on a French screen. */
  "Good morning": "Bonjour",
  "Good afternoon": "Bon après-midi",
  "Good evening": "Bonsoir",


  /* ===================================================================== */
  /*  SET UP YOUR SCHOOL — src/pages/admin/AdminSetup.tsx                  */
  /*  The seven-step checklist a head teacher works through on day one.    */
  /*  It was built as a data array of plain English and rendered raw.      */
  /* ===================================================================== */
  "Step {n} of {total}": "Étape {n} sur {total}",
  "Your school is set up": "Votre établissement est configuré",
  "Everything the app needs is in place. What follows is the term itself: the register each morning, marks as they come, report cards at the end.":
    "Tout ce dont l’application a besoin est en place. Vient ensuite le trimestre lui-même : l’appel chaque matin, les notes au fil de l’eau, les bulletins à la fin.",
  "Each step needs the one before it. Doing them in order is the difference between an afternoon and a fortnight.":
    "Chaque étape dépend de la précédente. Les faire dans l’ordre, c’est la différence entre un après-midi et quinze jours.",
  "Open it": "Ouvrir",

  "Name the school and set the term": "Nommer l’établissement et fixer le trimestre",
  "Your school’s name, crest, colours and the grading scale, and which term you are in.":
    "Le nom de votre établissement, son écusson, ses couleurs et son barème, ainsi que le trimestre en cours.",
  "Everything else is filed under a term — every mark, every register, every report card carries it. Nothing can be entered before there is a term to enter it into.":
    "Tout le reste est classé par trimestre : chaque note, chaque appel, chaque bulletin le porte. Rien ne peut être saisi tant qu’il n’existe pas de trimestre où le saisir.",
  "Open settings": "Ouvrir les paramètres",

  "Add your classes": "Ajouter vos classes",
  "The year groups this school actually runs — Nursery 1, Grade 3, JSS 2, whatever you have.":
    "Les niveaux que cet établissement accueille réellement — maternelle 1, CE2, 5e, quels qu’ils soient.",
  "A child is admitted into a class and a teacher is allocated to year groups. Neither can be done against an empty list.":
    "Un élève est inscrit dans une classe et un enseignant est affecté à des niveaux. Ni l’un ni l’autre n’est possible sur une liste vide.",
  "Add classes": "Ajouter des classes",
  "{n} class": "{n} classe",
  "{n} classes": "{n} classes",

  "Add your subjects": "Ajouter vos matières",
  "What is taught, and to which groups. Igbo, French, Further Mathematics, anything your workshop runs.":
    "Ce qui est enseigné, et à quels niveaux. L’igbo, le français, les mathématiques approfondies, toute matière de votre programme.",
  "A teacher takes subjects and a score sheet is per subject. Doing this after allocating staff means going back and re-saving every teacher.":
    "Un enseignant prend des matières et une feuille de notes porte sur une matière. Le faire après avoir affecté le personnel oblige à revenir enregistrer chaque enseignant.",
  "Add subjects": "Ajouter des matières",
  "{n} subject": "{n} matière",
  "{n} subjects": "{n} matières",

  "Add your teachers, and say what they teach": "Ajouter vos enseignants et préciser ce qu’ils enseignent",
  "A staff record each, then the subjects and year groups they take.":
    "Un dossier par membre du personnel, puis les matières et les niveaux dont il a la charge.",
  "This is the step most often done too early. A teacher saved before the classes and subjects exist has nothing to point at, and signs in to an app that will not let them open anything.":
    "C’est l’étape que l’on fait le plus souvent trop tôt. Un enseignant enregistré avant que les classes et les matières n’existent n’est rattaché à rien, et se connecte à une application qui ne lui ouvre aucun écran.",
  "Add teachers": "Ajouter des enseignants",
  "{done} of {total} allocated": "{done} affectés sur {total}",

  "Give the teachers a way in": "Donner un accès aux enseignants",
  "A sign-in for each of them. The password shows once — write it down and hand it over.":
    "Un identifiant pour chacun. Le mot de passe ne s’affiche qu’une fois : notez-le et remettez-le.",
  "A staff record is the school’s note about a person. A sign-in is how that person opens the app. They are two different things, and a school that does only the first has a directory rather than a staffroom.":
    "Un dossier du personnel, c’est ce que l’établissement consigne sur une personne. Un identifiant, c’est ce qui lui ouvre l’application. Ce sont deux choses distinctes, et un établissement qui ne fait que la première dispose d’un annuaire, pas d’une salle des professeurs.",
  "Create sign-ins": "Créer les identifiants",
  "{n} teacher account": "{n} compte enseignant",
  "{n} teacher accounts": "{n} comptes enseignants",

  "Admit your students": "Inscrire vos élèves",
  "One form per child. The guardian’s details are on it.":
    "Un formulaire par enfant. Les coordonnées du responsable y figurent.",
  "This is also where families get their way in: admitting a child creates the parent’s account from the email on the form, and a second child under the same email joins the same account. There is no separate parent step.":
    "C’est aussi là que les familles obtiennent leur accès : inscrire un enfant crée le compte du parent à partir de l’e-mail du formulaire, et un deuxième enfant sous le même e-mail rejoint le même compte. Il n’y a pas d’étape distincte pour les parents.",
  "Admit students": "Inscrire des élèves",
  "Children on the roll": "Élèves inscrits",

  "Ask for the schemes of work": "Demander les progressions",
  "Each teacher fills theirs in — seven two-week blocks per subject.":
    "Chaque enseignant remplit la sienne — sept blocs de deux semaines par matière.",
  "It is the teachers’ own work, but it is worth asking for in week one. Once it is in, a lesson note can take its topic straight from the week.":
    "C’est le travail des enseignants, mais il vaut mieux le demander dès la première semaine. Une fois saisie, une fiche de leçon y puise directement le thème de la semaine.",
  "See the schemes": "Voir les progressions",
  "{n} filed": "{n} déposées",


  /* ===================================================================== */
  /*  THE TIP CARDS — built in PortalHome, painted by HomeSlides          */
  /*  Translated at the painting end: `tipsFor()` is module-level and      */
  /*  cannot call a hook. Keys are the English titles.                     */
  /* ===================================================================== */
  "Everyone starts present": "Tout le monde est présent par défaut",
  "Take the register": "Faire l’appel",
  "GetSchool AI drafts the lesson note": "GetSchool AI rédige la fiche de leçon",
  "Write a note": "Rédiger une fiche",
  "Fill your scheme of work once": "Remplissez votre progression une seule fois",
  "Open my scheme": "Ouvrir ma progression",
  "Publish, and parents read it at once": "Publiez, et les parents lisent aussitôt",
  "Give every family a sign-in": "Donnez un identifiant à chaque famille",
  "Open onboarding": "Ouvrir la mise en route",
  "Approve lesson notes from your phone": "Approuvez les fiches de leçon depuis votre téléphone",
  "Open approvals": "Ouvrir les approbations",
  "Report cards arrive here first": "Les bulletins arrivent ici en premier",
  "See results": "Voir les résultats",
  "Every day, not just a percentage": "Chaque jour, pas seulement un pourcentage",
  "Open attendance": "Ouvrir les présences",
  "Keep health details up to date": "Tenez à jour les informations médicales",
  "Open my children": "Ouvrir mes enfants",
  "Put GetSchool on your home screen": "Ajoutez GetSchool à votre écran d’accueil",
  Install: "Installer",
  "Add to Home Screen from Safari\u2019s Share menu":
    "Ajoutez à l’écran d’accueil depuis le menu Partager de Safari",


  /* ===================================================================== */
  /*  THE "TO DO" CARD — src/pages/home/PortalHome.tsx                     */
  /*  The work waiting for this person, read from the school's records.    */
  /*  Counted sentences carry named slots rather than being glued round a  */
  /*  number, and each plural is its own entry: French does not form one   */
  /*  by adding a letter to the end of the English word.                   */
  /* ===================================================================== */
  "A notice from GetSchool": "Une annonce de GetSchool",
  "A notice from the school": "Une annonce de l’établissement",

  /* ------------------------------------------------------- the family */
  "A report card to read": "Un bulletin à lire",
  "Report cards to read": "Des bulletins à lire",
  "{n} published and ready to open.": "{n} publié(s) et consultable(s).",

  /* The bell itself. */
  "{n} thing needs you": "{n} élément vous attend",
  "{n} things need you": "{n} éléments vous attendent",
  "{n} notice you have not opened": "{n} annonce non ouverte",
  "{n} notices you have not opened": "{n} annonces non ouvertes",
  "Attendance this term: {rate}%": "Présence ce trimestre : {rate} %",
  "{name} was in school {present} of {open} days.":
    "{name} était présent {present} jours sur {open}.",
  "Add {name}\u2019s health details": "Informations médicales à compléter pour {name}",
  "Blood group and genotype help the school act fast in an emergency.":
    "Le groupe sanguin et le génotype permettent à l’établissement d’agir vite en cas d’urgence.",
  "Health details on file": "Informations médicales enregistrées",
  "{name}\u2019s blood group and genotype are recorded.":
    "Le groupe sanguin et le génotype sont enregistrés pour {name}.",

  /* ------------------------------------------------------ the teacher */
  "Take today\u2019s register": "Faire l’appel du jour",
  "{classes} is not marked yet.": "{classes} n’est pas encore faite.",
  "{classes} are not marked yet.": "{classes} ne sont pas encore faites.",
  "{n} of your classes are not marked yet.":
    "{n} de vos classes n’ont pas encore été appelées.",
  "Registers taken": "Appels faits",
  "Your class is marked for today.": "Votre classe est appelée pour aujourd’hui.",
  "All {n} of your classes are marked for today.":
    "Vos {n} classes sont appelées pour aujourd’hui.",
  "A lesson note was sent back": "Une fiche de leçon a été renvoyée",
  "Lesson notes sent back": "Des fiches de leçon ont été renvoyées",
  "Make the changes the head asked for, then send again.":
    "Apportez les corrections demandées par la direction, puis renvoyez.",
  "A draft to send": "Un brouillon à envoyer",
  "Drafts to send": "Des brouillons à envoyer",
  "Written, but not yet sent to the head for approval.":
    "Rédigés, mais pas encore soumis à l’approbation de la direction.",
  "A test was sent back": "Un sujet a été renvoyé",
  "Tests sent back": "Des sujets ont été renvoyés",
  "The head left a note on a paper you set.":
    "La direction a laissé une remarque sur un sujet que vous avez composé.",
  "Lesson notes up to date": "Fiches de leçon à jour",
  "{n} written this term. None waiting on you.":
    "{n} rédigées ce trimestre. Aucune n’attend votre intervention.",
  "None waiting on you.": "Aucune n’attend votre intervention.",

  /* ------------------------------------------------------- the office */
  "Waiting for your approval": "En attente de votre approbation",
  "{n} lesson note or test sent up by teachers.":
    "{n} fiche de leçon ou sujet soumis par les enseignants.",
  "{n} lesson notes or tests sent up by teachers.":
    "{n} fiches de leçon ou sujets soumis par les enseignants.",
  "Approvals clear": "Aucune approbation en attente",
  "Nothing is waiting for you to read.": "Rien n’attend votre lecture.",
  "This term has ended": "Ce trimestre est terminé",
  "Move the school to the next term, or start the next session.":
    "Faites passer l’établissement au trimestre suivant, ou ouvrez la prochaine année scolaire.",
  "Registers still to come": "Appels encore à faire",
  "{done} of {total} classes marked today.":
    "{done} classes appelées sur {total} aujourd’hui.",
  "Every register is in": "Tous les appels sont faits",
  "All {n} classes marked today.": "Les {n} classes ont été appelées aujourd’hui.",
  "Build report cards": "Établir les bulletins",
  "{done} of {total} built this term.": "{done} établis sur {total} ce trimestre.",
  "Report cards built": "Bulletins établis",
  "All {n} built this term.": "Les {n} ont été établis ce trimestre.",
  "Release report cards": "Publier les bulletins",
  "{n} built but not yet sent to parents.":
    "{n} établis mais pas encore transmis aux parents.",
  "Report cards released": "Bulletins publiés",
  "{n} published to parents.": "{n} publiés auprès des parents.",


  /* ===================================================================== */
  /*  LOOKUP TABLES OF LABELS                                              */
  /*                                                                       */
  /*  `STATUS_LABEL`, `CHANNEL_LABEL`, `ROLE_LABEL` and their like: a      */
  /*  Record whose values are painted straight onto the screen, usually as */
  /*  `{STATUS_LABEL[x]}` with no `t()` within sight of it. Class B in     */
  /*  `check:i18n-coverage`, which now recognises the `_LABEL` convention  */
  /*  so a new table cannot be added without being noticed.                */
  /*                                                                       */
  /*  THESE ARE SCREEN WORDING ONLY. The PDF builders read the same tables */
  /*  and are deliberately left in English — see the note in receiptPdf.   */
  /* ===================================================================== */

  /* ------------------------------------------------------ fee standing */
  "No fees set": "Frais non définis",
  "Not paid": "Non payé",
  "Part paid": "Partiellement payé",
  "Paid ahead": "Payé d’avance",
  Overdue: "En retard",
  Cash: "Espèces",
  "Bank transfer": "Virement bancaire",
  POS: "TPE",

  /* ------------------------------------------------------------- roles */
  "Platform Owner": "Propriétaire de la plateforme",
  "Super Administrator": "Super administrateur",
  Administrator: "Administrateur",
  Teacher: "Enseignant",
  "Parent / Guardian": "Parent / tuteur",

  /* -------------------------------------------- the assessment columns */
  /* The headings on a score sheet and a broadsheet. "C.A." is continuous
     assessment, which in a French-language school is the "devoir". */
  "1st C.A.": "1er devoir",
  "2nd C.A.": "2e devoir",
  "Assign.": "Travaux",
  Exam: "Examen",

  /* ----------------------------------------------------- the CRM board */
  "First contact": "Premier contact",
  Interested: "Intéressé",
  "Demo done": "Démonstration faite",
  "Proposal sent": "Proposition envoyée",
  Negotiating: "En négociation",
  "Signed up": "Abonné",
  "Not interested": "Pas intéressé",
  Hot: "Chaud",
  Warm: "Tiède",
  Cold: "Froid",
  "School visit": "Visite d’établissement",
  "Phone call": "Appel téléphonique",
  Demo: "Démonstration",
  "WhatsApp / message": "WhatsApp / message",

  /* ------------------------------------------------------ the partners */
  "Your audience already trusts what you recommend. Introduce GetSchool to the school owners who follow you and we do the rest.":
    "Votre audience fait déjà confiance à vos recommandations. Présentez GetSchool aux chefs d’établissement qui vous suivent, nous nous occupons du reste.",
  "You are already in the staff room helping schools improve. GetSchool gives the schools you advise a tool that makes the improvement stick.":
    "Vous êtes déjà en salle des professeurs à aider les établissements à progresser. GetSchool donne à ceux que vous conseillez un outil qui inscrit ces progrès dans la durée.",
  "Bring a modern, African-built school system to your members, with one introduction at a time or a whole chapter at once.":
    "Faites découvrir à vos membres un système scolaire moderne, conçu en Afrique, une présentation à la fois ou une section entière d’un coup.",
  "You visit schools every term. Add GetSchool to the conversation and earn on every school that comes on board.":
    "Vous visitez des établissements chaque trimestre. Intégrez GetSchool à la conversation et percevez une commission sur chaque établissement qui s’abonne.",

  /* ---------------------------------------------------------- the rest */
  "Nothing has been compiled for this class yet.":
    "Rien n’a encore été compilé pour cette classe.",


  /* ===================================================================== */
  /*  THE REMARK BANK — src/lib/comments.ts                                */
  /*                                                                       */
  /*  What a teacher picks for the bottom of a report card. The picked     */
  /*  sentence is WRITTEN ONTO the card, so `CommentPicker` translates      */
  /*  before it substitutes the child's name and before it hands the text   */
  /*  back — otherwise the teacher reads French and the parent reads        */
  /*  English. {name} is the slot; it must survive into the translation.    */
  /* ===================================================================== */

  /* ---------------------------------------------------------- the bands */
  Excellent: "Excellent",
  "Very good": "Très bien",
  Good: "Bien",
  Fair: "Passable",
  Developing: "En progression",

  /* -------------------------------------------------- excellent (long) */
  "{name} is an excellent learner who consistently demonstrates outstanding academic performance across every subject offered.":
    "{name} est un excellent élève, dont les résultats sont remarquables et constants dans toutes les matières enseignées.",
  "{name} has had an outstanding term. The quality of work submitted was of a consistently high standard from the first week to the last.":
    "{name} a réalisé un trimestre remarquable. La qualité du travail rendu est restée élevée de la première à la dernière semaine.",
  "A superb set of results. {name} prepares thoroughly, participates fully and sets the pace for the rest of the class.":
    "D’excellents résultats. {name} prépare son travail avec soin, participe pleinement et donne le rythme au reste de la classe.",
  "{name} combines a sharp mind with genuine diligence, and the result is a report card any parent would be proud of.":
    "{name} allie vivacité d’esprit et réelle application ; il en résulte un bulletin dont tout parent serait fier.",
  "Exceptional work this term. {name} grasps new concepts quickly and then goes further than the lesson requires.":
    "Travail exceptionnel ce trimestre. {name} saisit vite les notions nouvelles et va au-delà de ce que la leçon exige.",
  "{name} is a model pupil — attentive in class, meticulous with assignments and unfailingly courteous. An excellent term.":
    "{name} est un élève exemplaire : attentif en classe, méticuleux dans ses devoirs et toujours courtois. Excellent trimestre.",
  "An outstanding performance sustained across the whole term. {name} sets a standard the class looks up to.":
    "Une performance remarquable maintenue tout au long du trimestre. {name} place la barre haut pour la classe.",
  "{name} has been a pleasure to teach. Curious, well prepared and generous with classmates who are still catching up.":
    "Ce fut un plaisir d’enseigner à {name} : curieux, bien préparé et généreux envers les camarades encore en difficulté.",
  "Excellent results built on real consistency. {name} works to a high standard whether or not anyone is checking.":
    "D’excellents résultats fondés sur une vraie régularité. {name} travaille avec exigence, qu’on le surveille ou non.",
  "{name} finishes this term at the very top of the class and has earned every mark of it.":
    "{name} termine ce trimestre en tête de la classe et a mérité chacun de ses points.",

  /* --------------------------------------------------- very good (long) */
  "{name} has produced a very good result this term and works steadily without needing to be reminded.":
    "{name} obtient un très bon résultat ce trimestre et travaille avec régularité, sans qu’on ait à le lui rappeler.",
  "A very good term. {name} contributes willingly in class and submits work on time and in good order.":
    "Très bon trimestre. {name} participe volontiers en classe et rend son travail à temps et en bon ordre.",
  "{name} is a reliable and capable pupil whose scores reflect honest, sustained effort throughout the term.":
    "{name} est un élève fiable et capable, dont les notes reflètent un effort sincère et soutenu tout au long du trimestre.",
  "Very good work. {name} is close to the top of the class and a little extra attention to the weaker subjects would close the gap.":
    "Très bon travail. {name} est proche des premiers ; un effort supplémentaire dans les matières les plus faibles comblerait l’écart.",
  "{name} has grown noticeably in confidence this term, and the results have followed. Very well done.":
    "{name} a nettement gagné en assurance ce trimestre, et les résultats ont suivi. Très bien.",
  "A strong, consistent term from {name}, who asks good questions and listens carefully to the answers.":
    "Trimestre solide et régulier pour {name}, qui pose de bonnes questions et écoute attentivement les réponses.",
  "{name} works with care and takes correction well. These are very good results and there is clearly more to come.":
    "{name} travaille avec soin et accepte bien la correction. Ce sont de très bons résultats, et il y a manifestement mieux à venir.",
  "Very good performance overall. {name} is dependable, well behaved and steadily improving.":
    "Très bonne performance d’ensemble. {name} est fiable, bien élevé et en progrès constant.",
  "{name} has had a very good term and is now within reach of the top group. Keep pressing.":
    "{name} a réalisé un très bon trimestre et se rapproche du groupe de tête. Qu’il persévère.",
  "A pleasing term. {name} applies what is taught and rarely needs the same correction twice.":
    "Trimestre satisfaisant. {name} applique ce qui est enseigné et redemande rarement la même correction.",

  /* -------------------------------------------------------- good (long) */
  "{name} has performed creditably this term. A little more attention to homework will push these scores higher.":
    "{name} s’est honorablement comporté ce trimestre. Un peu plus d’attention aux devoirs ferait monter ces notes.",
  "A good term overall. {name} is capable of more and shows it whenever the work is fully prepared.":
    "Bon trimestre dans l’ensemble. {name} est capable de mieux et le montre chaque fois que le travail est bien préparé.",
  "{name} works well in class. Building the same habit at home is the next step, and the marks will follow.":
    "{name} travaille bien en classe. Prendre la même habitude à la maison est l’étape suivante, et les notes suivront.",
  "Good, solid results. {name} should now aim to be as strong in every subject as in the best of them.":
    "De bons résultats, solides. {name} doit maintenant viser le même niveau dans toutes les matières que dans ses meilleures.",
  "{name} has made real progress this term. More regular revision would turn a good result into a very good one.":
    "{name} a réellement progressé ce trimestre. Des révisions plus régulières transformeraient un bon résultat en très bon.",
  "A good performance. {name} is attentive and willing, and greater confidence in speaking up would help further.":
    "Bonne performance. {name} est attentif et de bonne volonté ; davantage d’assurance à l’oral l’aiderait encore.",
  "{name} is doing well and clearly enjoys the subjects that interest most. The rest deserve the same energy.":
    "{name} se débrouille bien et apprécie visiblement les matières qui l’intéressent le plus. Les autres méritent la même énergie.",
  "Good work this term. {name} responds well to encouragement and should be given plenty of it.":
    "Bon travail ce trimestre. {name} réagit bien aux encouragements : il faut lui en donner beaucoup.",
  "{name} has held a good standard throughout. Finishing assignments earlier would leave room to check them.":
    "{name} a tenu un bon niveau tout au long du trimestre. Terminer les devoirs plus tôt laisserait le temps de les relire.",
  "A good term with a promising direction. {name} improves noticeably whenever the effort is sustained.":
    "Bon trimestre, bien orienté. {name} progresse nettement dès que l’effort est soutenu.",

  /* -------------------------------------------------------- fair (long) */
  "{name} has made a fair start and has the ability to do considerably better with steady daily revision.":
    "{name} a pris un départ correct et a les moyens de faire bien mieux avec des révisions quotidiennes régulières.",
  "A fair result. {name} works best with close supervision, and support at home this holiday would make a real difference.":
    "Résultat passable. {name} travaille mieux lorsqu’il est encadré de près ; un soutien à la maison pendant les vacances ferait une vraie différence.",
  "{name} shows flashes of real understanding. The task now is to make those flashes the ordinary standard.":
    "{name} montre par moments une réelle compréhension. Il s’agit maintenant d’en faire la norme.",
  "A fair term. {name} is willing and cooperative, and a firm homework routine is the single change that would help most.":
    "Trimestre passable. {name} est volontaire et coopératif ; une routine de devoirs bien établie est le changement qui l’aiderait le plus.",
  "{name} has the ability to move up a band. Concentrating on two weaker subjects at a time is the way to do it.":
    "{name} a les capacités de passer au niveau supérieur. Se concentrer sur deux matières faibles à la fois est la bonne méthode.",
  "A fair performance with room to grow. {name} responds well when work is broken into smaller steps.":
    "Performance passable, avec une marge de progression. {name} réagit bien lorsque le travail est découpé en étapes plus courtes.",
  "{name} tries hard in class and should now carry that same effort into private study.":
    "{name} fournit de réels efforts en classe et doit maintenant les porter dans son travail personnel.",
  "A fair set of results. {name} would benefit from asking for help sooner rather than waiting until a test.":
    "Résultats passables. {name} gagnerait à demander de l’aide plus tôt, sans attendre un contrôle.",
  "{name} is capable of much better and knows it. A quiet, regular study time at home is the place to start.":
    "{name} est capable de bien mieux et le sait. Un temps d’étude calme et régulier à la maison est le point de départ.",
  "A fair term. {name} has settled well and the foundation is there to build on next term.":
    "Trimestre passable. {name} s’est bien intégré et les bases sont là pour construire le trimestre prochain.",

  /* -------------------------------------------------- developing (long) */
  "{name} found this term demanding and will need close support at home. Please arrange to see the class teacher.":
    "{name} a trouvé ce trimestre exigeant et aura besoin d’un soutien rapproché à la maison. Merci de prendre rendez-vous avec le professeur principal.",
  "{name} is developing steadily but is not yet where the class is. With regular help the gap can be closed.":
    "{name} progresse régulièrement mais n’a pas encore rejoint le niveau de la classe. Avec une aide régulière, l’écart peut être comblé.",
  "This term was a struggle, but {name} kept turning up and kept trying. That is worth building on next term.":
    "Ce trimestre a été difficile, mais {name} a continué de venir et de persévérer. C’est sur cela qu’il faudra bâtir.",
  "{name} needs focused help in the core subjects. The school is willing to arrange extra lessons if the family agrees.":
    "{name} a besoin d’une aide ciblée dans les matières fondamentales. L’établissement est prêt à organiser des cours de soutien si la famille le souhaite.",
  "{name} learns well one to one. A short, regular reading and number practice at home would help a great deal.":
    "{name} apprend bien en tête-à-tête. Un court entraînement régulier à la lecture et au calcul à la maison l’aiderait beaucoup.",
  "A difficult term for {name}, who nevertheless remains willing and pleasant in class. Progress will come with support.":
    "Trimestre difficile pour {name}, qui reste néanmoins volontaire et agréable en classe. Les progrès viendront avec du soutien.",
  "{name} is not yet reaching the class standard. Please meet the teacher so we can agree a plan together.":
    "{name} n’atteint pas encore le niveau de la classe. Merci de rencontrer l’enseignant afin de convenir ensemble d’un plan.",
  "{name} has real ability that the marks do not yet show. Consistent attendance and daily practice are the priority.":
    "{name} a de réelles capacités que les notes ne traduisent pas encore. L’assiduité et un entraînement quotidien sont la priorité.",
  "This term has been challenging. {name} responds to patience and praise, and both will be needed next term.":
    "Ce trimestre a été éprouvant. {name} réagit à la patience et aux encouragements ; il faudra les deux le trimestre prochain.",
  "{name} needs urgent, kind and steady support. The school is ready to work with the family on it.":
    "{name} a besoin d’un soutien rapide, bienveillant et constant. L’établissement est prêt à y travailler avec la famille.",

  /* ------------------------------------------------------- short remarks */
  "An excellent result. Very well done indeed, {name}.":
    "Excellent résultat. Toutes mes félicitations, {name}.",
  "Outstanding. {name} is a credit to the school.":
    "Remarquable. {name} fait honneur à l’établissement.",
  "A first-class report. Keep this standard, {name}.":
    "Bulletin de premier ordre. Maintenez ce niveau, {name}.",
  "Excellent throughout. The school is proud of {name}.":
    "Excellent de bout en bout. L’établissement peut être fier : {name} y a toute sa place.",
  "A splendid term. Congratulations to {name} and to the family.":
    "Trimestre splendide. Félicitations à {name} et à sa famille.",
  "Exemplary work. {name} sets the standard for others.":
    "Travail exemplaire. {name} montre la voie aux autres.",
  "A distinguished performance. Well done, {name}.":
    "Performance distinguée. Bravo, {name}.",
  "Excellent in every respect. Promoted with commendation.":
    "Excellent à tous égards. Admis avec les félicitations.",
  "A very good result. Aim even higher next term, {name}.":
    "Très bon résultat. Visez encore plus haut le trimestre prochain, {name}.",
  "Very good work. The top of the class is within reach.":
    "Très bon travail. La tête de la classe est à portée.",
  "A commendable term. Well done, {name}.":
    "Trimestre méritoire. Bravo, {name}.",
  "Very good indeed. Keep up this level of effort.":
    "Très bien. Maintenez ce niveau d’effort.",
  "A strong report. {name} should be pleased with this.":
    "Bulletin solide. {name} peut en être satisfait.",
  "Very good progress. Promoted with confidence.":
    "Très bons progrès. Admis en toute confiance.",
  "A pleasing result. One more push and it is excellent.":
    "Résultat satisfaisant. Encore un effort et ce sera excellent.",
  "Well done, {name}. A very good term of work.":
    "Bravo, {name}. Un très bon trimestre de travail.",
  "A good result. There is room to go further next term.":
    "Bon résultat. Il reste de la marge pour le trimestre prochain.",
  "Good work overall. Aim for consistency across all subjects.":
    "Bon travail dans l’ensemble. Visez la régularité dans toutes les matières.",
  "A fair and honest term. {name} can do better still.":
    "Trimestre correct et sincère. {name} peut encore faire mieux.",
  "Good progress. Keep working, {name}.":
    "Bons progrès. Continuez ainsi, {name}.",
  "A satisfactory report with clear room to improve.":
    "Bulletin satisfaisant, avec une marge de progression évidente.",
  "Good effort. Greater attention to revision will show quickly.":
    "Bel effort. Plus d’attention aux révisions se verra rapidement.",
  "A sound term. Promoted, and expected to press on.":
    "Trimestre solide. Admis, et attendu à poursuivre ses efforts.",
  "Well done so far, {name}. Now raise the weaker subjects.":
    "Bravo pour le chemin parcouru, {name}. Reste à relever les matières faibles.",
  "More effort is required, but the ability is clearly there.":
    "Davantage d’efforts sont nécessaires, mais les capacités sont bien là.",
  "A fair result. {name} should aim considerably higher next term.":
    "Résultat passable. {name} doit viser nettement plus haut le trimestre prochain.",
  "The foundation is laid. Now build on it steadily.":
    "Les bases sont posées. Il faut maintenant construire dessus avec régularité.",
  "A modest term. With regular study this will improve.":
    "Trimestre modeste. Avec un travail régulier, cela s’améliorera.",
  "Promoted. {name} is encouraged to work harder next term.":
    "Admis. {name} est encouragé à travailler davantage le trimestre prochain.",
  "Fair. Closer attention at home would make a real difference.":
    "Passable. Un suivi plus attentif à la maison ferait une vraie différence.",
  "There is progress here. Keep going, {name}.":
    "Il y a du progrès. Continuez, {name}.",
  "A fair report. The school expects a stronger showing next term.":
    "Bulletin passable. L’établissement attend un meilleur résultat le trimestre prochain.",
  "This result needs attention. The school will support {name} closely.":
    "Ce résultat appelle de la vigilance. L’établissement accompagnera {name} de près.",
  "A difficult term. Parents are invited to meet the head.":
    "Trimestre difficile. Les parents sont invités à rencontrer la direction.",
  "{name} needs extra help, and the school is ready to give it.":
    "{name} a besoin d’une aide supplémentaire, et l’établissement est prêt à la lui apporter.",
  "Much improvement is needed. Let us work together on it.":
    "De nets progrès sont nécessaires. Travaillons-y ensemble.",
  "{name} is capable of more than this report shows.":
    "{name} est capable de mieux que ce que montre ce bulletin.",
  "A challenging term. Regular attendance and study are the priority.":
    "Trimestre éprouvant. L’assiduité et le travail régulier sont la priorité.",
  "The school would like to meet the family to agree a plan.":
    "L’établissement souhaite rencontrer la famille afin de convenir d’un plan.",
  "Keep trying, {name}. Steady help at home will show results.":
    "Persévérez, {name}. Une aide régulière à la maison portera ses fruits.",


  /* ===================================================================== */
  /*  THE FEES ACCOUNT, THE ID CARD AND THE SETTINGS ADDED WITH THEM        */
  /*  Everything the previous round of work put on screen.                 */
  /* ===================================================================== */
  "Where parents pay": "Où les parents paient",
  "Where to pay": "Où payer",
  Bank: "Banque",
  "Account name": "Titulaire du compte",
  "Account number": "Numéro de compte",
  "Copy the account number": "Copier le numéro de compte",
  "What parents should write": "Ce que les parents doivent indiquer",
  "One line, shown under the account. Most schools ask for the pupil’s admission number.":
    "Une ligne, affichée sous le compte. La plupart des établissements demandent le numéro de matricule de l’élève.",
  "Printed on the fee statement and shown to every parent in their own portal. Leave it empty if the school takes only cash.":
    "Imprimé sur le relevé de frais et visible par chaque parent dans son espace. Laissez vide si l’établissement n’accepte que les espèces.",
  "This is the school’s own account. Payment is not made through GetSchool, and it shows here once the office records it.":
    "Il s’agit du compte propre à l’établissement. Le paiement ne passe pas par GetSchool, et il apparaît ici dès que l’administration l’enregistre.",
  "Please write the number down instead.": "Veuillez plutôt noter le numéro.",

  /* ------------------------------------------------------- the ID card */
  "Principal's signature": "Signature du chef d’établissement",
  "No signature yet": "Aucune signature pour l’instant",
  "Printed above the principal’s name on ID cards, receipts and report cards. Sign on white paper, photograph it, and crop close. A PNG with a transparent background looks best.":
    "Imprimée au-dessus du nom du chef d’établissement sur les cartes d’élève, les reçus et les bulletins. Signez sur papier blanc, photographiez, puis recadrez au plus près. Un PNG à fond transparent donne le meilleur rendu.",
  "These are printed on every card and come from Settings, where they are not filled in yet:":
    "Ces éléments figurent sur chaque carte et proviennent des Paramètres, où ils ne sont pas encore renseignés :",
  "the school address": "l’adresse de l’établissement",
  "a telephone number": "un numéro de téléphone",
  "the principal's signature": "la signature du chef d’établissement",
  "Open Settings": "Ouvrir les paramètres",
  "EMERGENCY CONTACT": "CONTACT D’URGENCE",
  SCHOOL: "ÉTABLISSEMENT",
  "Scan to verify": "Scanner pour vérifier",
  "Property of": "Propriété de",
  "Not transferable. If found, please return it to the address above.":
    "Non cessible. En cas de perte, merci de la retourner à l’adresse ci-dessus.",

  /* ------------------------------------------------------- odds and ends */
  "All actions": "Toutes les actions",
  "Search actions": "Rechercher une action",
  "Same for every partner · No cap · Paid in":
    "Identique pour chaque partenaire · Sans plafond · Versé en",


  /* ===================================================================== */
  /*  THE PORTAL'S TABS, FILTERS AND SECTION LABELS                        */
  /*  Mostly tab strips and segmented controls, declared as module-level   */
  /*  arrays and painted by `Tabs` / `SegmentedControl`, which now run      */
  /*  them through `t()` for every caller at once.                         */
  /* ===================================================================== */
  Accounts: "Comptes",
  "Fee schedule": "Barème des frais",
  "The fee schedule": "Le barème des frais",
  "The fee schedules": "Les barèmes des frais",
  Collections: "Encaissements",
  "The collections": "Les encaissements",
  "The class accounts": "Les comptes de la classe",
  "The payments": "Les paiements",
  "The fees": "Les frais",
  Everyone: "Tous",
  Owing: "Redevables",
  Paid: "Payé",
  "By class": "Par classe",
  "The class": "La classe",
  "The search": "La recherche",
  "The families": "Les familles",
  "The family search": "La recherche de familles",
  "The report card": "Le bulletin",
  "The sitting": "L’épreuve",
  "The CBT sittings": "Les épreuves sur ordinateur",
  "That notice": "Cette annonce",
  "Open and upcoming": "En cours et à venir",
  "Approved question sets": "Sujets approuvés",
  "School notices": "Annonces de l’établissement",
  Scheduled: "Programmée",
  "Showing now": "En cours de diffusion",
  Off: "Désactivé",
  "Bio data": "État civil",
  Backup: "Sauvegarde",
  Position: "Rang",
  "Your school": "Votre établissement",
  "Your school’s colour": "La couleur de votre établissement",
  "Credits & usage": "Crédits et consommation",
  "Ask GetSchool AI": "Demander à GetSchool AI",

  /* ---------------------------------------------------------- ID cards */
  "A4 paper (cut out)": "Papier A4 (à découper)",
  "Card size": "Format carte",
  Front: "Recto",
  "My cards": "Mes cartes",
  Office: "Administration",
  Showcase: "Vitrine",
  "Test papers": "Sujets d’examen",

  /* ------------------------------------------------------ report cards */
  "Teacher's remark": "Appréciation de l’enseignant",
  "Principal's remark": "Appréciation du chef d’établissement",
  "Psychomotor domain": "Domaine psychomoteur",
  "Psychomotor skills": "Compétences psychomotrices",
  "Affective domain": "Domaine affectif",
  "Affective traits": "Traits affectifs",
  "Total obtainable": "Total possible",
  "Total obtained": "Total obtenu",
  "First Term Examination": "Examen du premier trimestre",

  /* ------------------------------------------------- the setup wizard */
  "Confirm the term and its dates": "Confirmer le trimestre et ses dates",
  "Check your classes": "Vérifier vos classes",
  "Review the subject list": "Passer en revue la liste des matières",
  "Add your teachers": "Ajouter vos enseignants",
  "Put the children on the roll": "Inscrire les élèves",

  /* ------------------------------------------- the lesson-note wizard */
  "Write it for me": "Rédigez-la pour moi",
  "Answer a few questions and it drafts the note.":
    "Répondez à quelques questions et la fiche est rédigée.",
  "I already have a note": "J’ai déjà une fiche",
  "Paste it in and it is brought up to standard.":
    "Collez-la et elle est mise aux normes.",
  "Take a photo of my note": "Photographier ma fiche",
  "Snap the pages and it types them out.":
    "Photographiez les pages et elles sont saisies pour vous.",
  "A week in my scheme of work": "Une semaine de ma progression",
  "The topic is filled in for you": "Le thème est renseigné pour vous",
  "I will type it": "Je la saisirai moi-même",
  "GetSchool AI drafts them": "GetSchool AI les rédige",
  "You read them, fix anything, add your own.":
    "Vous les relisez, corrigez ce qu’il faut et ajoutez les vôtres.",
  "I will type them myself": "Je les saisirai moi-même",
  "Each question and its options.": "Chaque question et ses propositions.",

  /* -------------------------------------------------- the theme switch */
  Light: "Clair",
  Dark: "Sombre",
  System: "Système",

  /* ------------------------------------------------------- the plans */
  "Starter plan": "Formule Découverte",
  "Standard plan": "Formule Standard",
  "Premium plan": "Formule Premium",

  /* -------------------------------------------------- the note editor */
  Bold: "Gras",
  Italic: "Italique",
  Heading: "Titre",
  "Sub-heading": "Sous-titre",
  "Bulleted list": "Liste à puces",
  "Numbered list": "Liste numérotée",
  Table: "Tableau",
  "Learn more": "En savoir plus",


  "What needs you": "Ce qui vous attend",


  /* Specimen text in an empty box — translated, because a reader reads it.
     (A specimen RECORD, like a name on a mock-up ID card, is not.) */
  Photosynthesis: "La photosynthèse",
  "I want them to name the parts of a leaf and say what each one does. We start with a real leaf from the compound, then draw it on the board.":
    "Je veux qu’ils nomment les parties d’une feuille et disent à quoi sert chacune. Nous partons d’une vraie feuille ramassée dans la cour, puis nous la dessinons au tableau.",


  /* ===================================================================== */
  /*  THE ERROR SCREEN — src/components/ErrorBoundary.tsx                  */
  /*  The one screen a person sees when the app has broken. It was hard    */
  /*  English because the boundary has to be a class and a class cannot    */
  /*  call a hook; the markup is now a function component so it can.       */
  /* ===================================================================== */
  "The app was updated": "L’application a été mise à jour",
  "A new version of GetSchool went out while this page was open. Load it again. Nothing you typed is lost.":
    "Une nouvelle version de GetSchool est sortie pendant que cette page était ouverte. Rechargez-la. Rien de ce que vous avez saisi n’est perdu.",
  "Could not reach the school records": "Impossible d’accéder aux données de l’établissement",
  "The app is running, but it could not get through to the database. This is almost always the network. Check your data or Wi-Fi and try again.":
    "L’application fonctionne, mais elle n’a pas pu joindre la base de données. C’est presque toujours le réseau. Vérifiez vos données mobiles ou le Wi-Fi, puis réessayez.",
  "Your sign-in has expired": "Votre session a expiré",
  "For security, a sign-in does not last for ever. Sign in again and you will come straight back here.":
    "Pour des raisons de sécurité, une session ne dure pas indéfiniment. Reconnectez-vous et vous reviendrez directement ici.",
  "You do not have access to this": "Vous n’avez pas accès à cet écran",
  "Your account is not permitted to open this screen. If that seems wrong, ask your school administrator to check your role.":
    "Votre compte n’est pas autorisé à ouvrir cet écran. Si cela vous semble erroné, demandez à l’administrateur de votre établissement de vérifier votre rôle.",
  "This screen did not load": "Cet écran n’a pas pu se charger",
  "Something on this page went wrong. Your work is safe and you are still signed in. The rest of the app still works.":
    "Un problème est survenu sur cette page. Votre travail est en sécurité et vous êtes toujours connecté. Le reste de l’application fonctionne normalement.",
  "Sign in again": "Se reconnecter",
  "Reload the app": "Recharger l’application",
  "Try again": "Réessayer",
  "Back to the main screen": "Retour à l’écran principal",

  /* ------------------------------------------------ the home-screen chooser */
  "Every shortcut up front": "Tous les raccourcis en avant",
  "Your numbers up front": "Vos chiffres en avant",

  /* ------------------------------------- statuses, sections and year groups */
  "Waiting for approval": "En attente d’approbation",
  "Sent back": "Renvoyé",
  "Not started": "Non commencé",
  Current: "En cours",
  Primary: "Primaire",
  "Junior Secondary": "Collège",
  "Senior Secondary": "Lycée",
  "Lesson plans": "Fiches de préparation",
  "Tests and exams": "Devoirs et examens",
  "Marking schemes": "Corrigés",


  "unread notices": "annonces non lues",


  Colour: "Couleur",
  "Switch to light mode": "Passer en thème clair",
  "Switch to dark mode": "Passer en thème sombre",


  /* ===================================================================== */
  /*  FIELD STAFF — src/pages/field/*                                      */
  /*  The demo dashboard, business card and staff ID a sales officer uses   */
  /*  on a phone in front of a school.                                     */
  /* ===================================================================== */
  "My ID card": "Ma carte professionnelle",
  "My business card": "Ma carte de visite",
  "Business card": "Carte de visite",
  "ID card": "Carte professionnelle",
  "STAFF ID CARD": "CARTE PROFESSIONNELLE",
  "Open my card": "Ouvrir ma carte",
  "About your ID card": "À propos de votre carte professionnelle",
  "About your business card": "À propos de votre carte de visite",
  "Your GetSchool staff ID, front and back. Download it and print at 100%, or take the card-size PDF to a print shop. Your photo is not uploaded anywhere.":
    "Votre carte professionnelle GetSchool, recto et verso. Téléchargez-la et imprimez-la à 100 %, ou confiez le PDF au format carte à un imprimeur. Votre photo n’est envoyée nulle part.",
  "A contact card anyone can open on their phone, with buttons to call you, WhatsApp you or save your number. The details travel in the link, so nothing is stored.":
    "Une carte de contact que chacun peut ouvrir sur son téléphone, avec des boutons pour vous appeler, vous écrire sur WhatsApp ou enregistrer votre numéro. Les informations voyagent dans le lien : rien n’est stocké.",
  "The holder of this card is a member of staff of GetSchool Technology Ltd. This card is the property of the company and is not transferable. If found, please return it to:":
    "Le titulaire de cette carte est un membre du personnel de GetSchool Technology Ltd. Cette carte est la propriété de la société et n’est pas cessible. En cas de perte, merci de la retourner à :",
  "QR code to your business card": "QR code vers votre carte de visite",
  "Let them scan this with their phone camera.":
    "Laissez-les le scanner avec l’appareil photo de leur téléphone.",
  "Scan to": "Scanner pour",
  verify: "vérifier",
  "Copy link": "Copier le lien",
  "Link copied": "Lien copié",
  "Paste it into any chat or email.": "Collez-le dans une conversation ou un e-mail.",
  "Press and hold the link to copy it.": "Appuyez longuement sur le lien pour le copier.",
  "Send on WhatsApp": "Envoyer sur WhatsApp",
  Share: "Partager",
  "Save my details": "Enregistrer mes informations",
  "Your card details are updated.": "Les informations de votre carte sont à jour.",
  "Your details": "Vos informations",
  "Change your photo and name": "Modifier votre photo et votre nom",
  "Your profile — change your photo and name":
    "Votre profil — modifier votre photo et votre nom",
  "Remember my photo on this device": "Mémoriser ma photo sur cet appareil",
  "Kept in this browser only, so you do not have to choose it again. Never uploaded.":
    "Conservée uniquement dans ce navigateur, pour ne pas avoir à la choisir de nouveau. Jamais envoyée.",
  "Add your position and phone on": "Ajoutez votre fonction et votre téléphone dans",
  "first, so your card is complete.": "d’abord, afin que votre carte soit complète.",
  "As your owner set it. Ask them to change it.":
    "Tel que défini par votre responsable. Demandez-lui de le modifier.",
  "Field Sales Executive": "Chargé de développement terrain",
  "Better schools, brighter futures.": "De meilleures écoles, un avenir plus clair.",
  Location: "Localisation",
  "Ikeja, Lagos": "Ikeja, Lagos",

  /* --------------------------------------------------- the demo material */
  "About this sample": "À propos de cet exemple",
  "About lesson notes": "À propos des fiches de leçon",
  "About test papers": "À propos des sujets d’examen",
  "Class broadsheet": "Relevé de classe",
  "Question paper": "Sujet d’examen",
  "Marking scheme": "Corrigé",
  "Section A: Objectives": "Partie A : questions à choix multiples",
  "Section B: Theory": "Partie B : questions de cours",
  Section: "Partie",
  Topic: "Thème",
  Detailed: "Détaillé",
  "Write the note": "Rédiger la fiche",
  "✦ Write one live": "✦ En rédiger une en direct",
  "GetSchool AI is writing the note": "GetSchool AI rédige la fiche",
  "Usually under a minute.": "Généralement en moins d’une minute.",
  "e.g. Photosynthesis, Simple interest, Parts of speech":
    "par ex. la photosynthèse, les intérêts simples, la nature des mots",
  "Open a ready-made note, or let GetSchool AI write one live on any topic. Live drafts use your own daily demo allowance, never a school&rsquo;s credits, and are not saved.":
    "Ouvrez une fiche prête à l’emploi, ou laissez GetSchool AI en rédiger une en direct sur n’importe quel thème. Les rédactions en direct utilisent votre quota de démonstration quotidien, jamais les crédits d’un établissement, et ne sont pas enregistrées.",
  "Teachers set questions (or let GetSchool AI draft them), and GetSchool prints the paper and a separate marking scheme. This one is a sample.":
    "Les enseignants composent les questions (ou laissent GetSchool AI les rédiger), et GetSchool imprime le sujet et un corrigé séparé. Celui-ci est un exemple.",
  "is a sample school. The marks are made up, but positions, averages and grades are worked out exactly as GetSchool does for a real class. Every download carries today&rsquo;s date and the current term.":
    "est un établissement fictif. Les notes sont inventées, mais les rangs, les moyennes et les appréciations sont calculés exactement comme GetSchool le fait pour une vraie classe. Chaque téléchargement porte la date du jour et le trimestre en cours.",
  "Junior Secondary ·": "Collège ·",

  /* ------------------------------------------------------ pay and visits */
  "Next salary": "Prochain salaire",
  "Earned so far": "Gagné à ce jour",
  salary: "salaire",
  days: "jours",
  "Tap to clock in": "Touchez pour pointer",
  "Open HR": "Ouvrir les RH",
  "Follow-ups": "Relances",
  Avg: "Moy.",
  Basic: "Base",

  /* ------------------------------------------------------------ failures */
  "Could not make the PDF": "Impossible de générer le PDF",
  "Could not make the card": "Impossible de générer la carte",
  "Could not make the report card": "Impossible de générer le bulletin",


  /* ===================================================================== */
  /*  THE CRM AND COMPANY SCREENS — src/pages/crm, src/pages/company       */
  /*  Where field visits are logged and the company's own details kept.    */
  /* ===================================================================== */
  Activity: "Activité",
  Added: "Ajouté",
  "All field staff": "Tout le personnel de terrain",
  "All stages": "Toutes les étapes",
  "Amount to pay": "Montant à payer",
  Area: "Secteur",
  "Contact person": "Personne à contacter",
  "Contact phone": "Téléphone du contact",
  "Could not load the CRM": "Impossible de charger le CRM",
  "Create them under Field staff.": "Créez-les dans Personnel de terrain.",
  Date: "Date",
  "Edit details": "Modifier les informations",
  "Feedback / comment": "Retour / commentaire",
  "Fetching the CRM": "Chargement du CRM",
  "Fetching the history": "Chargement de l’historique",
  "Follow-ups due": "Relances à faire",
  History: "Historique",
  "Hot: likely to sign soon. Warm: interested, needs work. Cold: unlikely for now.":
    "Chaud : signature probable à court terme. Tiède : intéressé, à travailler. Froid : peu probable pour l’instant.",
  "Last visit": "Dernière visite",
  "Last visit:": "Dernière visite :",
  "Load more": "Charger la suite",
  "Load more schools": "Charger d’autres établissements",
  "Log a visit": "Enregistrer une visite",
  "Me (": "Moi (",
  "My visits": "Mes visites",
  "Next step": "Prochaine étape",
  "No field staff yet": "Aucun personnel de terrain pour l’instant",
  "No follow-ups in the next 7 days": "Aucune relance dans les 7 prochains jours",
  "None of your schools match “": "Aucun de vos établissements ne correspond à «\u202f",
  "Nothing logged yet.": "Rien n’a encore été enregistré.",
  Prospect: "Prospect",
  "Pupils (roughly)": "Élèves (environ)",
  Revisit: "Revisiter",
  "Revisit / follow up on": "Revisite / relance le",
  "Revisit with a demo": "Revisiter avec une démonstration",
  "Save visit": "Enregistrer la visite",
  "School updated": "Établissement mis à jour",
  "Search your schools": "Rechercher dans vos établissements",
  "Set a revisit date when you log a visit and it shows here.":
    "Indiquez une date de revisite au moment d’enregistrer une visite et elle apparaîtra ici.",
  Signed: "Signé",
  Staff: "Personnel",
  Stage: "Étape",
  "Street and landmark": "Rue et point de repère",
  "The school": "L’établissement",
  "Their role": "Sa fonction",
  "This visit": "Cette visite",
  Trip: "Déplacement",
  "Trip amount saved": "Montant du déplacement enregistré",
  "Trip costs": "Frais de déplacement",
  "Trip costs:": "Frais de déplacement :",
  "Trip expense (₦)": "Frais de déplacement (₦)",
  "Use their claim": "Utiliser le montant déclaré",
  "Visit saved": "Visite enregistrée",
  "Visits ·": "Visites ·",
  "What this trip cost you — transport and the like. Usually ₦2,000 to ₦5,000. Leave empty if none.":
    "Ce que ce déplacement vous a coûté — transport et assimilé. Généralement entre 2 000 et 5 000 ₦. Laissez vide s’il n’y en a pas.",
  "What was it": "De quoi s’agissait-il",
  "Who you met, what they said, what they need, any objection.":
    "Qui vous avez rencontré, ce qu’il a dit, ce dont il a besoin, les objections éventuelles.",
  adjusted: "ajusté",
  suspended: "suspendu",
  "· last": "· dernier",

  /* ----------------------------------------------------------- company */
  "Could not make the image": "Impossible de générer l’image",
  "GetSchool's account details and contacts. Tap anything to copy it.":
    "Les coordonnées bancaires et les contacts de GetSchool. Touchez un élément pour le copier.",
  "Message GetSchool on WhatsApp": "Écrire à GetSchool sur WhatsApp",
  "Phone / WhatsApp": "Téléphone / WhatsApp",
  "Providus Bank": "Providus Bank",
  Registration: "Immatriculation",
  "Share on WhatsApp": "Partager sur WhatsApp",


  /* ===================================================================== */
  /*  HR AND PAYROLL — src/pages/hr/*                                      */
  /*  Clock-ins, salaries, resumption dates, holidays and reissues.        */
  /* ===================================================================== */
  Payroll: "Paie",
  Salary: "Salaire",
  "Monthly salary (₦)": "Salaire mensuel (₦)",
  "The monthly amount in naira.": "Le montant mensuel en nairas.",
  "Type a salary": "Saisir un salaire",
  "Daily rate": "Taux journalier",
  "Salary day": "Jour de paie",
  "Salary day of the month": "Jour de paie du mois",
  "Salary day 1–28, cycle start 2–28.": "Jour de paie 1–28, début de cycle 2–28.",
  "One-off salary day": "Jour de paie exceptionnel",
  "One-off salary days": "Jours de paie exceptionnels",
  "It&rsquo;s salary day": "C’est le jour de paie",
  "Salary not set up yet": "Salaire non encore défini",
  "Your salary has not been set up yet. Your clock-ins still count — the office will add your salary and resumption date.":
    "Votre salaire n’a pas encore été défini. Vos pointages sont tout de même comptabilisés : l’administration ajoutera votre salaire et votre date de reprise.",
  "Set a salary under Staff & salaries.": "Définissez un salaire dans Personnel et salaires.",
  "Staff & salaries": "Personnel et salaires",
  "Staff &amp; salaries": "Personnel et salaires",
  "— set their salary and resumption date under Staff &amp; salaries.":
    "— définissez son salaire et sa date de reprise dans Personnel et salaires.",
  "Cycle starts on day": "Le cycle commence le jour",
  "Each month's salary covers this day of last month up to the day before it this month, so no day is counted twice.":
    "Le salaire de chaque mois couvre de ce jour du mois dernier à la veille du même jour ce mois-ci, afin qu’aucun jour ne soit compté deux fois.",
  "A month&rsquo;s salary covers the": "Le salaire d’un mois couvre du",
  "of this month, paid on the": "de ce mois, versé le",
  "If it lands on a Saturday, Sunday or holiday, pay moves to the working day before.":
    "S’il tombe un samedi, un dimanche ou un jour férié, le versement est avancé au jour ouvré précédent.",
  "Salaries, resumption dates, holidays and attendance for your staff. Pay = monthly salary ÷ working days (Mon–Fri, minus holidays) × days actually clocked in, from resumption.":
    "Salaires, dates de reprise, jours fériés et présence de votre personnel. Paie = salaire mensuel ÷ jours ouvrés (lun.–ven., hors fériés) × jours réellement pointés, à partir de la reprise.",
  "Resumption date": "Date de reprise",
  "The day they started. Days before it are not paid. Filled in from when their account was made — change it if they started on another day.":
    "Le jour de son entrée en fonction. Les jours antérieurs ne sont pas payés. Renseigné d’après la création de son compte — modifiez-le s’il a commencé un autre jour.",
  "Before resumption": "Avant la reprise",

  /* ------------------------------------------------------- clocking in */
  "Clock in": "Pointer l’arrivée",
  "Clock out": "Pointer le départ",
  "Clock in on the": "Pointer l’arrivée le",
  "No clock-in needed today.": "Aucun pointage nécessaire aujourd’hui.",
  In: "Arrivée",
  Out: "Départ",
  Hours: "Heures",
  Mins: "Min",
  Secs: "Sec",
  "Times saved": "Horaires enregistrés",
  "Check the days": "Vérifier les jours",
  "Days worked": "Jours travaillés",
  Worked: "Travaillé",
  "Working day": "Jour ouvré",
  "Working days": "Jours ouvrés",
  working: "ouvré",
  "Weekends are not working days.": "Les week-ends ne sont pas des jours ouvrés.",
  "That is a weekend": "C’est un week-end",
  "Counted present": "Compté présent",
  present: "présent",
  "Marked absent": "Marqué absent",
  missed: "manqué",
  Missed: "Manqué",
  corrected: "corrigé",
  "Mark everyone present": "Marquer tout le monde présent",
  "Tap any day to change it.": "Touchez un jour pour le modifier.",
  "Tap any day to mark it absent.": "Touchez un jour pour le marquer absent.",
  "Tap a name to see their days and mark a day present or absent by hand.":
    "Touchez un nom pour voir ses jours et marquer manuellement une journée présente ou absente.",
  "The office has marked you absent today. This day is not paid.":
    "L’administration vous a marqué absent aujourd’hui. Cette journée n’est pas payée.",
  "A green or blue day (clocked in, marked present or reissued) becomes":
    "Une journée verte ou bleue (pointée, marquée présente ou réémise) devient",
  "— not paid, even if they clocked in. Tap a red or empty past day to mark it present. To fix clock-in times instead, use Edit below or Correct times.":
    "— non payée, même en cas de pointage. Touchez une journée passée rouge ou vide pour la marquer présente. Pour corriger les horaires, utilisez Modifier ci-dessous ou Corriger les horaires.",

  /* --------------------------------------------------------- reissues */
  Reissues: "Réémissions",
  reissue: "réémission",
  Reissued: "Réémis",
  "Reissue requested": "Réémission demandée",
  "Reissue waiting": "Réémission en attente",
  "Request a reissue": "Demander une réémission",
  "Send request": "Envoyer la demande",
  "No reissue requests waiting": "Aucune demande de réémission en attente",
  "Your reissue requests": "Vos demandes de réémission",
  "Missed a day you worked? Tap the red day to request a reissue.":
    "Un jour travaillé vous manque ? Touchez la journée rouge pour demander une réémission.",
  "Worked this day but it shows as absent? Ask for it to be counted. Once the office approves, the day turns blue with the reissue mark and is paid.":
    "Vous avez travaillé ce jour-là mais il apparaît comme absent ? Demandez sa prise en compte. Une fois l’administration d’accord, la journée passe au bleu avec la mention de réémission et elle est payée.",
  "The office will review it. The day turns blue once approved.":
    "L’administration l’examinera. La journée passe au bleu une fois approuvée.",
  "Your last request for this day was declined. You can ask again.":
    "Votre dernière demande pour ce jour a été refusée. Vous pouvez en soumettre une nouvelle.",
  "When staff miss a day they worked, they tap it on their HR calendar and ask for a reissue. Requests land here.":
    "Lorsqu’un membre du personnel constate qu’un jour travaillé manque, il le touche sur son calendrier RH et demande une réémission. Les demandes arrivent ici.",
  "I forgot to clock in — I was at Royal Kids Academy from 9am.":
    "J’ai oublié de pointer — j’étais à Royal Kids Academy à partir de 9 h.",
  "Comment (optional)": "Commentaire (facultatif)",
  Asked: "Demandé",
  Decline: "Refuser",
  Waiting: "En attente",
  waiting: "en attente",

  /* --------------------------------------------------------- holidays */
  Holiday: "Jour férié",
  Holidays: "Jours fériés",
  "Add a holiday": "Ajouter un jour férié",
  "Add holiday": "Ajouter le jour férié",
  "Coming holidays": "Jours fériés à venir",
  "No holidays yet": "Aucun jour férié pour l’instant",
  "Holidays are left out of the working days, so the daily rate goes up.":
    "Les jours fériés sont exclus des jours ouvrés, ce qui augmente le taux journalier.",
  "Add Nigeria&rsquo;s fixed public holidays (and Easter) in one go:":
    "Ajoutez en une fois les jours fériés fixes du Nigeria (et Pâques) :",
  "Add Eid and any declared holidays yourself — their dates are announced each year.":
    "Ajoutez vous-même l’Aïd et les jours fériés décrétés : leurs dates sont annoncées chaque année.",
  "Eid-el-Fitr": "Aïd el-Fitr",

  /* ------------------------------------------------------------ totals */
  "On payroll": "Sur la paie",
  "On the payroll": "Sur la paie",
  "Nobody on the payroll yet": "Personne sur la paie pour l’instant",
  "No staff yet": "Aucun membre du personnel pour l’instant",
  "Create them under Field staff, then set their salary here.":
    "Créez-les dans Personnel de terrain, puis définissez leur salaire ici.",
  "This month": "Ce mois-ci",
  "This pay period": "Cette période de paie",
  "To come": "À venir",
  "Total · paid": "Total · versé",
  "Earned so far ·": "Gagné à ce jour ·",
  "monthly ·": "mensuel ·",
  "salary · covers": "salaire · couvre",
  "salary →": "salaire →",
  Pay: "Paie",
  Suspended: "Suspendu",
  "Download CSV": "Télécharger le CSV",

  /* ------------------------------------------------------------ loading */
  "Opening HR": "Ouverture des RH",
  "Could not load HR": "Impossible de charger les RH",
  "Fetching requests": "Chargement des demandes",
  "Fetching your days": "Chargement de vos journées",
  "Working out the payroll": "Calcul de la paie",
  "Could not add them": "Impossible de les ajouter",
  "Could not change that day": "Impossible de modifier cette journée",
  "Could not do that": "Action impossible",
  "Could not mark them": "Impossible de les marquer",


  /* ===================================================================== */
  /*  THE PLATFORM CONSOLE, PART 1 — schools, plans, pricing, credits      */
  /*  src/pages/owner/*                                                    */
  /* ===================================================================== */

  /* ------------------------------------------------------- the schools */
  "All schools": "Tous les établissements",
  "A new school": "Un nouvel établissement",
  "New school": "Nouvel établissement",
  "+ New school": "+ Nouvel établissement",
  "No schools yet": "Aucun établissement pour l’instant",
  "No schools yet.": "Aucun établissement pour l’instant.",
  "Create the first school": "Créer le premier établissement",
  "Open the schools": "Ouvrir les établissements",
  "Fetching your schools": "Chargement de vos établissements",
  "This school": "Cet établissement",
  "Remove this school": "Supprimer cet établissement",
  "This school is locked out": "Cet établissement est bloqué",
  "Is anything locked yet?": "Y a-t-il déjà quelque chose de bloqué ?",
  "Some schools were not moved": "Certains établissements n’ont pas été déplacés",
  "Active students": "Élèves actifs",
  "Enrolled now. Graduated and withdrawn not counted.":
    "Actuellement inscrits. Les diplômés et les départs ne sont pas comptés.",
  "Across all schools": "Sur l’ensemble des établissements",
  "Across the": "Sur les",
  "From active schools only": "Depuis les établissements actifs uniquement",
  "Nobody there can read or write anything. That includes teachers, parents and pupils.":
    "Plus personne n’y peut lire ni écrire quoi que ce soit. Cela vaut pour les enseignants, les parents et les élèves.",
  "If this is about money, lock it instead. A locked school keeps everything and stops working until you unlock it, which is what almost every one of these is really for.":
    "S’il s’agit d’une question d’argent, bloquez-le plutôt. Un établissement bloqué conserve tout et cesse de fonctionner jusqu’à ce que vous le débloquiez, ce qui correspond à la quasi-totalité des cas.",
  "There is no undo and there is no backup.":
    "Il n’y a ni annulation ni sauvegarde.",
  "Every record under": "Tous les enregistrements rattachés à",
  "goes: pupils, staff, marks, report cards, lesson notes, attendance, fees and settings. So does the Firebase sign-in of every teacher, parent and pupil in it, which frees their email addresses to be used again.":
    "sont supprimés : élèves, personnel, notes, bulletins, fiches de leçon, présences, frais et paramètres. De même que l’identifiant Firebase de chaque enseignant, parent et élève, ce qui libère leurs adresses e-mail pour un usage ultérieur.",

  /* --------------------------------------------------- creating a school */
  "Only the name and the address are required. Everything else is editable from inside the school, in Settings.":
    "Seuls le nom et l’adresse sont obligatoires. Tout le reste est modifiable depuis l’établissement, dans les Paramètres.",
  "Lowercase letters, digits and hyphens. This becomes the folder every one of the school's records lives in, and it cannot be changed later.":
    "Lettres minuscules, chiffres et traits d’union. Cela devient le dossier qui contient tous les enregistrements de l’établissement et ne peut plus être modifié ensuite.",
  "Address on the platform": "Adresse sur la plateforme",
  Country: "Pays",
  "Which system does it teach?": "Quel système enseigne-t-il ?",
  "It sets the year groups and the subjects this school starts with. Everything stays editable afterwards.":
    "Cela détermine les niveaux et les matières avec lesquels cet établissement démarre. Tout reste modifiable ensuite.",
  "This is a regional starting point, not": "C’est un point de départ régional, non",
  "'s published curriculum. The school should check the year groups and subjects and edit them.":
    ", le programme officiel. L’établissement doit vérifier les niveaux et les matières, puis les ajuster.",
  "Sections this school runs": "Cycles assurés par cet établissement",
  "Only what you tick is created. The school can add or retire a year group later, from Classes.":
    "Seul ce que vous cochez est créé. L’établissement pourra ajouter ou retirer un niveau plus tard, depuis Classes.",
  "This school runs every section GetSchool knows about.":
    "Cet établissement assure tous les cycles que GetSchool connaît.",
  "Not running yet. Adding one creates its year groups and the subjects that go with them; nothing already here is changed.":
    "Pas encore assuré. En l’ajoutant, ses niveaux et les matières correspondantes sont créés ; rien de ce qui existe n’est modifié.",
  "A subject the school already teaches is widened to cover the new section rather than duplicated, and one the school has renamed keeps its name. Pupils, marks, staff, terms and settings are untouched, and a class that already exists is left alone — so this is safe to run again.":
    "Une matière déjà enseignée est étendue au nouveau cycle plutôt que dupliquée, et une matière renommée conserve son nom. Les élèves, les notes, le personnel, les trimestres et les paramètres ne sont pas touchés, et une classe existante est laissée telle quelle : l’opération peut donc être relancée sans risque.",
  "How the school is laid out": "Organisation de l’établissement",
  "This creates": "Cela crée",
  "Add a super administrator": "Ajouter un super administrateur",
  "A super administrator for": "Un super administrateur pour",
  "The school's own top account, held by the proprietor or head teacher. They create every teacher, parent and pupil themselves, from inside the school.":
    "Le compte principal de l’établissement, détenu par le promoteur ou le chef d’établissement. C’est lui qui crée les enseignants, les parents et les élèves depuis l’établissement.",
  "They sign in with this.": "C’est avec cela qu’il se connecte.",
  "This is what they sign in with.": "C’est avec cela qu’il se connecte.",
  "This password is shown": "Ce mot de passe est affiché",
  "and is not stored anywhere in readable form. Write it down now and have them change it after their first sign-in.":
    "et n’est conservé nulle part sous forme lisible. Notez-le maintenant et faites-le modifier après la première connexion.",
  once: "une seule fois",
  "Eight characters at least.": "Huit caractères au minimum.",
  "Suggested for you. Change it if you like (at least 6 characters).":
    "Proposé pour vous. Modifiez-le si vous le souhaitez (6 caractères minimum).",
  "Create account": "Créer le compte",
  "Create the account": "Créer le compte",
  "Copy login details": "Copier les identifiants",
  "Copy all": "Tout copier",
  "Copy both": "Copier les deux",
  "Add a way in": "Ajouter un accès",
  "The four ways in": "Les quatre accès",
  "Way in": "Accès",

  /* ---------------------------------------------------------- the plans */
  "The plans": "Les formules",
  Plan: "Formule",
  "No plan": "Aucune formule",
  "Add a plan": "Ajouter une formule",
  "Plan set": "Formule définie",
  "That plan is in use": "Cette formule est utilisée",
  "Recommended plan": "Formule recommandée",
  "What you recommend": "Ce que vous recommandez",
  Tier: "Palier",
  tier: "palier",
  "Tiers saved": "Paliers enregistrés",
  "Save the tiers": "Enregistrer les paliers",
  "What each tier opens": "Ce que chaque palier ouvre",
  "What a school on this plan can open. The price is yours to change; the tier decides the features.":
    "Ce qu’un établissement sur cette formule peut ouvrir. Le prix vous appartient ; le palier détermine les fonctionnalités.",
  "Press a cell to say which tier a feature starts in. Every tier above it gets it too.":
    "Touchez une case pour indiquer à partir de quel palier une fonctionnalité est disponible. Tous les paliers supérieurs en bénéficient aussi.",
  "Premium features": "Fonctionnalités Premium",
  "No Premium features yet.": "Aucune fonctionnalité Premium pour l’instant.",
  "Not yet. Today this decides which features wear the gold Premium badge on the website, and each school's seal follows its plan's tier. When locking is switched on, a school will open only what its tier reaches, from this same table.":
    "Pas encore. Aujourd’hui, cela détermine quelles fonctionnalités portent le badge doré Premium sur le site, et le sceau de chaque établissement suit le palier de sa formule. Lorsque le verrouillage sera activé, un établissement n’ouvrira que ce que son palier autorise, d’après ce même tableau.",
  "The Premium badges on the website follow straight away.":
    "Les badges Premium du site suivent immédiatement.",
  "On the Features page and each feature's own page, with a gold Premium badge, and on the front page's \u201cPopular features\u201d shelf. Which features count as Premium is set in":
    "Sur la page Fonctionnalités et sur la page de chaque fonctionnalité, avec un badge doré Premium, ainsi que dans le rayon « Fonctionnalités populaires » de la page d’accueil. Les fonctionnalités considérées comme Premium sont définies dans",

  /* --------------------------------------------------------- the pricing */
  "Fetching your prices": "Chargement de vos tarifs",
  "Reading the price list": "Lecture de la grille tarifaire",
  "Price guide": "Guide des tarifs",
  "Price line": "Ligne de prix",
  "The three price cards": "Les trois cartes tarifaires",
  "Per pupil, per term, in naira. Shown on the product page exactly as typed.":
    "Par élève et par trimestre, en nairas. Affiché sur la page produit exactement tel que saisi.",
  "per pupil, per term": "par élève, par trimestre",
  "₦ per pupil / term": "₦ par élève / trimestre",
  "₦ minimum / term": "₦ minimum / trimestre",
  "Minimum pupils to qualify": "Nombre minimum d’élèves requis",
  Minimum: "Minimum",
  "Priced per session": "Tarifé par année scolaire",
  "Priced per term": "Tarifé par trimestre",
  "Not priced": "Non tarifé",
  "Was (₦, optional)": "Ancien prix (₦, facultatif)",
  "Struck through above the price. Leave at 0 to show no discount.":
    "Barré au-dessus du prix. Laissez à 0 pour n’afficher aucune remise.",
  "Show it on the Pricing page": "L’afficher sur la page Tarifs",
  "It comes off the product page. Schools already on it keep whatever figure was agreed with them; only the published rate goes.":
    "Elle disparaît de la page produit. Les établissements qui en bénéficient conservent le montant convenu avec eux ; seul le tarif publié est retiré.",
  "Highlight this one on the product page": "Mettre celle-ci en avant sur la page produit",
  "A couple of words on a pill above the name — Most popular, Best offer. Leave empty for none.":
    "Deux ou trois mots sur une pastille au-dessus du nom — La plus choisie, Meilleure offre. Laissez vide pour n’en afficher aucune.",
  "Most chosen": "La plus choisie",
  "Named in the glance table and the summary. Every plan still appears on the price cards.":
    "Nommée dans le tableau de synthèse et le récapitulatif. Toutes les formules restent affichées sur les cartes tarifaires.",
  "Always included": "Toujours inclus",
  "What is included": "Ce qui est inclus",
  "Points, one per line": "Points, un par ligne",
  "One line each. Blank lines are dropped.":
    "Une ligne chacun. Les lignes vides sont ignorées.",
  "Four reads best.": "Quatre se lisent le mieux.",
  "Shown where a price would be.": "Affiché à la place d’un prix.",
  "Printed under the price list on the product page.":
    "Imprimé sous la grille tarifaire sur la page produit.",
  "The small print": "Les mentions légales",
  "Standard wording": "Formulation standard",
  "Custom build": "Développement sur mesure",
  "The wide card under the three plans: a system you build for one school. No per-pupil price; enquiries arrive in Enquiries marked Custom build.":
    "La carte large sous les trois formules : un système développé pour un seul établissement. Pas de prix par élève ; les demandes arrivent dans Demandes avec la mention Développement sur mesure.",
  "What a very small school pays.": "Ce que paie un très petit établissement.",
  "What would a school pay?": "Combien paierait un établissement ?",
  "What each school pays": "Ce que paie chaque établissement",
  "What this school pays you. Only 'active' schools count towards the total.":
    "Ce que cet établissement vous verse. Seuls les établissements « actifs » comptent dans le total.",
  "Fee (₦ per month)": "Montant (₦ par mois)",
  "Per period": "Par période",
  "Every month": "Chaque mois",
  "Month by month": "Mois par mois",
  Subscription: "Abonnement",
  Paying: "Payant",
  "Renews on": "Renouvellement le",
  renews: "renouvellement",
  "a month ×": "par mois ×",
  "a term ·": "par trimestre ·",
  "a month above. Set an allowance on": "par mois ci-dessus. Définissez un quota sur",
  "The sum to do out loud on the phone.": "Le calcul à faire à voix haute au téléphone.",
  "The working assumption is": "L’hypothèse de travail est",
  "A full session at today’s rolls and today’s plans.":
    "Une année scolaire complète aux effectifs et aux formules d’aujourd’hui.",
  "The whole thing, for a school running full terms.":
    "L’ensemble, pour un établissement fonctionnant en trimestres complets.",
  "The whole thing": "L’ensemble",
  "Three terms": "Trois trimestres",
  "This term": "Ce trimestre",
  "First day": "Premier jour",
  "Last day": "Dernier jour",
  year: "an",
  school: "établissement",
  "Only students marked active: graduated and withdrawn students are not counted. The count updates by itself whenever a student is added, graduates or leaves. Prices come from Owner → Pricing. The Fee field on the right is per month, so divide a term price by the months in your term before entering it there.":
    "Seuls les élèves marqués actifs : les diplômés et les départs ne sont pas comptés. Le décompte se met à jour automatiquement à chaque inscription, passage ou départ. Les tarifs proviennent de Propriétaire → Tarifs. Le champ Montant à droite est mensuel : divisez donc un prix trimestriel par le nombre de mois du trimestre avant de le saisir.",


  /* ===================================================================== */
  /*  THE PLATFORM CONSOLE, PART 2 — AI credits, notices, website, blog     */
  /* ===================================================================== */

  /* ------------------------------------------------------- AI credits */
  "AI credits": "Crédits IA",
  Credits: "Crédits",
  credits: "crédits",
  draft: "rédaction",
  "Cost per draft": "Coût par rédaction",
  "Drafts left": "Rédactions restantes",
  "GetSchool AI credits / term": "Crédits GetSchool AI / trimestre",
  "GetSchool AI credits out": "Crédits GetSchool AI distribués",
  "Your API balance": "Votre solde API",
  "Balance left": "Solde restant",
  "Left now": "Restant à présent",
  "Left, all schools": "Restant, tous établissements",
  "About Left, all schools": "À propos de Restant, tous établissements",
  "Left across every school this period.":
    "Restant sur l’ensemble des établissements pour cette période.",
  Left: "Restant",
  left: "restant",
  Used: "Utilisé",
  Granted: "Accordé",
  "About Granted": "À propos d’Accordé",
  "The allowance you have handed out for the period.":
    "Le quota que vous avez distribué pour la période.",
  "Hard ceiling": "Plafond strict",
  "About Hard ceiling": "À propos du Plafond strict",
  "About Not priced": "À propos de Non tarifé",
  "About This term": "À propos de Ce trimestre",
  "About Three terms": "À propos de Trois trimestres",
  "About Worst month": "À propos du Pire mois",
  "Worst month": "Pire mois",
  "Running low": "Bientôt épuisé",
  "Runs out": "Épuisement",
  "Top a school up": "Recharger un établissement",
  "Record a top-up": "Enregistrer une recharge",
  "Tell it what you have paid": "Indiquez ce que vous avez payé",
  "What you have paid": "Ce que vous avez payé",
  "Amount paid (USD)": "Montant payé (USD)",
  "Enter what you paid, in US dollars.": "Saisissez ce que vous avez payé, en dollars américains.",
  "What you paid Anthropic, in US dollars. Everything else is measured for you.":
    "Ce que vous avez versé à Anthropic, en dollars américains. Tout le reste est mesuré pour vous.",
  "e.g. auto-reload, GTB card": "par ex. recharge automatique, carte GTB",
  "Optional — which card, which invoice.": "Facultatif — quelle carte, quelle facture.",
  "Reading the meters": "Lecture des compteurs",
  "Working out the balance": "Calcul du solde",
  "Which school is spending it": "Quel établissement le consomme",
  "Where each school stands": "Où en est chaque établissement",
  "How a credit is spent": "Comment un crédit est consommé",
  "How long does an allowance last?": "Combien de temps dure un quota ?",
  "How that is worked out": "Comment cela est calculé",
  "How to read this table": "Comment lire ce tableau",
  "Where does the number come from?": "D’où vient ce chiffre ?",
  "Drives the glance table, the summary and the cost table.":
    "Alimente le tableau de synthèse, le récapitulatif et le tableau des coûts.",
  "Every generation goes through one transaction that checks all three of these before it spends anything.":
    "Chaque génération passe par une transaction unique qui vérifie ces trois points avant toute dépense.",
  "An estimate, not an invoice. The token counts are exact; the prices are Anthropic's published rates per million tokens, and your real bill may differ slightly — caching and batching both make it cheaper, never dearer. Check the Anthropic console before acting on anything close to the line.":
    "Une estimation, pas une facture. Les décomptes de jetons sont exacts ; les prix sont les tarifs publiés par Anthropic par million de jetons, et votre facture réelle peut légèrement différer — la mise en cache et le traitement par lots la réduisent, jamais l’inverse. Consultez la console Anthropic avant toute décision serrée.",
  "The token counts below are real — every generation is metered — but the balance needs the other half. Record what you last put on the key and this becomes an estimate you can act on.":
    "Les décomptes de jetons ci-dessous sont réels — chaque génération est mesurée — mais le solde a besoin de l’autre moitié. Enregistrez votre dernier versement et cela devient une estimation exploitable.",
  "Token counts only — no child, no mark and no name leaves a school's records to get here. See the note on":
    "Décomptes de jetons uniquement — aucun élève, aucune note et aucun nom ne quitte les données d’un établissement pour arriver ici. Voir la note sur",
  "If every school hit its cap, at about ₦": "Si chaque établissement atteignait son plafond, à environ ₦",
  "a draft it costs the platform about ₦": "par rédaction, cela coûte à la plateforme environ ₦",
  "a term — a rounding error against the subscription, which is the whole reason it is included rather than sold.":
    "par trimestre — une erreur d’arrondi face à l’abonnement, ce qui explique qu’il soit inclus plutôt que vendu.",
  "Read the last column, because that is a real school. Twenty credits is":
    "Lisez la dernière colonne, car il s’agit d’un établissement réel. Vingt crédits, c’est",
  "one draft per subject, per week": "une rédaction par matière et par semaine",
  "— which is what a scheme of work actually asks for. So a teacher taking three subjects spends three credits a week, and a staff of eight taking three each spends twenty-four. A Nigerian term is thirteen weeks.":
    "— soit exactement ce qu’exige une progression. Un enseignant qui assure trois matières dépense donc trois crédits par semaine, et une équipe de huit en assurant trois chacun en dépense vingt-quatre. Un trimestre nigérian compte treize semaines.",
  "for a staff of eight — a demonstration, not a term. A hundred and fifty is half a term.":
    "pour une équipe de huit — une démonstration, pas un trimestre. Cent cinquante, c’est un demi-trimestre.",
  "is the number that carries eight teachers through a full term with room to redraft, which is why the School plan grants it. At roughly ₦":
    "est le chiffre qui permet à huit enseignants de tenir un trimestre complet avec de la marge pour reprendre une rédaction, et c’est pourquoi la formule Établissement l’accorde. À environ ₦",
  "Six hundred": "Six cents",
  "Eight teachers, three each": "Huit enseignants, trois matières chacun",
  "One teacher, one subject": "Un enseignant, une matière",
  "One teacher, three subjects": "Un enseignant, trois matières",
  "drafting unmetered — capped only by the": "rédaction sans compteur — limitée uniquement par le",
  ", whatever their balances say.": ", quels que soient leurs soldes.",
  ". Worth topping up before a Monday.": ". À recharger avant un lundi.",
  "That is the": "C’est le",
  "in ·": "entrée ·",
  "out ·": "sortie ·",
  "Marks and report cards": "Notes et bulletins",
  "Attendance and the daily register": "Présences et appel quotidien",
  "For report cards": "Pour les bulletins",

  /* ---------------------------------------------------------- notices */
  "All notices": "Toutes les annonces",
  "New notice": "Nouvelle annonce",
  "Nothing announced": "Aucune annonce",
  "Delete this notice?": "Supprimer cette annonce ?",
  "On every home screen right now": "Sur chaque écran d’accueil en ce moment",
  "The line that scrolls": "La ligne qui défile",
  "The line on the card": "La ligne de la carte",
  "The line under the title": "La ligne sous le titre",
  "Write the line below and it appears here.":
    "Rédigez la ligne ci-dessous et elle apparaît ici.",
  "A notice runs as a moving line above the summary cards on every home screen, in every school, and takes itself down on the day you set. Nothing is shown while there is none.":
    "Une annonce défile au-dessus des cartes de synthèse sur chaque écran d’accueil, dans chaque établissement, et disparaît d’elle-même à la date que vous fixez. Rien n’est affiché tant qu’il n’y en a pas.",
  "It is a card now, not a strip: it asks once, and an unread notice stays on the to-do list until it is opened. Length is not a hard limit — but a sentence somebody has to wait for is a sentence they stop waiting for. Aim for one, under about a hundred and forty characters.":
    "C’est désormais une carte, non un bandeau : elle se présente une fois, et une annonce non lue reste dans la liste À faire jusqu’à son ouverture. La longueur n’est pas strictement limitée — mais une phrase qu’il faut attendre est une phrase que l’on cesse d’attendre. Visez une phrase, sous les cent quarante caractères environ.",
  "It comes down by itself the next morning, and the summary cards close the gap.":
    "Elle disparaît d’elle-même le lendemain matin, et les cartes de synthèse reprennent leur place.",
  "What opens when somebody taps the strip. Markdown, and worth writing: one line is rarely enough to settle a rumour.":
    "Ce qui s’ouvre lorsqu’on touche le bandeau. En Markdown, et cela mérite d’être rédigé : une ligne suffit rarement à dissiper une rumeur.",
  "One image, under the words on the notice card. A screenshot, a flyer. Under 2 MB.":
    "Une image, sous le texte de la carte d’annonce. Une capture d’écran, un prospectus. Moins de 2 Mo.",
  "Your note": "Votre note",
  "Report cards for second term open on Monday. Nothing else changes.":
    "Les bulletins du deuxième trimestre seront accessibles lundi. Rien d’autre ne change.",
  "Switched on": "Activée",
  "Off means nobody but you can read it, not even by its address. Use it to write one in advance, or to pull one early without deleting it.":
    "Désactivée signifie que personne d’autre que vous ne peut la lire, pas même par son adresse. Utilisez-le pour en préparer une à l’avance, ou pour en retirer une plus tôt sans la supprimer.",
  "It goes for good, and anybody holding a link to it gets a page saying there is nothing to read. To take it off the strip without losing it, switch it off instead.":
    "Elle est définitivement supprimée, et quiconque en détient le lien verra une page indiquant qu’il n’y a rien à lire. Pour la retirer du bandeau sans la perdre, désactivez-la plutôt.",

  /* ------------------------------------------------- website and blog */
  "The website is updated": "Le site est mis à jour",
  "Save the website": "Enregistrer le site",
  "Save the website to publish it.": "Enregistrez le site pour le publier.",
  "Fetching the website": "Chargement du site",
  "Refresh getschool.app to see it.": "Actualisez getschool.app pour le voir.",
  "New article": "Nouvel article",
  "Write the first one": "Rédigez le premier",
  "Nothing written yet": "Rien n’a encore été rédigé",
  "Nothing written yet.": "Rien n’a encore été rédigé.",
  "Delete this article?": "Supprimer cet article ?",
  "Could not read the blog": "Impossible de lire le blog",
  "Blog subscribers": "Abonnés au blog",
  "Cover picture": "Image de couverture",
  Picture: "Image",
  "Picture carousel": "Carrousel d’images",
  "Feature pictures": "Images des fonctionnalités",
  "Square. Optional.": "Carrée. Facultative.",
  "16:9. 1600 × 900. The same shape as the Parent portal picture.":
    "16:9. 1600 × 900. Le même format que l’image de l’espace parents.",
  "16:9. 1600 × 900. Used on the card, at the top of the article and on shared links.":
    "16:9. 1600 × 900. Utilisée sur la carte, en tête de l’article et sur les liens partagés.",
  "A badge on the card, and how the blog groups articles.":
    "Un badge sur la carte, et la façon dont le blog regroupe les articles.",
  "Date on the article": "Date de l’article",
  "Written by": "Rédigé par",
  "The foot of the article": "Le pied de l’article",
  "One or two sentences. Shown on the card and on shared links.":
    "Une ou deux phrases. Affichées sur la carte et sur les liens partagés.",
  "An article shows on the front page as soon as it is published, and the blog link only appears once there is one to read.":
    "Un article apparaît en page d’accueil dès sa publication, et le lien du blog ne s’affiche qu’une fois qu’il y a quelque chose à lire.",
  "Save as a draft": "Enregistrer comme brouillon",
  "Walkthrough": "Visite guidée",
  "Walkthrough videos": "Vidéos de présentation",
  "Linked video": "Vidéo liée",
  "No video": "Aucune vidéo",
  "Video uploaded": "Vidéo envoyée",
  "Could not upload the video": "Impossible d’envoyer la vidéo",
  "YouTube or Vimeo link": "Lien YouTube ou Vimeo",
  "Upload an MP4 up to 100 MB, or paste a YouTube, Vimeo or .mp4 link.":
    "Envoyez un MP4 de 100 Mo maximum, ou collez un lien YouTube, Vimeo ou .mp4.",
  "That link is not a YouTube or Vimeo link or a direct video file, so nothing will play.":
    "Ce lien n’est ni un lien YouTube ou Vimeo, ni un fichier vidéo direct : rien ne sera lu.",
  "How does a video behave?": "Comment se comporte une vidéo ?",
  "Nothing plays until a visitor presses it. The page shows a still and a play button, and fetches the player itself only on the press, so a video nobody watches costs nobody anything. The still comes from the video: a YouTube or Vimeo link brings its own, and an uploaded video hands over its first frame.":
    "Rien n’est lu tant qu’un visiteur n’appuie pas. La page affiche une image fixe et un bouton de lecture, et ne charge le lecteur qu’au moment de l’appui : une vidéo que personne ne regarde ne coûte rien à personne. L’image fixe provient de la vidéo : un lien YouTube ou Vimeo apporte la sienne, et une vidéo envoyée fournit sa première image.",
  "Optional. Empty reads \u201cWatch the walkthrough\u201d.":
    "Facultatif. Vide, le libellé est « Voir la présentation ».",
  ". Upload a video, or paste a YouTube or Vimeo link. With none set, the row does not appear at all.":
    ". Envoyez une vidéo, ou collez un lien YouTube ou Vimeo. Si aucune n’est définie, la ligne n’apparaît pas du tout.",


  /* ===================================================================== */
  /*  THE PLATFORM CONSOLE, PART 3 — proposals, partners, profile, the rest */
  /* ===================================================================== */
  "Proposal preview": "Aperçu de la proposition",
  "Could not build the proposal": "Impossible de générer la proposition",
  "Executive summary": "Synthèse",
  "Our ref": "Notre réf.",
  "Addressed to": "À l’attention de",
  "How the letter calls the school mid-sentence. Left empty, the first word is used.":
    "La façon dont la lettre désigne l’établissement en cours de phrase. Laissé vide, le premier mot est utilisé.",
  "Page 1: the address block and the greeting.": "Page 1 : le bloc adresse et la formule d’appel.",
  "Page 3: the one-to-two-week schedule.": "Page 3 : le calendrier sur une à deux semaines.",
  "End of the introduction (optional)": "Fin de l’introduction (facultatif)",
  "Filled in from your Pricing screen. Changes here apply to this proposal only.":
    "Renseigné d’après votre écran Tarifs. Les modifications faites ici ne valent que pour cette proposition.",
  "Replaces “accessible on phone, tablet and computer”, e.g. configured for your Infant, Junior and College sections across both campuses.":
    "Remplace « accessible sur téléphone, tablette et ordinateur », par ex. configuré pour vos cycles Maternelle, Primaire et Collège sur les deux sites.",
  "Allowance line": "Ligne de quota",
  "Paid within (working days)": "Paiement sous (jours ouvrés)",
  "One page is very full": "Une page est très chargée",
  "The pages listed on the screen are very full.": "Les pages indiquées à l’écran sont très chargées.",
  "Produced, but one page is tight": "Générée, mais une page est serrée",
  "How it will look": "Rendu prévu",
  "Time to go live": "Il est temps de passer en ligne",
  "Not ready yet": "Pas encore prêt",

  /* --------------------------------------------------------- partners */
  "Partner Programme page": "Page du Programme partenaires",
  "Partner application": "Candidature de partenaire",
  "Partner testimonies": "Témoignages de partenaires",
  "Teachers’ comments": "Commentaires d’enseignants",
  "Reward per school (₦)": "Récompense par établissement (₦)",
  "Everything on getschool.app/partners. The numbers start from the partner proposal’s defaults. Testimonies and teachers’ comments start empty: add real people’s words only, with their permission. A section with nothing in it is not shown.":
    "Tout le contenu de getschool.app/partners. Les chiffres partent des valeurs par défaut de la proposition partenaire. Les témoignages et les commentaires d’enseignants sont vides au départ : n’ajoutez que les propos de personnes réelles, avec leur accord. Une section vide n’est pas affichée.",
  "Shown as tiles beside the network drawing, numbered to match it. Up to four. The reward is the same for all of them and is set above.":
    "Affichés sous forme de tuiles à côté du schéma de réseau, numérotées pour y correspondre. Quatre au maximum. La récompense est identique pour tous et se définit ci-dessus.",
  "Restore the starting four": "Rétablir les quatre d’origine",
  "From the Partners page. Call them, then mark them Contacted.":
    "Depuis la page Partenaires. Appelez-les, puis marquez-les comme Contactés.",
  "Who it is for": "À qui cela s’adresse",
  "Who it is for (one short line)": "À qui cela s’adresse (une ligne courte)",
  "Role and place": "Fonction et lieu",
  "The first one is shown large, with its photo.":
    "Le premier est affiché en grand, avec sa photo.",
  "These drift slowly from left to right across the page. Short ones read best.":
    "Ils défilent lentement de gauche à droite sur la page. Les plus courts se lisent le mieux.",

  /* ----------------------------------------------------- enquiries etc */
  "Fetching the enquiries": "Chargement des demandes",
  "Could not read the enquiries": "Impossible de lire les demandes",
  "Fetching the notices": "Chargement des annonces",
  "Could not read the notices": "Impossible de lire les annonces",
  "Could not read the usage": "Impossible de lire la consommation",
  "Fetching your field staff": "Chargement de votre personnel de terrain",
  "About field staff": "À propos du personnel de terrain",
  "New field staff": "Nouveau personnel de terrain",
  "Create an account for someone who visits schools for you. They get the demo dashboard when they sign in.":
    "Créez un compte pour une personne qui visite des établissements pour vous. Elle accède au tableau de bord de démonstration à la connexion.",
  "Every school that has asked about GetSchool, from the wizard and the calendar, and every Partner Programme application.":
    "Tous les établissements qui se sont renseignés sur GetSchool, depuis le formulaire et le calendrier, ainsi que toutes les candidatures au Programme partenaires.",
  "Create the first one. You pick which sections it runs and only those are created, so a nursery does not get SSS 3.":
    "Créez le premier. Vous choisissez les cycles assurés et seuls ceux-là sont créés : une maternelle n’obtient donc pas de terminale.",
  "Mark as": "Marquer comme",
  "Proprietor prefers WhatsApp": "Le promoteur préfère WhatsApp",
  "Met the proprietress. Liked the report cards; wants to see fees. Uses Excel today.":
    "Rencontré la promotrice. A apprécié les bulletins ; souhaite voir les frais. Utilise Excel aujourd’hui.",
  "Select the addresses and copy them by hand.":
    "Sélectionnez les adresses et copiez-les à la main.",
  "Nothing recorded yet.": "Rien n’a encore été enregistré.",
  "No classes yet, or the rules have not been republished since this build.":
    "Aucune classe pour l’instant, ou les règles n’ont pas été republiées depuis cette version.",
  "Leave this page open until it finishes.":
    "Laissez cette page ouverte jusqu’à la fin de l’opération.",

  /* ------------------------------------------------------ your account */
  "Your account": "Votre compte",
  "Your photo": "Votre photo",
  "Your current password": "Votre mot de passe actuel",
  "New password": "Nouveau mot de passe",
  "Password changed": "Mot de passe modifié",
  "Reset password": "Réinitialiser le mot de passe",
  "Reset email sent": "E-mail de réinitialisation envoyé",
  "Use the new one next time you sign in.":
    "Utilisez le nouveau à votre prochaine connexion.",
  "Last name": "Nom de famille",
  "The photograph shows in the corner of every screen and saves as soon as you choose it.":
    "La photographie apparaît dans le coin de chaque écran et est enregistrée dès que vous la choisissez.",
  "The colour of your screens and light or dark. Only you see it, on every device you sign in on.":
    "La couleur de vos écrans et le thème clair ou sombre. Vous seul le voyez, sur chaque appareil où vous vous connectez.",
  "Only you see this.": "Vous seul voyez ceci.",
  "Only you see this. It is never shown inside the school.":
    "Vous seul voyez ceci. Ce n’est jamais affiché dans l’établissement.",
  "The pause is the point. Nothing below is enabled until this matches.":
    "La pause est voulue. Rien de ce qui suit n’est activé tant que cela ne correspond pas.",
  "Undo my changes": "Annuler mes modifications",
  "Not changed": "Non modifié",

  /* -------------------------------------------------- the French edition */
  "The French edition": "L’édition française",
  "The title, in French.": "Le titre, en français.",
  "The excerpt, in French. Shown on the card and on shared links.":
    "Le chapô, en français. Affiché sur la carte et sur les liens partagés.",
  "The body, in French. This is the field that decides whether the article counts as translated.":
    "Le corps de l’article, en français. C’est ce champ qui détermine si l’article est considéré comme traduit.",
  "Optional. Fill these in and a reader on /fr/blog sees the French; leave them and the article still appears there, in English, marked so nobody clicks it expecting French.":
    "Facultatif. Si vous les remplissez, un lecteur de /fr/blog voit le français ; sinon, l’article y figure tout de même, en anglais, signalé comme tel pour que personne ne le consulte en s’attendant à du français.",

  /* --------------------------------------------------------- the rest */
  "About page: you": "Page À propos : vous",
  "Pages about you": "Pages vous concernant",
  "One line under the name": "Une ligne sous le nom",
  "One short line under the name. Not a feature list.":
    "Une ligne courte sous le nom. Pas une liste de fonctionnalités.",
  "The one line of substance on the card. Leave empty to show none.":
    "La seule ligne de fond sur la carte. Laissez vide pour n’en afficher aucune.",
  "Blue verified tick beside the name": "Coche bleue de vérification à côté du nom",
  "One link per line: your LinkedIn, and articles or pages that cite you by name. Search engines use them to connect those citations to Collins C. Nwobodo on this site.":
    "Un lien par ligne : votre LinkedIn, ainsi que les articles ou pages qui vous citent nommément. Les moteurs de recherche s’en servent pour relier ces citations à Collins C. Nwobodo sur ce site.",
  "The links behind the \u201cfollow us\u201d row on the blog. Leave one empty and it simply does not show — the row is only ever as long as what you keep up.":
    "Les liens derrière la ligne « suivez-nous » du blog. Laissez-en un vide et il ne s’affiche tout simplement pas : la ligne n’est jamais plus longue que ce que vous entretenez.",
  "Your photo sits beside your name under \u201cBuilt by someone who understands schools\u201d. Left empty, that section is words only.":
    "Votre photo figure à côté de votre nom sous « Conçu par quelqu’un qui connaît les établissements ». Laissée vide, cette section ne contient que du texte.",
  "In their own row under \"Latest updates\" on the front page, above the articles. Up to":
    "Sur leur propre ligne sous « Dernières actualités » en page d’accueil, au-dessus des articles. Jusqu’à",
  "On the front page's \"Popular features\" shelf, the Features page and each feature's own page. A feature without one shows a dark panel with its name.":
    "Dans le rayon « Fonctionnalités populaires » de la page d’accueil, sur la page Fonctionnalités et sur la page de chaque fonctionnalité. Une fonctionnalité sans image affiche un panneau sombre portant son nom.",
  "Shown as a swipeable strip under the article. Drag with the arrows to set the order; the number on each is where it will sit.":
    "Affichées en bandeau défilant sous l’article. Utilisez les flèches pour définir l’ordre ; le numéro de chaque image indique sa position.",
  "What comes after the words. A picture carousel, a video, or both — this is separate from the cover at the top, and either can be left empty.":
    "Ce qui vient après le texte. Un carrousel d’images, une vidéo, ou les deux — distinct de la couverture en haut, et l’un comme l’autre peut rester vide.",
  "Wrap words in **double asterisks** to make them bold. A blank line starts a new paragraph.":
    "Encadrez des mots de **doubles astérisques** pour les mettre en gras. Une ligne vide commence un nouveau paragraphe.",
  "What is happening, in a paragraph.\n\n## What it means for you\n\n- one thing\n- another thing":
    "Ce qui se passe, en un paragraphe.\n\n## Ce que cela change pour vous\n\n- un point\n- un autre point",
  "Start with a paragraph.\n\n## A heading\n\n- a point\n- another point\n\n> Something somebody said.":
    "Commencez par un paragraphe.\n\n## Un titre\n\n- un point\n- un autre point\n\n> Une citation.",
  "Open the page →": "Ouvrir la page →",
  "See all": "Tout voir",
  "Show them": "Les afficher",
  "Suggest another": "En proposer un autre",
  "Move up": "Monter",
  "Move down": "Descendre",
  "Add it": "L’ajouter",
  "Delete it": "Le supprimer",
  "Change it": "Le modifier",
  Everything: "Tout",
  Feature: "Fonctionnalité",
  Weight: "Poids",
  "See a term compiled in four minutes": "Voir un trimestre compilé en quatre minutes",
  "Check the connection and try again.": "Vérifiez la connexion et réessayez.",
  "Could not change that": "Impossible de modifier cela",
  "Could not copy that": "Impossible de copier cela",
  "Could not create it": "Impossible de le créer",
  "Could not load": "Chargement impossible",
  "Could not set it": "Impossible de le définir",
  "School management software for African nursery, primary and secondary schools.":
    "Logiciel de gestion scolaire pour les écoles maternelles, primaires et secondaires africaines.",
  "Notes on running a school, from the people building GetSchool.":
    "Des notes sur la gestion d’un établissement, par ceux qui construisent GetSchool.",


  /* These four carry straight double quotes in the source; the earlier block
     used typographic ones and therefore never matched. Keys are byte-exact. */
  "On the Features page and each feature's own page, with a gold Premium badge, and on the front page's \"Popular features\" shelf. Which features count as Premium is set in":
    "Sur la page Fonctionnalités et sur la page de chaque fonctionnalité, avec un badge doré Premium, ainsi que dans le rayon « Fonctionnalités populaires » de la page d’accueil. Les fonctionnalités considérées comme Premium sont définies dans",
  "Optional. Empty reads \"Watch the walkthrough\".":
    "Facultatif. Vide, le libellé est « Voir la présentation ».",
  "The links behind the \"follow us\" row on the blog. Leave one empty and it simply does not show — the row is only ever as long as what you keep up.":
    "Les liens derrière la ligne « suivez-nous » du blog. Laissez-en un vide et il ne s’affiche tout simplement pas : la ligne n’est jamais plus longue que ce que vous entretenez.",
  "Your photo sits beside your name under \"Built by someone who understands schools\". Left empty, that section is words only.":
    "Votre photo figure à côté de votre nom sous « Conçu par quelqu’un qui connaît les établissements ». Laissée vide, cette section ne contient que du texte.",

  "What is this?": "Qu’est-ce que c’est ?",
  "What the link says": "Ce que dit le lien",
  "What they said": "Ce qu’ils ont dit",
  "What we do for you": "Ce que nous faisons pour vous",
  "Where do these appear?": "Où cela apparaît-il ?",
  "Where do these show?": "Où cela s’affiche-t-il ?",
  You: "Vous",
  "What is left of the Anthropic credit the schools are spending, and roughly how long it lasts.":
    "Ce qu’il reste du crédit Anthropic consommé par les établissements, et approximativement sa durée restante.",
  "Your own people who visit schools. They sign in at getschool.app/login and get a demo dashboard: sample report cards, lesson notes and test papers, the proposal maker, and their own ID card and business card. They cannot see any real school.":
    "Vos propres collaborateurs qui visitent les établissements. Ils se connectent sur getschool.app/login et accèdent à un tableau de bord de démonstration : bulletins, fiches de leçon et sujets d’exemple, le générateur de propositions, ainsi que leur carte professionnelle et leur carte de visite. Ils ne voient aucun établissement réel.",
  "gets a page saying it is not there. There is no undo.":
    "verra une page indiquant qu’il n’existe pas. Il n’y a pas d’annulation.",
  "goes for good, and anybody holding a link to":
    "est supprimé définitivement, et quiconque détient un lien vers",
  "the front page shows. Remove one to add another.":
    "qu’affiche la page d’accueil. Retirez-en un pour en ajouter un autre.",
  "Marks and report cards\nAttendance and the daily register":
    "Notes et bulletins\nPrésences et appel quotidien",
  "Every naira a parent spends on a scratch card is a naira the school never sees.":
    "Chaque naira dépensé par un parent pour une carte à gratter est un naira que l’école ne voit jamais.",
  "Why scratch cards are the wrong way to sell a result":
    "Pourquoi les cartes à gratter sont la mauvaise façon de vendre un résultat",


  /* ===================================================================== */
  /*  THE PUBLIC SITE — src/lib/featureContent.ts, src/pages/public/*      */
  /*  What a school reads before it signs up. Catalogue data, painted      */
  /*  through t() by the feature pages: class B.                           */
  /* ===================================================================== */

  /* ----------------------------------------------------- feature titles */
  "Report card software for schools": "Logiciel de bulletins pour établissements scolaires",
  "Marks in once, report cards out": "Les notes une fois, les bulletins en sortie",
  "Lesson notes drafted from a topic, inside your scheme of work":
    "Des fiches de leçon rédigées à partir d’un thème, dans votre progression",
  "AI lesson notes and schemes of work": "Fiches de leçon et progressions par IA",
  "GetSchool AI: lesson notes and papers drafted in a minute":
    "GetSchool AI : fiches de leçon et sujets rédigés en une minute",
  "Daily attendance register on a phone": "Appel quotidien sur un téléphone",
  "The register, taken on a phone in under a minute":
    "L’appel, fait sur un téléphone en moins d’une minute",
  "Question bank and printable question papers":
    "Banque de sujets et épreuves imprimables",
  "A question paper and its marking scheme, ready to photocopy":
    "Un sujet d’examen et son corrigé, prêts à photocopier",
  "CBT exams for schools: tests on a screen, marked instantly":
    "Examens sur ordinateur : des épreuves à l’écran, corrigées instantanément",
  "Tests sat on a screen, marked before the bell":
    "Des épreuves passées à l’écran, corrigées avant la sonnerie",
  "School fees tracking with receipts parents can see":
    "Suivi des frais de scolarité avec des reçus visibles par les parents",
  "Every naira received, receipted and accounted for":
    "Chaque naira encaissé, quittancé et justifié",
  "Student ID cards for schools, printed from the portal":
    "Cartes d’élève, imprimées depuis le portail",
  "A proper ID card for every pupil, in minutes":
    "Une vraie carte d’élève pour chaque élève, en quelques minutes",
  "One parent login for the whole household": "Un seul identifiant parent pour tout le foyer",
  "One login for the whole household": "Un seul identifiant pour tout le foyer",

  /* ------------------------------------------------- feature paragraphs */
  "One command turns every score sheet into a report card for every child. Run it again after a correction; the remarks a teacher wrote by hand survive.":
    "Une seule commande transforme chaque feuille de notes en bulletin pour chaque élève. Relancez-la après une correction : les appréciations saisies à la main sont conservées.",
  "Scores go into a grid built for a phone. It saves as it is typed and keeps working when the network does not.":
    "Les notes se saisissent dans une grille conçue pour un téléphone. Elle enregistre au fil de la frappe et continue de fonctionner quand le réseau faiblit.",
  "The class broadsheet, positions and averages, computed for you.":
    "Le relevé de classe, les rangs et les moyennes, calculés pour vous.",
  "The result appears in the family’s portal the moment the school publishes it.":
    "Le résultat apparaît dans l’espace de la famille dès que l’établissement le publie.",
  "Your crest, colours and grading scale on every report card.":
    "Votre écusson, vos couleurs et votre barème sur chaque bulletin.",
  "A final result is frozen for good once the office signs it off.":
    "Un résultat définitif est figé une fois validé par l’administration.",
  "A teacher types the topic. The draft comes back in the school’s own format, for that subject and that class.":
    "L’enseignant saisit le thème. Le brouillon revient dans le format propre à l’établissement, pour cette matière et cette classe.",
  "Objectives through to evaluation, in the order a head teacher expects to read them. A section that does not apply to the topic is left out, not filled with “not applicable”.":
    "Des objectifs à l’évaluation, dans l’ordre où un chef d’établissement s’attend à les lire. Une rubrique sans objet pour le thème est omise, et non remplie d’un « sans objet ».",
  "A note is written against the week it belongs to and cannot wander outside it. No paper asks about a lesson nobody taught.":
    "Une fiche est rattachée à la semaine à laquelle elle appartient et ne peut en sortir. Aucun sujet ne porte sur une leçon que personne n’a faite.",
  "This is where most tools fail. The note is written against the week it belongs to, and the weeks either side stay where they are.":
    "C’est là que la plupart des outils échouent. La fiche est rattachée à sa semaine, et les semaines voisines restent à leur place.",
  "Every draft opens in an editor. Nothing leaves it until the teacher sends it, and nothing reaches a class until the office approves it.":
    "Chaque brouillon s’ouvre dans un éditeur. Rien n’en sort avant que l’enseignant ne l’envoie, et rien n’atteint une classe avant l’approbation de l’administration.",
  "Few teachers start from nothing. A note borrowed from a colleague or lifted from a textbook is raised to standard rather than thrown away.":
    "Peu d’enseignants partent de rien. Une fiche empruntée à un collègue ou tirée d’un manuel est mise aux normes plutôt que jetée.",
  "The office buys the credits and sets the limits. Nothing is spent without being counted first, and the whole feature can be switched off.":
    "L’administration achète les crédits et fixe les limites. Rien n’est dépensé sans être d’abord compté, et la fonctionnalité peut être entièrement désactivée.",
  "The office sets a daily limit for each teacher and a monthly one for the school. Both are checked before a naira is spent.":
    "L’administration fixe une limite quotidienne par enseignant et une limite mensuelle pour l’établissement. Les deux sont vérifiées avant qu’un naira ne soit dépensé.",
  "The office buys and caps AI credits, so the bill never surprises anybody.":
    "L’administration achète et plafonne les crédits IA : la facture ne surprend jamais personne.",
  "A class opens as a list of names. One tap each, and the register is in before the first lesson. Once sent, it cannot be quietly rewritten.":
    "Une classe s’ouvre comme une liste de noms. Une touche par élève, et l’appel est fait avant le premier cours. Une fois envoyé, il ne peut plus être discrètement réécrit.",
  "Days open are counted from the registers actually taken. A day nobody marked is not a day everybody was absent. It simply does not count.":
    "Les jours d’ouverture sont comptés d’après les appels réellement faits. Un jour que personne n’a appelé n’est pas un jour où tout le monde était absent : il ne compte simplement pas.",
  "A class test sits on one topic. An end of term paper spreads across the whole term, visiting each week once, so nothing is asked twice and nothing is missed.":
    "Un devoir porte sur un seul thème. Une épreuve de fin de trimestre couvre tout le trimestre, en visitant chaque semaine une fois, de sorte que rien n’est demandé deux fois et que rien n’est oublié.",
  "The paper and the marking scheme are separate files, and the scheme is watermarked on every page. One document carrying both answers and questions is one careless photocopy from disaster.":
    "Le sujet et le corrigé sont deux fichiers distincts, et le corrigé porte un filigrane sur chaque page. Un document contenant à la fois les questions et les réponses n’est qu’à une photocopie négligente de la catastrophe.",
  "The office opens a sitting for a class and prints a slip for every pupil. The pupil opens the exam link, types their admission number and PIN, and the paper starts. No accounts, no email addresses, nothing to forget.":
    "L’administration ouvre une épreuve pour une classe et imprime un coupon par élève. L’élève ouvre le lien de l’examen, saisit son numéro de matricule et son code, et l’épreuve démarre. Aucun compte, aucune adresse e-mail, rien à retenir.",
  "Objective questions are marked by the server as each pupil submits. Theory answers are kept for the teacher, who marks them on screen beside the pupil’s own words.":
    "Les questions à choix multiples sont corrigées par le serveur au moment où chaque élève valide. Les réponses rédigées sont conservées pour l’enseignant, qui les corrige à l’écran, en regard des mots de l’élève.",
  "Five wrong PINs and a slip is locked until the office issues a new one. Answers are checked on the server, never trusted from the phone, and the scripts are cleared thirty days after the window closes, with the class summary kept.":
    "Au bout de cinq codes erronés, le coupon est bloqué jusqu’à ce que l’administration en délivre un nouveau. Les réponses sont vérifiées sur le serveur, jamais crues sur parole depuis le téléphone, et les copies sont effacées trente jours après la fermeture de la session, le récapitulatif de classe étant conservé.",
  "Fees are set once per class per term, item by item. A payment is recorded against the child, and the receipt is issued with it.":
    "Les frais sont fixés une fois par classe et par trimestre, poste par poste. Un paiement est enregistré au nom de l’élève, et le reçu est délivré dans le même geste.",
  "A payment entered by mistake is reversed with a reason, never erased. Its receipt stays, marked REVERSED, and every entry carries the name of the person who made it.":
    "Un paiement saisi par erreur est annulé avec un motif, jamais effacé. Son reçu demeure, portant la mention ANNULÉ, et chaque écriture porte le nom de la personne qui l’a saisie.",
  "The family portal shows each child’s fees for the term: what it costs, what has been paid, what is left and when it is due. Every receipt downloads as the same PDF the office prints.":
    "L’espace famille affiche les frais de chaque enfant pour le trimestre : le montant, ce qui a été payé, ce qui reste et l’échéance. Chaque reçu se télécharge sous la forme du PDF même qu’imprime l’administration.",
  "The details come straight from the pupil's record, so names and admission numbers are spelt the way the school already has them.":
    "Les informations proviennent directement du dossier de l’élève : les noms et les numéros de matricule sont donc orthographiés comme l’établissement les a déjà enregistrés.",
  "Download the card at bank card size for a card printer or a print shop, or front and back side by side on A4 with cut marks, for an ordinary printer, scissors and a laminating pouch. The card colour can be set to match the school's uniform.":
    "Téléchargez la carte au format carte bancaire pour une imprimante à cartes ou un imprimeur, ou recto et verso côte à côte sur A4 avec repères de coupe, pour une imprimante ordinaire, des ciseaux et une pochette de plastification. La couleur de la carte peut être réglée pour s’accorder à l’uniforme de l’établissement.",
  "The photo is read on the office computer and drawn straight into the PDF. It is never uploaded or stored, so the school keeps full control of pupils' pictures and nothing is left behind once the card is downloaded.":
    "La photo est lue sur l’ordinateur de l’administration et dessinée directement dans le PDF. Elle n’est jamais envoyée ni stockée : l’établissement garde la pleine maîtrise des photographies de ses élèves et rien ne subsiste une fois la carte téléchargée.",
  "Every child in the household behind one login. A parent, a guardian and the child can share it, because that is how a household actually works.":
    "Tous les enfants du foyer derrière un seul identifiant. Un parent, un tuteur et l’enfant peuvent le partager, parce que c’est ainsi qu’un foyer fonctionne réellement.",
  "The school creates every account, so nobody signs themselves up as somebody’s parent. The office can reset one in seconds.":
    "L’établissement crée chaque compte : personne ne s’inscrit donc de lui-même comme parent d’un enfant. L’administration peut en réinitialiser un en quelques secondes.",
  "Anything a teacher submits, an administrator approves.":
    "Tout ce qu’un enseignant soumet, un administrateur l’approuve.",
  "An hour to notice a mistake and pull it back.":
    "Une heure pour repérer une erreur et la retirer.",
  "A whole term’s plan, shared across a subject.":
    "Le plan de tout un trimestre, partagé au sein d’une matière.",
  "Seventeen class levels, from nursery to senior secondary.":
    "Dix-sept niveaux, de la maternelle à la terminale.",
  "On Android, iPhone and laptop, straight from the browser.":
    "Sur Android, iPhone et ordinateur portable, directement depuis le navigateur.",
  "Screens open from the phone when the signal drops.":
    "Les écrans s’ouvrent depuis le téléphone quand le signal faiblit.",
  "Shorter, when the sheet has already been checked.":
    "Plus court, lorsque la feuille a déjà été vérifiée.",
  "Prices are per pupil, per term, in naira. A term is billed on the roll at the start of it — a child admitted mid-term is not charged until the next one, and a child who leaves is not refunded. Invoices go out in the first week of the term.":
    "Les tarifs s’entendent par élève, par trimestre, en nairas. Un trimestre est facturé sur l’effectif en début de période : un élève inscrit en cours de trimestre n’est facturé qu’au suivant, et un élève qui part n’est pas remboursé. Les factures sont émises la première semaine du trimestre.",

  /* ------------------------------------------------------ section heads */
  "What the teacher does": "Ce que fait l’enseignant",
  "What the office gets": "Ce que reçoit l’administration",
  "What the office keeps": "Ce que conserve l’administration",
  "What the parent receives": "Ce que reçoit le parent",
  "What the parent sees": "Ce que voit le parent",
  "What a family sees": "Ce que voit une famille",
  "What is on the card": "Ce qui figure sur la carte",
  "How a pupil sits it": "Comment un élève la passe",
  "The first draft, written for the teacher": "Le premier jet, rédigé pour l’enseignant",
  "The format a head teacher signs": "Le format que signe un chef d’établissement",
  "The teacher stays in charge": "L’enseignant garde la main",
  "The bill cannot surprise anybody": "La facture ne peut surprendre personne",
  "The bursar’s desk": "Le bureau de l’économe",
  "It counts what actually happened": "Elle compte ce qui s’est réellement passé",
  "It cannot teach past the syllabus": "Elle ne peut pas déborder du programme",
  "Marked in the room, not copied up later":
    "Corrigé sur place, et non recopié plus tard",
  "Marked the moment it is submitted": "Corrigé dès la validation",
  "Built so nobody can cheat the door": "Conçu pour que personne ne force la porte",
  "Two files, never one": "Deux fichiers, jamais un seul",
  "Set from a topic, or across the term": "Composé à partir d’un thème, ou sur tout le trimestre",
  "Inside your scheme of work": "Dans votre progression",
  "Print it any way the school likes": "Imprimez-la comme l’établissement le souhaite",
  "Private by design": "Confidentiel par conception",
  "Nothing is ever deleted": "Rien n’est jamais supprimé",
  "Record locks": "Verrouillage des dossiers",
  Broadsheets: "Relevés de classe",
  "Credits you control": "Des crédits que vous maîtrisez",
  "Your own crest": "Votre propre écusson",
  "Installs like an app": "S’installe comme une application",
  "Toddler to SS 3": "De la petite section à la terminale",
  "Three ways to start": "Trois façons de commencer",
  "Send it out now": "L’envoyer maintenant",
  "with the head": "avec la direction",
  "sent back": "renvoyé",

  /* ----------------------------------------------- about, mission, etc */
  Mission: "Mission",
  Vision: "Vision",
  Values: "Valeurs",
  "To empower schools with technology that makes education simple, efficient and accessible.":
    "Donner aux établissements les moyens d’une technologie qui rend l’éducation simple, efficace et accessible.",
  "A future where every school in Africa runs smarter and every child has a brighter tomorrow.":
    "Un avenir où chaque établissement d’Afrique fonctionne plus intelligemment et où chaque enfant a un lendemain meilleur.",
  "Simplicity, impact, accessibility, innovation and a deep commitment to education.":
    "Simplicité, impact, accessibilité, innovation et engagement profond en faveur de l’éducation.",
  "GetSchool Partner Programme": "Programme partenaires GetSchool",
  "Notes on running a school, and on the software we are building for it.":
    "Des notes sur la gestion d’un établissement et sur le logiciel que nous construisons pour elle.",
  "The five things GetSchool does: report cards, lesson notes drafted by GetSchool AI, the attendance register, question papers, and one login per household.":
    "Les cinq fonctions de GetSchool : les bulletins, les fiches de leçon rédigées par GetSchool AI, l’appel, les sujets d’examen et un identifiant par foyer.",
  "What GetSchool costs: per pupil, per term, in your own currency.":
    "Ce que coûte GetSchool : par élève, par trimestre, dans votre propre monnaie.",
  "Set your school up on GetSchool in a few minutes.":
    "Configurez votre établissement sur GetSchool en quelques minutes.",
  "See GetSchool on your own school. Half an hour, no charge, no card.":
    "Découvrez GetSchool sur votre propre établissement. Une demi-heure, sans frais, sans carte bancaire.",
  "We lose a week every term compiling the broadsheet by hand.":
    "Nous perdons une semaine chaque trimestre à compiler le relevé à la main.",

  /* ------------------------------------------------------- odds and ends */
  "Everyone in the school": "Tout l’établissement",
  "Teachers and staff": "Enseignants et personnel",
  "Parents and guardians": "Parents et tuteurs",
  "Toddler / crèche": "Tout-petits / crèche",
  Nursery: "Maternelle",
  "Junior secondary": "Collège",
  "Senior secondary": "Lycée",
  "Port Harcourt": "Port Harcourt",
  "Search states": "Rechercher un État",
  "90 days": "90 jours",
  "Hold for 30 minutes": "Retenir 30 minutes",
  "Hold for 1 hour": "Retenir 1 heure",
  "No hold. Families can open it immediately.":
    "Aucune retenue. Les familles peuvent l’ouvrir immédiatement.",
  "Open now": "Ouvert maintenant",
  "Not open yet": "Pas encore ouvert",
  "Time over": "Temps écoulé",
  "Time ran out": "Le temps est écoulé",
  "Past due": "En retard",
  Contacted: "Contacté",
  Trial: "Essai",
  Trialling: "En essai",
  Writing: "Rédaction",
  "Needs work": "À retravailler",
  Important: "Important",
  Urgent: "Urgent",
  Normal: "Normal",
  Quiet: "Calme",
  Professional: "Professionnel",
  "Very Good": "Très bien",
  New: "Nouveau",
  Event: "Événement",
  Instagram: "Instagram",
  LinkedIn: "LinkedIn",
  TikTok: "TikTok",
  "X (Twitter)": "X (Twitter)",
  "Unknown model (priced as Sonnet)": "Modèle inconnu (tarifé comme Sonnet)",


  /* ------------------------------------------- how a credit is counted */
  "A class note is one. A test paper is another. The short draft of \u201cwhat will you cover\u201d is a third. A regeneration is one more — the teacher got a second draft and it was paid for. Length makes no difference: a two-page note and a ten-page one both cost exactly one.":
    "Une fiche de leçon en vaut un. Un sujet d’examen en vaut un autre. Le court brouillon de « ce que vous allez traiter » en vaut un troisième. Une nouvelle génération en vaut un de plus — l’enseignant a obtenu un second brouillon et il a été facturé. La longueur ne change rien : une fiche de deux pages et une de dix coûtent exactement un crédit chacune.",
  "The cap that matters most, because it is the one that stops a single account — or a stolen token — running up a bill overnight. The count turns over at 1am Nigerian time, since the day is kept in UTC. A teacher who needs a twenty-first draft in one day is not being throttled by their school's balance; they have hit the platform's own rail.":
    "Le plafond le plus important, car c’est lui qui empêche un compte unique — ou un jeton dérobé — de faire grimper la facture en une nuit. Le compteur est remis à zéro à 1 h, heure du Nigeria, la journée étant tenue en UTC. Un enseignant qui a besoin d’une vingt et unième rédaction dans la journée n’est pas limité par le solde de son établissement : il a atteint la limite propre à la plateforme.",
  "The backstop for a whole school, regardless of how many credits you have granted it. Topping a school up past this does nothing until the next month.":
    "Le garde-fou pour tout un établissement, quel que soit le nombre de crédits que vous lui avez accordés. Recharger un établissement au-delà n’a aucun effet avant le mois suivant.",
  "What you grant on the school record, decremented inside the same transaction that authorises the call — so the number an administrator sees is the real remaining allowance, not an estimate counted up afterwards. A school with no balance set at all is unmetered rather than blocked.":
    "Ce que vous accordez sur la fiche de l’établissement, décompté au sein de la transaction même qui autorise l’appel — le chiffre que voit un administrateur est donc le quota réellement restant, et non une estimation calculée après coup. Un établissement sans solde défini n’est pas bloqué : il est simplement non compté.",

  /* ------------------------------------------------------------------ CRM */
  /* The field staff's school visits. Glossary: établissement for a prospect
     school, personnel de terrain for the staff who visit them, entrée for one
     line of the trail. */
  "Back to the CRM": "Retour au CRM",
  "Pick a person and a month to see exactly what they did: every school, every visit, every naira of trip money.":
    "Choisissez une personne et un mois pour voir exactement ce qu’elle a fait : chaque établissement, chaque visite, chaque naira de frais de déplacement.",
  "Every school you visit, in one place. After each visit, tap Log a visit. Been there before? Open the school and add to it.":
    "Tous les établissements que vous visitez, au même endroit. Après chaque visite, appuyez sur Enregistrer une visite. Déjà venu ? Ouvrez l’établissement et ajoutez-y une entrée.",
  Month: "Mois",
  " (this month)": " (ce mois-ci)",
  "The month before": "Le mois précédent",
  "The month after": "Le mois suivant",
  "(me)": "(moi)",
  "(note)": "(note)",
  "My schools": "Mes établissements",
  Visits: "Visites",
  Entries: "Entrées",
  "Last entry": "Dernière entrée",
  "{n} entries": "{n} entrées",
  "{n} entries · added {day}": "{n} entrées · ajouté le {day}",
  never: "jamais",
  due: "à faire",
  "Visits · {month}": "Visites · {month}",
  "Schools seen · {month}": "Établissements vus · {month}",
  "Trip expenses · {month}": "Frais de déplacement · {month}",
  "none in {month}": "aucune en {month}",
  "No visits in {month}": "Aucune visite en {month}",
  "of {n} schools": "sur {n} établissements",
  "none overdue": "aucune en retard",
  "today or overdue": "aujourd’hui ou en retard",
  "claimed ₦{amount}": "demandé : {amount} ₦",
  "open a school to adjust": "ouvrez un établissement pour ajuster",
  "what you have claimed": "ce que vous avez demandé",
  "Search school, area or contact": "Rechercher un établissement, une zone ou un contact",
  "Search school, area, contact or staff":
    "Rechercher un établissement, une zone, un contact ou un membre du personnel",
  "Nothing matches that search": "Rien ne correspond à cette recherche",
  "No schools match": "Aucun établissement ne correspond",
  "Schools appear here once field staff log a visit.":
    "Les établissements apparaissent ici dès qu’un membre du personnel de terrain enregistre une visite.",
  "Visits appear here as field staff log them. Try another month.":
    "Les visites apparaissent ici au fur et à mesure. Essayez un autre mois.",
  "Tap Log a visit after each school you see.":
    "Appuyez sur Enregistrer une visite après chaque établissement visité.",
  "Tap Log a visit to add the first school you have been to.":
    "Appuyez sur Enregistrer une visite pour ajouter le premier établissement visité.",
  " — the database is still building its index for this view. Try again in a few minutes.":
    " — la base de données construit encore son index pour cette vue. Réessayez dans quelques minutes.",

  /* One school, as its own page. */
  "Fetching the school": "Chargement de l’établissement",
  "Could not open this school": "Impossible d’ouvrir cet établissement",
  "That school is not here": "Cet établissement est introuvable",
  "It may have been deleted, or it belongs to someone else.":
    "Il a peut-être été supprimé, ou il appartient à quelqu’un d’autre.",
  "Field staff: {name}": "Personnel de terrain : {name}",
  "about {n} pupils": "environ {n} élèves",
  "Trips on this school so far: ₦{amount}":
    "Déplacements vers cet établissement à ce jour : {amount} ₦",
  "Add visit or note": "Ajouter une visite ou une note",
  "Add a note": "Ajouter une note",
  "New visit or note": "Nouvelle visite ou note",
  "Added to {name}.": "Ajouté à {name}.",
  "Delete this school": "Supprimer cet établissement",
  "Delete {name}?": "Supprimer {name} ?",
  "The school and every visit and note on it are removed for good.":
    "L’établissement et toutes ses visites et notes sont supprimés définitivement.",
  "{name} and its entries are gone.": "{name} et ses entrées ont été supprimés.",
  "Nothing logged yet": "Rien d’enregistré pour l’instant",
  "Add the first visit and it appears here.":
    "Ajoutez la première visite et elle apparaîtra ici.",
  "Entries appear here as they are logged.":
    "Les entrées apparaissent ici au fur et à mesure.",

  /* What a slow load is called while it is waiting. ("This school" is already
     in this file, higher up — it is the same sentence for the same reason.) */
  "The history": "L’historique",
  "The schools": "Les établissements",
  "The visits": "Les visites",
  "The field staff": "Le personnel de terrain",

  /* --------------------------------------------- where a school is, and filters */
  /* ("Country" is already in this file, higher up.) */
  "Choose\u2026": "Choisir\u2026",
  "State or region": "État ou région",
  "We do not have a list for this country yet — type it as it is written officially.":
    "Nous n\u2019avons pas encore de liste pour ce pays — saisissez-le tel qu\u2019il s\u2019écrit officiellement.",
  "Area or town": "Zone ou ville",
  "Street address": "Adresse",
  Where: "Lieu",
  "not set": "non renseigné",
  "not counted": "non compté",
  "Every country": "Tous les pays",
  "Every status": "Tous les statuts",
  "Clear a filter to see the rest.": "Retirez un filtre pour voir le reste.",
  "Of all schools": "Sur l\u2019ensemble des établissements",
  "{n} schools": "{n} établissements",
  "{n} suspended": "{n} suspendus",
  "{shown} of {total}": "{shown} sur {total}",

  /* ------------------------------------------- the year-and-month picker */
  "Choose a month": "Choisir un mois",
  Now: "Actuel",
  "The year before": "L\u2019année précédente",
  "The year after": "L\u2019année suivante",
  "All of {year}": "Toute l\u2019année {year}",
  "seen · {month}": "vus · {month}",
  "Trip money": "Frais de déplacement",
  "due or overdue": "à faire ou en retard",
  "all clear": "rien en attente",

};

export default frPortal;
