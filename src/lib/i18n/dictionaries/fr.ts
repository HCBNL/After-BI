/**
 * Français — l'édition française de GetSchool.
 *
 * HOW TO READ AND ADD TO THIS FILE
 *
 * The key on the left is the exact English sentence as it is written at the
 * call site. The value on the right is the French. A sentence with no entry
 * here renders in English, which is the property that let French be added
 * screen by screen without a broken page in between — so an incomplete file
 * is a normal state, not a fault.
 *
 * `{braces}` are substitution slots. They must survive translation exactly as
 * spelled, and they may be reordered freely: French word order is not
 * English word order, and that is the whole point of naming them.
 *
 * TYPOGRAPHY
 *
 * French puts a space before `? ! : ;` and inside `« »`. It must be a
 * non-breaking space (U+00A0), written here as a literal character, or the
 * line can wrap and leave the question mark stranded at the start of the next
 * line. The quotation marks used are the French ones, « with a space inside ».
 *
 * REGISTER
 *
 * Vouvoiement throughout, including in the app: the reader is a proprietor,
 * a head teacher or a parent, and tutoyer would be wrong in every one of
 * those rooms. "Vous" rather than the imperative where there is a choice.
 *
 * WORDS HELD STEADY ACROSS THE WHOLE PRODUCT
 *
 *   pupil            → élève              (never "étudiant", which is tertiary)
 *   school           → établissement / école
 *   report card      → bulletin
 *   lesson note      → fiche de leçon
 *   scheme of work   → progression
 *   register         → appel (the act) / registre (the record)
 *   term             → trimestre
 *   marks, scores    → notes
 *   broadsheet       → relevé de notes
 *   head teacher     → chef d'établissement
 *   proprietor       → promoteur / promotrice
 *   question paper   → sujet d'examen
 *   walkthrough      → démonstration
 *
 * Product names are not translated: GetSchool, GetSchool AI, WhatsApp.
 * Neither are place names, which fall back to English by having no entry.
 */

import type { Dictionary } from '../translate';
import frPortal from './fr-portal';

/*
 * The portal's French is spread in first, so anything written out below
 * wins over it. The two files overlap on a handful of common words — Save,
 * Cancel, Back — and where the public site has already settled on a
 * rendering, that one is the house version.
 */
const fr: Dictionary = {
  ...frPortal,

  /* ------------------------------------------------- navigation and chrome */
  Home: 'Accueil',
  About: 'À propos',
  Features: 'Fonctionnalités',
  Pricing: 'Tarifs',
  Partners: 'Partenaires',
  Blog: 'Blog',
  Company: 'Entreprise',
  Menu: 'Menu',
  Close: 'Fermer',
  'Close menu': 'Fermer le menu',
  'Open the menu': 'Ouvrir le menu',
  Main: 'Navigation principale',
  Breadcrumb: "Fil d'Ariane",
  'Log in': 'Connexion',
  'Sign in': 'Se connecter',
  'Sign out': 'Se déconnecter',
  'Get started': 'Commencer',
  'Go back': 'Retour',
  Back: 'Retour',
  'Back to the top': 'Revenir en haut',
  Profile: 'Profil',
  'Your profile': 'Votre profil',
  'Profile & appearance': 'Profil et apparence',
  Appearance: 'Apparence',
  'Home screen': "Écran d'accueil",
  Search: 'Rechercher',
  'Search the menu': 'Rechercher dans le menu',
  Soon: 'Bientôt',
  Premium: 'Premium',
  Help: 'Aide',
  'Get help': 'Obtenir de l’aide',
  'Email us': 'Nous écrire',
  'GetSchool home': 'Accueil GetSchool',
  'Back to the GetSchool home page': 'Retour à l’accueil GetSchool',
  'Platform home': 'Accueil de la plateforme',
  'Platform owner': 'Propriétaire de la plateforme',
  'Staff, GetSchool': 'Équipe GetSchool',
  'Partner programme': 'Programme de partenariat',
  'Book a demo': 'Réserver une démonstration',
  'Book a walkthrough': 'Réserver une démonstration',
  'Create your school': 'Créer votre établissement',
  'GetSchool on social media': 'GetSchool sur les réseaux sociaux',

  /* ------------------------------------------------------- the front page */
  /*
   * The front page's own title and meta description.
   *
   * The French edition is a separate document in Google's index with its own
   * title and snippet, so leaving these in English would hand a French
   * searcher an English result for a page that is not.
   */
  'Official GetSchool App': 'GetSchool — l’application officielle',
  'The operating system for African schools. One platform for academics, administration, communication and growth.':
    'Le système d’exploitation des établissements africains. Une seule plateforme pour la pédagogie, l’administration, la communication et la croissance.',

  'GetSchool — school management software for African schools, from nursery to senior secondary':
    "GetSchool — le logiciel de gestion scolaire des établissements africains, de la maternelle au lycée",
  'The operating system for African schools.': "Le système d'exploitation des établissements africains.",
  'The operating system for African schools': "Le système d'exploitation des établissements africains",
  'One platform for academics, administration, communication and growth.':
    'Une seule plateforme pour la pédagogie, l’administration, la communication et la croissance.',
  'Popular features': 'Fonctionnalités populaires',
  'All features': 'Toutes les fonctionnalités',
  'Latest updates': 'Dernières actualités',
  'All articles': 'Tous les articles',
  'Your term, in four steps': 'Votre trimestre, en quatre étapes',
  'Already on GetSchool?': 'Déjà sur GetSchool ?',
  'Results, registers and lesson notes are in your school’s portal.':
    'Les résultats, les appels et les fiches de leçon sont dans le portail de votre établissement.',
  'Install the app': 'Installer l’application',
  'Can’t sign in?': 'Connexion impossible ?',
  'Frequently asked questions': 'Questions fréquentes',
  'Something not answered here?': 'Une question sans réponse ici ?',
  'Ask us on a walkthrough': 'Posez-la lors d’une démonstration',
  'Be part of the change': 'Participez au changement',
  'Let’s build smarter schools.': 'Construisons des établissements plus intelligents.',

  /* The four moves of a term (TERM_STEPS). */
  'Set up once': 'Configurez une fois',
  'Classes, subjects, staff and pupils go in at the start. Nothing is typed twice.':
    'Les classes, les matières, le personnel et les élèves sont saisis au départ. Rien n’est saisi deux fois.',
  'Mark and register': 'Notez et faites l’appel',
  'Teachers enter scores and take the register on their phones, between periods.':
    'Les enseignants saisissent les notes et font l’appel sur leur téléphone, entre deux cours.',
  'Compile the term': 'Compilez le trimestre',
  'GetSchool adds up the marks, ranks the class and builds every report card.':
    'GetSchool additionne les notes, classe les élèves et établit chaque bulletin.',
  'Publish to families': 'Publiez aux familles',
  'Results reach every household in the portal, the same afternoon.':
    'Les résultats arrivent dans le portail de chaque famille, le jour même.',

  /* ------------------------------------------------ the features, by name */
  'GetSchool AI': 'GetSchool AI',
  'Report cards': 'Bulletins',
  'Lesson notes': 'Fiches de leçon',
  Attendance: 'Assiduité',
  'Question papers': 'Sujets d’examen',
  'Parent portal': 'Portail des parents',
  'CBT exams': 'Examens sur ordinateur',
  'ID cards': 'Cartes d’identité scolaire',
  'School fees': 'Frais de scolarité',
  'Fees & Bursary': 'Frais et bourses',
  'Works offline': 'Fonctionne hors connexion',
  'And everything around them': 'Et tout ce qui les entoure',
  'More features': 'Plus de fonctionnalités',
  'Common questions': 'Questions fréquentes',
  'What GetSchool does': 'Ce que fait GetSchool',
  'Everything your school runs on': 'Tout ce qui fait tourner votre établissement',
  'What GetSchool does for a school: GetSchool AI, CBT exams, school fees and receipts, report cards, lesson notes, the attendance register, question papers and one parent login.':
    'Ce que GetSchool fait pour un établissement : GetSchool AI, les examens sur ordinateur, les frais de scolarité et les reçus, les bulletins, les fiches de leçon, le registre d’appel, les sujets d’examen et un seul compte par famille.',

  /* The one-line blurbs on the shelf (FEATURE_BLURBS). */
  'Lesson notes, schemes of work and question papers, drafted in about a minute.':
    'Fiches de leçon, progressions et sujets d’examen, rédigés en une minute environ.',
  'Marks in once. Positions, averages and every card, done for you.':
    'Les notes une seule fois. Rangs, moyennes et bulletins : tout est fait pour vous.',
  'A lesson note from a topic, drafted by GetSchool AI in about a minute.':
    'Une fiche de leçon à partir d’un thème, rédigée par GetSchool AI en une minute environ.',
  'One tap per child. The term total lands on the report card.':
    'Une touche par élève. Le total du trimestre arrive sur le bulletin.',
  'Papers built from your subject’s own question bank, ready to print.':
    'Des sujets construits depuis la banque de questions de votre matière, prêts à imprimer.',
  'One login for the whole family. No scratch card to buy.':
    'Un seul compte pour toute la famille. Aucune carte à gratter à acheter.',
  'Objective tests on any phone or computer, marked the moment they are submitted.':
    'Des QCM sur n’importe quel téléphone ou ordinateur, corrigés dès la remise.',
  'Student ID cards with photo and signature, ready to print and laminate.':
    'Des cartes d’élève avec photo et signature, prêtes à imprimer et à plastifier.',
  'Fees, payments and numbered receipts. Parents see the balance on their phone.':
    'Frais, paiements et reçus numérotés. Les parents voient le solde sur leur téléphone.',
  'Installs to a phone and keeps working when the signal drops.':
    'S’installe sur un téléphone et continue de fonctionner quand le réseau faiblit.',

  /* The longer descriptions, used in search results and on the index. */
  'GetSchool AI drafts lesson notes, schemes of work and question papers for your subject and class in about a minute. The teacher edits, the office approves.':
    'GetSchool AI rédige les fiches de leçon, les progressions et les sujets d’examen de votre matière et de votre classe en une minute environ. L’enseignant corrige, l’administration approuve.',
  'Teachers enter marks once. GetSchool computes the broadsheet, subject positions and term average, and sends the report card to parents.':
    'Les enseignants saisissent les notes une seule fois. GetSchool calcule le relevé, les rangs par matière et la moyenne trimestrielle, puis envoie le bulletin aux parents.',
  'GetSchool AI drafts a lesson note from a topic in about a minute, inside your scheme of work, in the format a head teacher signs. The teacher edits and submits it.':
    'GetSchool AI rédige une fiche de leçon à partir d’un thème en une minute environ, dans votre progression et dans le format que signe le chef d’établissement. L’enseignant la corrige et la soumet.',
  'One tap per child at the start of the day. The term total reaches the report card by itself, counted from the registers actually taken rather than from an estimate.':
    'Une touche par élève en début de journée. Le total du trimestre arrive seul sur le bulletin, calculé à partir des appels réellement faits et non d’une estimation.',
  'Objective and theory questions drafted for a topic or across the whole scheme of work, with a marking scheme, exported as two PDFs ready to photocopy.':
    'Des questions à choix multiples et des questions de cours rédigées pour un thème ou pour toute la progression, avec le corrigé, exportées en deux PDF prêts à photocopier.',
  'Results, attendance and notices for every child in a family, in one account made by the school office. No scratch card to buy, nothing to lose before results day.':
    'Les résultats, l’assiduité et les annonces de chaque enfant d’une famille, dans un seul compte créé par l’administration. Aucune carte à gratter à acheter, rien à perdre avant la remise des résultats.',
  'Pupils sit objective tests on any phone or computer with their admission number and a PIN. Marked the moment they submit, printed in register order.':
    'Les élèves composent des QCM sur n’importe quel téléphone ou ordinateur avec leur numéro d’inscription et un code. Correction dès la remise, impression dans l’ordre du registre.',
  "Printable student ID cards with the school logo, the pupil's photo and details, and the principal's signature. Download as a PDF for any printer.":
    'Des cartes d’élève imprimables avec le logo de l’établissement, la photo et les informations de l’élève, et la signature du chef d’établissement. Téléchargeables en PDF pour toute imprimante.',
  'Set the fees for each class, record every payment with a numbered receipt, and let parents see what is paid and what is left from their own phone.':
    'Fixez les frais de chaque classe, enregistrez chaque paiement avec un reçu numéroté, et laissez les parents voir ce qui est payé et ce qui reste depuis leur téléphone.',

  /* ------------------------------------------------- the questions (FAQ) */
  'What is GetSchool and how does it work?': 'Qu’est-ce que GetSchool et comment cela fonctionne-t-il ?',
  'GetSchool is a school management platform powered by GetSchool AI. The office sets the school up once, adds classes, subjects, staff and pupils, and from then on teachers enter marks and take the register from their phones while the office publishes results and report cards. GetSchool AI drafts the lesson notes, schemes of work and question papers that used to take a teacher an evening. Parents get their own login for the whole household. Everything runs in a browser and installs to a phone like an app.':
    'GetSchool est une plateforme de gestion scolaire propulsée par GetSchool AI. L’administration configure l’établissement une seule fois, ajoute les classes, les matières, le personnel et les élèves ; ensuite les enseignants saisissent les notes et font l’appel depuis leur téléphone pendant que l’administration publie les résultats et les bulletins. GetSchool AI rédige les fiches de leçon, les progressions et les sujets d’examen qui prenaient une soirée entière à un enseignant. Les parents disposent d’un compte pour tout le foyer. Tout fonctionne dans un navigateur et s’installe sur un téléphone comme une application.',
  'Which levels of school does it cover?': 'Quels niveaux d’enseignement couvre-t-il ?',
  'Toddler and nursery through primary, junior secondary and senior secondary. Seventeen class levels in progression order, with the grading scale set per school, so a nursery reports on a nursery scale and a secondary school reports on a WAEC style one. Schools across Africa run it: the terms, the scale and the currency are all set by your own office.':
    'De la crèche et de la maternelle au primaire, au collège et au lycée. Dix-sept niveaux dans l’ordre, avec un barème de notation propre à chaque établissement : une maternelle évalue sur un barème de maternelle et un lycée sur un barème de type WAEC. Des établissements de toute l’Afrique l’utilisent : les trimestres, le barème et la monnaie sont réglés par votre propre administration.',
  'Do we need internet in every classroom?': 'Faut-il une connexion internet dans chaque salle de classe ?',
  'No. The app installs to the phone and screens open from a local cache, so a teacher can open a register or a score sheet on a weak connection. What needs the network is saving, and a save that fails is reported rather than silently lost.':
    'Non. L’application s’installe sur le téléphone et les écrans s’ouvrent depuis un cache local : un enseignant peut donc ouvrir un registre ou une feuille de notes avec une connexion faible. C’est l’enregistrement qui a besoin du réseau, et un enregistrement qui échoue est signalé plutôt que perdu en silence.',
  'How do parents receive results?': 'Comment les parents reçoivent-ils les résultats ?',
  'No scratch card. When a result is published, it appears in the family’s portal straight away: class, term, average, position and the full report card.':
    'Aucune carte à gratter. Dès qu’un résultat est publié, il apparaît immédiatement dans le portail de la famille : la classe, le trimestre, la moyenne, le rang et le bulletin complet.',
  'What does GetSchool AI actually do?': 'Que fait exactement GetSchool AI ?',
  'It drafts. A teacher enters a topic and it returns a lesson note, a scheme of work or a question paper for that subject and class, in the school’s own format, in about a minute. The teacher edits it and submits it, and an administrator approves it exactly as before. It writes nothing to a child’s record, it reads no marks, and it publishes nothing by itself. The office buys credits and can cap them, so it cannot run up a bill on its own.':
    'Il rédige. Un enseignant saisit un thème et reçoit une fiche de leçon, une progression ou un sujet d’examen pour cette matière et cette classe, au format de l’établissement, en une minute environ. L’enseignant le corrige et le soumet, et un administrateur l’approuve exactement comme avant. Il n’écrit rien dans le dossier d’un élève, ne lit aucune note et ne publie rien de lui-même. L’administration achète des crédits et peut les plafonner : il ne peut donc pas faire monter une facture tout seul.',
  'Who can see our school’s data?': 'Qui peut voir les données de notre établissement ?',
  'Only your school. Records are separated per school at the database level, not merely hidden by the interface, and a teacher only reaches the classes they are assigned to. Parents see their own children and nothing else. Nobody at GetSchool reads a child’s marks.':
    'Votre établissement seul. Les données sont séparées par établissement au niveau de la base de données, et pas simplement masquées par l’interface ; un enseignant n’accède qu’aux classes qui lui sont attribuées. Les parents voient leurs propres enfants et rien d’autre. Personne chez GetSchool ne lit les notes d’un élève.',
  'How do we start, and what does it cost?': 'Comment commencer, et combien cela coûte-t-il ?',
  'Create the school here and you can set it up the same day. Pricing depends on the size of the roll, so tell us what your school runs and we will come back with the figure that applies to you, in your own currency, along with a walkthrough set up on a school your size.':
    'Créez l’établissement ici et vous pourrez le configurer le jour même. Le tarif dépend de l’effectif : dites-nous ce que votre établissement accueille et nous reviendrons vers vous avec le montant qui vous concerne, dans votre propre monnaie, avec une démonstration préparée sur un établissement de votre taille.',

  /* ------------------------------------------------------------- pricing */
  'Simple pricing, per pupil, per term': 'Un tarif simple, par élève et par trimestre',
  'What GetSchool costs: per pupil, per term, in your own currency. See what your school would pay on the Starter, Standard and Premium plans.':
    'Ce que coûte GetSchool : par élève, par trimestre, dans votre propre monnaie. Voyez ce que votre établissement paierait sur les formules Starter, Standard et Premium.',
  'How many pupils?': 'Combien d’élèves ?',
  Pupils: 'Élèves',
  'per pupil, a term': 'par élève et par trimestre',
  'per school': 'par établissement',
  Verified: 'Vérifié',
  'Built for you': 'Conçu pour vous',
  'Quoted after we understand what you need.': 'Devis établi une fois vos besoins compris.',
  'Talk to us': 'Parlons-en',
  'Before you commit': 'Avant de vous engager',
  'The whole cost, including the part that only appears on the first invoice.':
    'Le coût complet, y compris la part qui n’apparaît que sur la première facture.',
  'Does the plan price include everything?': 'Le prix de la formule comprend-il tout ?',
  'The subscription price shown on this page is exclusive of the one-time onboarding fee. Every other figure — per pupil, per term — is the full running cost, with nothing added later.':
    'Le prix de l’abonnement affiché sur cette page ne comprend pas les frais de mise en service, facturés une seule fois. Tout autre montant — par élève, par trimestre — correspond au coût de fonctionnement complet, sans rien ajouté par la suite.',
  'What is the one-time onboarding fee?': 'Que sont les frais de mise en service ?',
  'A single charge payable when your school begins using GetSchool. It is equal to your plan’s per-pupil subscription fee and applies once for each pupil onboarded.':
    'Un montant unique à régler lorsque votre établissement commence à utiliser GetSchool. Il est égal à l’abonnement par élève de votre formule et s’applique une seule fois pour chaque élève enregistré.',
  'What will my first invoice look like?': 'À quoi ressemblera ma première facture ?',
  'On a plan of ₦3,000 per pupil per term, the first payment is ₦6,000 for each pupil: ₦3,000 subscription plus ₦3,000 one-time onboarding. From the following term the school pays ₦3,000 per pupil, and nothing else.':
    'Sur une formule à 3 000 ₦ par élève et par trimestre, le premier règlement est de 6 000 ₦ par élève : 3 000 ₦ d’abonnement plus 3 000 ₦ de mise en service unique. Dès le trimestre suivant, l’établissement paie 3 000 ₦ par élève, et rien d’autre.',
  'Is the onboarding fee charged again next term?': 'Les frais de mise en service sont-ils facturés de nouveau au trimestre suivant ?',
  'No. It is never repeated for a pupil who has already been onboarded. From their second term onward that pupil costs only the subscription.':
    'Non. Ils ne sont jamais répétés pour un élève déjà enregistré. Dès son deuxième trimestre, cet élève ne coûte que l’abonnement.',
  'What about a child admitted mid-year?': 'Et un enfant admis en cours d’année ?',
  'A pupil is onboarded when they join, and their onboarding fee falls on the first invoice that includes them. A child admitted mid-term is not charged until the following term begins.':
    'Un élève est enregistré à son arrivée, et ses frais de mise en service figurent sur la première facture qui le comprend. Un enfant admis en cours de trimestre n’est pas facturé avant le début du trimestre suivant.',
  'What if a pupil leaves and later returns?': 'Et si un élève part puis revient ?',
  'Their record stays with the school, so no second onboarding fee is charged when they return. Onboarding is paid once per pupil, not once per enrolment.':
    'Son dossier reste dans l’établissement : aucuns seconds frais de mise en service ne sont facturés à son retour. La mise en service se paie une fois par élève, et non une fois par inscription.',
  'How is a term billed as the roll changes?': 'Comment un trimestre est-il facturé quand l’effectif change ?',
  'A term is billed on the roll at the start of it. A child admitted mid-term is not charged until the next one, and a child who leaves is not refunded for the term in progress.':
    'Un trimestre est facturé sur l’effectif constaté à son début. Un enfant admis en cours de trimestre n’est pas facturé avant le suivant, et un enfant qui part n’est pas remboursé pour le trimestre en cours.',
  'What does it cost to try it?': 'Combien coûte un essai ?',
  'Nothing. Creating your school, setting up classes and subjects, and a walkthrough with us are all free. Billing begins when the school starts using GetSchool with real pupils.':
    'Rien. Créer votre établissement, configurer les classes et les matières, et faire une démonstration avec nous sont gratuits. La facturation commence lorsque l’établissement utilise GetSchool avec de vrais élèves.',

  /* ------------------------------------------------------------- about us */
  'About us: founded by Collins C. Nwobodo': 'À propos : fondé par Collins C. Nwobodo',
  'GetSchool was founded by Collins C. Nwobodo and is built for African schools. GETSCHOOL TECHNOLOGY LTD, RC 9844441.':
    'GetSchool a été fondé par Collins C. Nwobodo et est conçu pour les établissements africains. GETSCHOOL TECHNOLOGY LTD, RC 9844441.',
  'Better schools, brighter futures': 'De meilleurs établissements, des avenirs plus clairs',
  'Why GetSchool exists': 'Pourquoi GetSchool existe',
  'Schools manage important information across books, spreadsheets, messages and people. Teachers spend hours repeating work, while parents often wait for information that could reach them instantly.':
    'Les établissements gèrent des informations importantes éparpillées entre des cahiers, des tableurs, des messages et des personnes. Les enseignants passent des heures à refaire le même travail, pendant que les parents attendent souvent une information qui pourrait leur parvenir instantanément.',
  'GetSchool brings that work into one connected system — making everyday school operations simpler, faster and more organised.':
    'GetSchool rassemble ce travail dans un seul système connecté, et rend le fonctionnement quotidien de l’établissement plus simple, plus rapide et mieux organisé.',
  'One principle guides us: information captured once should never have to be entered twice.':
    'Un principe nous guide : une information saisie une fois ne devrait jamais avoir à l’être une seconde.',
  'Built by someone who understands schools': 'Conçu par quelqu’un qui connaît les établissements',
  'Collins C. Nwobodo, founder of GetSchool': 'Collins C. Nwobodo, fondateur de GetSchool',
  'Founder & CEO': 'Fondateur et PDG',
  'is an entrepreneur, technology builder, and operations-minded founder with a career shaped by a simple conviction: great technology should solve real problems, not simply look impressive.':
    'est un entrepreneur, un bâtisseur de technologies et un fondateur tourné vers l’opérationnel, dont la carrière est guidée par une conviction simple : une bonne technologie doit résoudre de vrais problèmes, et pas seulement faire bonne impression.',
  'Before building GetSchool, Collins worked across operations, business intelligence, and technology, developing a practical understanding of how organisations function, where processes break down, and how better systems can turn complexity into clarity.':
    'Avant de créer GetSchool, Collins a travaillé dans les opérations, la business intelligence et la technologie, acquérant une compréhension concrète du fonctionnement des organisations, des endroits où les processus se grippent, et de la façon dont de meilleurs systèmes transforment la complexité en clarté.',
  'That experience became the foundation for GetSchool — a platform built to help schools spend less time managing paperwork and repetitive processes, and more time focused on teaching, learning, and the people who make education meaningful.':
    'Cette expérience est devenue le socle de GetSchool : une plateforme conçue pour que les établissements passent moins de temps sur la paperasse et les tâches répétitives, et plus de temps sur l’enseignement, l’apprentissage et les personnes qui donnent son sens à l’éducation.',
  'His approach to building is deliberately practical. He believes the best products begin with listening, understanding the people who use them, and designing around the realities of their everyday work.':
    'Sa manière de construire est délibérément pratique. Il est convaincu que les meilleurs produits commencent par l’écoute, par la compréhension de ceux qui les utilisent, et par une conception ancrée dans la réalité de leur travail quotidien.',
  'Today, Collins continues to build at the intersection of technology, education, operations, and artificial intelligence, with a broader ambition to create products that make important work simpler, smarter, and more human.':
    'Aujourd’hui, Collins continue de bâtir au croisement de la technologie, de l’éducation, des opérations et de l’intelligence artificielle, avec l’ambition plus large de créer des produits qui rendent le travail important plus simple, plus intelligent et plus humain.',
  'The company': 'L’entreprise',
  'Registered as': 'Dénomination',
  'RC number': 'Numéro RC',
  Serving: 'Au service de',
  'Schools across Africa': 'Établissements de toute l’Afrique',
  Email: 'E-mail',

  /* ---------------------------------------------------------- the partners */
  'Partner Programme: GetSchool referral scheme for educators':
    'Programme de partenariat : le parrainage GetSchool pour les acteurs de l’éducation',
  'Introduce a school. Earn a cash reward': 'Présentez un établissement. Recevez une prime',
  'Introduce a school.': 'Présentez un établissement.',
  Earn: 'Recevez',
  'Become a partner': 'Devenir partenaire',
  'How the network works': 'Comment fonctionne le réseau',
  'Cash for every school that subscribes': 'Une prime pour chaque établissement qui s’abonne',
  'No cap': 'Sans plafond',
  'Introduce as many schools as you can': 'Présentez autant d’établissements que vous le pouvez',
  '{n} days': '{n} jours',
  'Working days from the school’s payment to yours':
    'Jours ouvrés entre le paiement de l’établissement et le vôtre',
  'Pupils for a school to qualify': 'Élèves requis pour qu’un établissement soit éligible',
  'How it works': 'Comment ça marche',
  'Four steps, and only one is work': 'Quatre étapes, dont une seule est du travail',
  Join: 'Inscrivez-vous',
  'Tell us you are in. We register you as a GetSchool partner.':
    'Dites-nous que vous êtes partant. Nous vous enregistrons comme partenaire GetSchool.',
  Introduce: 'Présentez',
  'Connect us with a school owner or principal and tell us the school’s name.':
    'Mettez-nous en relation avec un promoteur ou un chef d’établissement et donnez-nous le nom de l’établissement.',
  'We take it from there': 'Nous prenons le relais',
  'We demonstrate, answer questions, set the school up and train its staff.':
    'Nous faisons la démonstration, répondons aux questions, configurons l’établissement et formons son personnel.',
  'Get paid': 'Vous êtes payé',
  'When the school pays its first invoice, your {reward} is paid to you.':
    'Dès que l’établissement règle sa première facture, vos {reward} vous sont versés.',
  'The referral network': 'Le réseau de parrainage',
  'Four ways in. One reward': 'Quatre façons d’entrer. Une seule prime',
  'Refer a school, it subscribes, you get paid. Pick the way that fits you.':
    'Vous parrainez un établissement, il s’abonne, vous êtes payé. Choisissez la voie qui vous convient.',
  Partner: 'Partenaire',
  School: 'Établissement',
  'Your reward': 'Votre prime',
  'Join →': 'Rejoindre →',
  'From the staff room': 'Depuis la salle des professeurs',
  'What teachers are saying': 'Ce que disent les enseignants',
  Testimonies: 'Témoignages',
  'Partners, in their own words': 'Les partenaires, dans leurs propres mots',
  'Partner stories': 'Histoires de partenaires',
  'The blog →': 'Le blog →',
  'The small print, plainly': 'Les conditions, clairement',
  'Six quick answers. We call you within two working days.':
    'Six réponses rapides. Nous vous appelons sous deux jours ouvrés.',
  'Which way are you joining?': 'Par quelle voie nous rejoignez-vous ?',
  'Not sure yet': 'Je ne sais pas encore',
  'What is your name?': 'Quel est votre nom ?',
  'Full name': 'Nom complet',
  'Organisation or page (optional)': 'Organisation ou page (facultatif)',
  'Your email address?': 'Votre adresse e-mail ?',
  'Phone or WhatsApp number?': 'Numéro de téléphone ou WhatsApp ?',
  'How do you reach schools?': 'Comment touchez-vous les établissements ?',
  'Social media': 'Réseaux sociaux',
  'Teachers I train': 'Les enseignants que je forme',
  'Association members': 'Les membres d’une association',
  'Schools I supply': 'Les établissements que je fournis',
  Other: 'Autre',
  'Anything to add?': 'Quelque chose à ajouter ?',
  'Optional: schools in mind, your city…': 'Facultatif : établissements envisagés, votre ville…',
  Press: 'Appuyez sur',
  'Step {n} of {total}': 'Étape {n} sur {total}',
  'Tell us your name.': 'Indiquez-nous votre nom.',
  'That email does not look right.': 'Cette adresse e-mail semble incorrecte.',
  'That number does not look right.': 'Ce numéro semble incorrect.',
  'That did not send. Please try again, or write to {email}.':
    'L’envoi a échoué. Réessayez, ou écrivez à {email}.',
  'That did not send. Please write to {email}.': 'L’envoi a échoué. Écrivez-nous à {email}.',
  'Thank you': 'Merci',
  'Thank you, {name}': 'Merci, {name}',
  'Your application is in. Expect a call on {phone} within two working days.':
    'Votre candidature est enregistrée. Attendez un appel au {phone} sous deux jours ouvrés.',

  /* The partner terms. */
  'How much is the referral reward?': 'À combien s’élève la prime de parrainage ?',
  'GetSchool pays the partner {reward} for each qualifying school the partner introduces. The amount is the same for every partner.':
    'GetSchool verse {reward} au partenaire pour chaque établissement éligible qu’il présente. Le montant est le même pour tous les partenaires.',
  'Which schools qualify?': 'Quels établissements sont éligibles ?',
  'A school with at least {n} enrolled pupils on GetSchool that is new to GetSchool: not already a customer or in discussion with us when introduced.':
    'Un établissement comptant au moins {n} élèves inscrits sur GetSchool et nouveau chez GetSchool : ni déjà client, ni déjà en discussion avec nous au moment de la présentation.',
  'When am I paid?': 'Quand suis-je payé ?',
  'After the school has completed onboarding and paid its first invoice in full, within {n} working days of that payment, by bank transfer to an account in your name.':
    'Une fois l’établissement mis en service et sa première facture intégralement réglée, dans les {n} jours ouvrés suivant ce paiement, par virement sur un compte à votre nom.',
  'What if two partners introduce the same school?': 'Et si deux partenaires présentent le même établissement ?',
  'Tell us the school’s name before its first demonstration. The first partner registered for a school receives the reward.':
    'Donnez-nous le nom de l’établissement avant sa première démonstration. Le premier partenaire enregistré pour un établissement reçoit la prime.',
  'Do renewals earn again?': 'Les renouvellements rapportent-ils de nouveau ?',
  'One reward per school. Renewals, later terms and additional campuses do not earn a further reward unless agreed in writing.':
    'Une prime par établissement. Les renouvellements, les trimestres suivants et les campus supplémentaires ne donnent pas droit à une prime supplémentaire, sauf accord écrit.',
  'What can I say about GetSchool?': 'Que puis-je dire au sujet de GetSchool ?',
  'Describe it honestly, but do not promise prices, discounts or features beyond what GetSchool publishes, or present yourself as GetSchool staff.':
    'Décrivez-le honnêtement, mais ne promettez ni prix, ni remises, ni fonctionnalités au-delà de ce que GetSchool publie, et ne vous présentez pas comme un membre du personnel de GetSchool.',
  'What about refunds and tax?': 'Qu’en est-il des remboursements et des impôts ?',
  'If a school’s payment is reversed or refunded within 30 days, that reward is not due. Partners handle their own tax; we deduct withholding tax where the law requires it.':
    'Si le paiement d’un établissement est annulé ou remboursé dans les 30 jours, la prime n’est pas due. Chaque partenaire gère sa propre fiscalité ; nous prélevons la retenue à la source là où la loi l’exige.',

  /* ----------------------------------------------------------- the blog */
  'The GetSchool blog': 'Le blog GetSchool',
  'The blog': 'Le blog',
  'Notes on running a school: terms, results, report cards, registers and parents, from the people building GetSchool.':
    'Des notes sur la vie d’un établissement : trimestres, résultats, bulletins, registres et parents, par ceux qui construisent GetSchool.',
  'Notes on running a school in Africa, and on the software we are building for it.':
    'Des notes sur la vie d’un établissement en Afrique, et sur le logiciel que nous construisons pour elle.',
  'Read the article': 'Lire l’article',
  Categories: 'Catégories',
  All: 'Tout',
  Latest: 'Les plus récents',
  'Search the blog': 'Rechercher dans le blog',
  'Fetching the articles': 'Chargement des articles',
  'Fetching the article': 'Chargement de l’article',
  'Nothing has been published yet. Check back soon.': 'Rien n’a encore été publié. Revenez bientôt.',
  'Nothing matches that. Try another word, or': 'Aucun résultat. Essayez un autre mot, ou',
  'clear the filters': 'effacez les filtres',
  'Get new articles by email': 'Recevoir les nouveaux articles par e-mail',
  'A note when we publish something. No more than that.':
    'Un message quand nous publions quelque chose. Rien de plus.',
  'Your email': 'Votre e-mail',
  'Your email address': 'Votre adresse e-mail',
  Subscribe: 'S’abonner',
  'You are on the list. We will write when there is something to read.':
    'Vous êtes inscrit. Nous vous écrirons dès qu’il y aura quelque chose à lire.',
  'That did not send. Try again in a moment.': 'L’envoi a échoué. Réessayez dans un instant.',
  'Read in dark mode': 'Lire en mode sombre',
  'Read in light mode': 'Lire en mode clair',
  'Dark mode': 'Mode sombre',
  'Light mode': 'Mode clair',
  'Article not found': 'Article introuvable',
  'That article is not on the GetSchool blog.': 'Cet article ne figure pas sur le blog GetSchool.',
  'That article is not here': 'Cet article n’est pas ici',
  'It may have been taken down, or the link has a typing mistake in it.':
    'Il a peut-être été retiré, ou le lien comporte une faute de frappe.',
  'In pictures': 'En images',
  Watch: 'Regarder',
  'Share this article': 'Partager cet article',
  'Back to the blog': 'Retour au blog',
  'Get updates by email': 'Recevoir les actualités par e-mail',
  'Follow us': 'Nous suivre',
  'Related articles': 'Articles liés',

  /* --------------------------------------------------- booking a demo */
  'Book a demo of {brand}': 'Réserver une démonstration de {brand}',
  "See GetSchool on your own school's data. Half an hour, no charge, no card.":
    'Voyez GetSchool sur les données de votre propre établissement. Une demi-heure, sans frais et sans carte bancaire.',
  'Half an hour, on a call, with your own school in front of you.':
    'Une demi-heure, en visioconférence, avec votre propre établissement sous les yeux.',
  'Book a walkthrough of GetSchool': 'Réserver une démonstration de GetSchool',
  '60 minutes': '60 minutes',
  Online: 'En ligne',
  'West Africa Time': 'Heure d’Afrique de l’Ouest',
  'Pick a date and a time': 'Choisissez une date et une heure',
  'Previous month': 'Mois précédent',
  'Next month': 'Mois suivant',
  'Pick a day to see the hours we have open.': 'Choisissez un jour pour voir nos créneaux libres.',
  'Change the time': 'Changer l’horaire',
  'Who should we expect?': 'Qui devons-nous attendre ?',
  'Four things, and the hour is held for you.': 'Quatre informations, et le créneau vous est réservé.',
  'School name': 'Nom de l’établissement',
  'Email address': 'Adresse e-mail',
  'Phone or WhatsApp': 'Téléphone ou WhatsApp',
  'Phone number': 'Numéro de téléphone',
  'Anything you want us to cover? Optional.': 'Un point à aborder en particulier ? Facultatif.',
  'Anything you want us to cover': 'Un point à aborder en particulier',
  Booking: 'Réservation',
  'Confirm the booking': 'Confirmer la réservation',
  'We will email you to confirm and send the link. Nothing is charged and nothing is installed.':
    'Nous vous enverrons un e-mail de confirmation avec le lien. Rien n’est facturé et rien n’est installé.',
  'That hour is yours': 'Ce créneau est à vous',
  '{date} at {time}, West Africa Time.': 'Le {date} à {time}, heure d’Afrique de l’Ouest.',
  'The confirmation is in your inbox, and the meeting link follows before we start.':
    'La confirmation est dans votre boîte de réception, et le lien de la réunion suivra avant le début.',
  'The hour is held. Our mail is playing up just now, so the confirmation and the meeting link will follow as soon as it is back.':
    'Le créneau est réservé. Notre messagerie rencontre un problème en ce moment : la confirmation et le lien de la réunion suivront dès son rétablissement.',
  'Need to move it? Write to': 'Besoin de le déplacer ? Écrivez à',
  Done: 'Terminé',

  /* Weekday initials on the booking calendar. */
  'Mon||weekday': 'Lun',
  'Tue||weekday': 'Mar',
  'Wed||weekday': 'Mer',
  'Thu||weekday': 'Jeu',
  'Fri||weekday': 'Ven',
  'Sat||weekday': 'Sam',
  'Sun||weekday': 'Dim',

  /* ------------------------------------------- creating a school (wizard) */
  'Create your school on GetSchool': 'Créer votre établissement sur GetSchool',
  'Set up your school on GetSchool in a few minutes. Registers, marks, report cards and parents, in one place.':
    'Configurez votre établissement sur GetSchool en quelques minutes. Registres, notes, bulletins et parents, au même endroit.',
  'Setting up takes a few minutes. Nothing is charged and no card is asked for.':
    'La configuration prend quelques minutes. Rien n’est facturé et aucune carte bancaire n’est demandée.',
  'Nothing matches that.': 'Aucun résultat.',
  'Start typing to find it.': 'Commencez à taper pour le trouver.',
  'Choose every one that applies.': 'Choisissez tout ce qui s’applique.',
  Continue: 'Continuer',
  Next: 'Suivant',
  Submit: 'Envoyer',
  'Send it': 'Envoyer',
  Sending: 'Envoi en cours',
  'Sending…': 'Envoi en cours…',
  'Is this right?': 'Est-ce correct ?',
  'Tap anything to change it. Nothing has been sent yet.':
    'Touchez n’importe quelle ligne pour la modifier. Rien n’a encore été envoyé.',
  'Not answered': 'Sans réponse',
  'We use this to set your school up and to call you back. We do not sell it, and we do not add you to a mailing list.':
    'Nous utilisons ces informations pour configurer votre établissement et vous rappeler. Nous ne les vendons pas et ne vous inscrivons à aucune liste de diffusion.',
  'Your school is on its way': 'Votre établissement est en route',
  'A confirmation is in your inbox now. Somebody from GetSchool will call the number you gave us within one working day, with pricing for a school your size and a walkthrough set up on it.':
    'Une confirmation vient d’arriver dans votre boîte de réception. Quelqu’un de chez GetSchool appellera le numéro que vous nous avez donné sous un jour ouvré, avec un tarif pour un établissement de votre taille et une démonstration préparée dessus.',
  'We have your details. Somebody from GetSchool will call the number you gave us within one working day, with pricing for a school your size and a walkthrough set up on it. Our mail is playing up this morning, so do not wait for a confirmation email.':
    'Nous avons vos coordonnées. Quelqu’un de chez GetSchool appellera le numéro que vous nous avez donné sous un jour ouvré, avec un tarif pour un établissement de votre taille et une démonstration préparée dessus. Notre messagerie rencontre un problème ce matin : n’attendez pas d’e-mail de confirmation.',
  'In a hurry? Write to': 'Pressé ? Écrivez à',

  /* The wizard's own questions (WIZARD_STEPS). */
  'Your name': 'Votre nom',
  'First, what is your name?': 'Pour commencer, quel est votre nom ?',
  'So we know who we are speaking to when we call.': 'Pour savoir à qui nous nous adressons en appelant.',
  'Your role': 'Votre fonction',
  Owner: 'Promoteur',
  Proprietress: 'Promotrice',
  'Head teacher': 'Chef d’établissement',
  Teacher: 'Enseignant',
  'ICT or support staff': 'Informatique ou personnel d’appui',
  'What is the school called?': 'Comment s’appelle l’établissement ?',
  'What type of school is it?': 'De quel type d’établissement s’agit-il ?',
  'School type': 'Type d’établissement',
  'Nursery & Primary': 'Maternelle et primaire',
  Secondary: 'Secondaire',
  'Multiple campuses': 'Plusieurs campus',
  'Multiple locations': 'Plusieurs sites',
  'Roughly how many pupils?': 'Combien d’élèves environ ?',
  'Under 100': 'Moins de 100',
  'More than 1,000': 'Plus de 1 000',
  State: 'État',
  Town: 'Ville',
  'Which town is the school in?': 'Dans quelle ville se trouve l’établissement ?',
  'What email address should we use?': 'Quelle adresse e-mail devons-nous utiliser ?',
  'This is where your confirmation goes.': 'C’est là que votre confirmation sera envoyée.',
  Phone: 'Téléphone',
  'WhatsApp is fine. We will not put you on a mailing list.':
    'WhatsApp convient. Nous ne vous inscrirons à aucune liste de diffusion.',
  'When is the best time to reach you?': 'Quel est le meilleur moment pour vous joindre ?',
  'Morning, 8am to 12pm': 'Le matin, de 8 h à 12 h',
  'Evening, 4pm to 8pm': 'Le soir, de 16 h à 20 h',
  'What are you keeping records with today?': 'Avec quoi tenez-vous vos dossiers aujourd’hui ?',
  'Paper and registers': 'Papier et registres',
  'Excel or Google Sheets': 'Excel ou Google Sheets',
  'WhatsApp and paper': 'WhatsApp et papier',
  'Several systems at once': 'Plusieurs systèmes à la fois',
  'Optional. What is not working about what you use now?':
    'Facultatif. Qu’est-ce qui ne fonctionne pas avec ce que vous utilisez aujourd’hui ?',
  'When would you like to start?': 'Quand souhaitez-vous commencer ?',
  Starting: 'Démarrage',
  'This week': 'Cette semaine',
  'This term': 'Ce trimestre',
  'Next term': 'Le trimestre prochain',
  'Next session': 'L’année prochaine',
  'Just looking for now': 'Je regarde simplement pour l’instant',
  'Using today': 'Utilisé aujourd’hui',

  /* ------------------------------------------------------ signing in */
  'Sign in to your school portal.': 'Connectez-vous au portail de votre établissement.',
  'Welcome back': 'Bon retour',
  'Marks, registers and report cards, exactly where you left them.':
    'Les notes, les appels et les bulletins, exactement là où vous les avez laissés.',
  'Sign in to your school': 'Connectez-vous à votre établissement',
  'New here?': 'Nouveau ici ?',
  'Could not sign in': 'Connexion impossible',
  Password: 'Mot de passe',
  'Show password': 'Afficher le mot de passe',
  'Hide password': 'Masquer le mot de passe',
  'Forgot password?': 'Mot de passe oublié ?',
  'Signing in': 'Connexion en cours',
  'Check my sign-in': 'Vérifier ma connexion',

  /* Resetting a password. */
  'Reset your password': 'Réinitialiser votre mot de passe',
  'Send yourself a password reset link for the school portal.':
    'Recevez un lien de réinitialisation du mot de passe du portail de l’établissement.',
  'Enter the email address the school has on file and we will send you a link to set a new password.':
    'Saisissez l’adresse e-mail que l’établissement a enregistrée et nous vous enverrons un lien pour définir un nouveau mot de passe.',
  'Send reset link': 'Envoyer le lien',
  'Check your email': 'Consultez votre messagerie',
  'If {email} belongs to an account here, a reset link is on its way. It expires in one hour.':
    'Si {email} correspond à un compte ici, un lien de réinitialisation est en route. Il expire dans une heure.',
  'Nothing arrived? Check your spam folder, or call the school office on {phone}.':
    'Rien reçu ? Vérifiez vos courriers indésirables, ou appelez le secrétariat au {phone}.',
  'Try another email address': 'Essayer une autre adresse e-mail',
  'Remembered it?': 'Vous vous en souvenez ?',
  'Back to sign in': 'Retour à la connexion',

  /* Diagnosing a sign-in. */
  'Check my sign-in||title': 'Vérifier ma connexion',
  'Diagnose a sign-in problem.': 'Diagnostiquer un problème de connexion.',
  "Why can't I sign in?": 'Pourquoi ne puis-je pas me connecter ?',
  'Type the email and password you were trying. This checks each step in the order the app checks them and tells you which one fails and how to fix it. Nothing is saved, and this page never changes anything.':
    'Saisissez l’adresse e-mail et le mot de passe que vous essayiez. Cette page vérifie chaque étape dans l’ordre où l’application les vérifie et vous indique laquelle échoue et comment la corriger. Rien n’est enregistré, et cette page ne modifie jamais rien.',
  'Run the check': 'Lancer la vérification',

  /* ------------------------------------------------------------- verify */
  'GetSchool Verify': 'GetSchool Vérification',
  'Check that a GetSchool report card, staff ID card or student ID card is genuine.':
    'Vérifiez l’authenticité d’un bulletin GetSchool, d’une carte professionnelle ou d’une carte d’élève.',
  Verify: 'Vérification',
  'Is it genuine?': 'Est-ce authentique ?',
  'Check a report card, a GetSchool staff ID or a student ID card in seconds. Scan the QR square printed on it.':
    'Vérifiez un bulletin, une carte professionnelle GetSchool ou une carte d’élève en quelques secondes. Scannez le QR code imprimé dessus.',
  'Scan a QR code': 'Scanner un QR code',
  'Or type it': 'Ou saisissez-le',
  'Report card': 'Bulletin',
  'Staff ID': 'Carte professionnelle',
  'Staff number': 'Numéro de personnel',
  'Report card reference': 'Référence du bulletin',
  'The staff number is on the front of the GetSchool staff ID card.':
    'Le numéro de personnel figure au recto de la carte professionnelle GetSchool.',
  'The reference is printed at the foot of the report card, after “Ref”.':
    'La référence est imprimée en bas du bulletin, après « Ref ».',
  Check: 'Vérifier',
  'Checking with GetSchool…': 'Vérification auprès de GetSchool…',
  'Live check': 'Vérification en direct',
  'Scan another': 'Scanner un autre',
  'Type a number': 'Saisir un numéro',
  'Call GetSchool': 'Appeler GetSchool',
  'Call GetSchool: {phone}': 'Appeler GetSchool : {phone}',
  'WhatsApp us': 'Nous écrire sur WhatsApp',
  'Save contact': 'Enregistrer le contact',
  'GetSchool staff contact card.': 'Carte de contact d’un membre du personnel GetSchool.',
  'This card link is incomplete. Ask for it to be sent again.':
    'Ce lien de carte est incomplet. Demandez qu’il vous soit renvoyé.',
  'Visit getschool.app': 'Visiter getschool.app',

  /* ------------------------------------------------- errors and empties */
  'Not found': 'Introuvable',
  'That page does not exist.': 'Cette page n’existe pas.',
  'There is nothing here': 'Il n’y a rien ici',
  'That address does not match anything in GetSchool. It may have been renamed, or the link may be from an older version.':
    'Cette adresse ne correspond à rien dans GetSchool. Elle a peut-être été renommée, ou le lien provient d’une version plus ancienne.',
  'We could not open your school': 'Nous n’avons pas pu ouvrir votre établissement',
  'Try again': 'Réessayer',
  'Retries when you are back online.': 'Nouvelle tentative dès votre retour en ligne.',

  /* ---------------------------------------------------- forms, generally */
  'School or group name': 'Nom de l’établissement ou du groupe',
  'Students (roughly)': 'Élèves (environ)',
  'Students, roughly': 'Élèves, environ',
  'What do you want built? (optional)': 'Que souhaitez-vous faire construire ? (facultatif)',
  'What do you want built': 'Ce que vous souhaitez faire construire',
  'Send enquiry': 'Envoyer la demande',
  'Close the form': 'Fermer le formulaire',
  'Thank you, {name}. We will call {phone} within two working days.':
    'Merci, {name}. Nous appellerons le {phone} sous deux jours ouvrés.',
  'Thank you. We will call {phone} within two working days.':
    'Merci. Nous appellerons le {phone} sous deux jours ouvrés.',
  /* The rest of the wizard's own words. */
  'As it appears on your letterhead.': 'Tel qu’il figure sur votre papier à en-tête.',
  'And what do you do there?': 'Et quelle y est votre fonction ?',
  Administrator: 'Administrateur',
  'And a phone number?': 'Et un numéro de téléphone ?',
  'And which state?': 'Et quel État ?',
  'An estimate is fine. It decides what your pricing looks like.':
    'Une estimation suffit. Elle détermine le tarif qui vous sera proposé.',
  '100 to 200': '100 à 200',
  '200 to 500': '200 à 500',
  '500 to 1,000': '500 à 1 000',
  'Another school app': 'Une autre application scolaire',
  'Best time': 'Meilleur moment',
  'West Africa Time.': 'Heure d’Afrique de l’Ouest.',
  'Afternoon, 12pm to 4pm': 'L’après-midi, de 12 h à 16 h',
  'Any time': 'N’importe quand',
  'Anything else': 'Autre chose',
  'Anything else we should know?': 'Autre chose que nous devrions savoir ?',
  'Attendance register': 'Registre d’appel',
  'CBT Exam Hall': 'Salle d’examen sur ordinateur',

  /*
   * `Open` is a verb on one screen and a state on another, so the plain key
   * is the verb and the state carries a context. See `dictKey` in
   * `../translate.ts`.
   */
  Open: 'Ouvrir',
  /*
   * The plans themselves.
   *
   * These are owner-editable in Owner → Pricing, so a school that renames a
   * plan simply falls back to its own English wording rather than breaking —
   * which is the right behaviour for words the owner chose.
   */
  Starter: 'Starter',
  Standard: 'Standard',
  'The records, the results and the parents.': 'Les dossiers, les résultats et les parents.',
  'The whole school year, run from the app.': 'Toute l’année scolaire, pilotée depuis l’application.',
  'Exams on screen and the school’s money, accounted for.':
    'Les examens sur écran et les finances de l’établissement, tenues au clair.',
  'Most popular': 'Le plus choisi',
  'Best offer': 'Meilleure offre',
  'Pupils, staff, classes and subjects': 'Élèves, personnel, classes et matières',
  'Marks, broadsheets and report cards': 'Notes, relevés et bulletins',
  'Parent/Guardian portal': 'Portail parents et tuteurs',
  'Notices to staff and parents': 'Annonces au personnel et aux parents',
  'Everything in Starter': 'Tout ce que comprend Starter',
  'GetSchool AI for lesson notes and tests': 'GetSchool AI pour les fiches de leçon et les devoirs',
  'Lesson notes with approvals': 'Fiches de leçon avec circuit d’approbation',
  'Question bank and printed papers': 'Banque de questions et sujets imprimés',
  'Report cards by PDF and WhatsApp': 'Bulletins en PDF et par WhatsApp',
  'Everything in Standard': 'Tout ce que comprend Standard',
  'CBT exam hall': 'Salle d’examen sur ordinateur',
  'Fees, payments and receipts': 'Frais, paiements et reçus',
  'Priority support': 'Assistance prioritaire',
  'The largest GetSchool AI allowance': 'La plus grande enveloppe GetSchool AI',
  '{amount} a term': '{amount} par trimestre',
  'for {n} pupils': 'pour {n} élèves',
  ' — the plan minimum, which covers up to {n}': ' — le minimum de la formule, qui couvre jusqu’à {n}',

  /* The custom build card. */
  'GetSchool Custom': 'GetSchool Sur mesure',
  'For large schools and groups that want their own system, built around how they run.':
    'Pour les grands établissements et les groupes qui veulent leur propre système, conçu autour de leur fonctionnement.',
  'Your own software, under your own name and web address':
    'Votre propre logiciel, sous votre nom et votre adresse web',
  'Built around your processes, not the other way round':
    'Conçu autour de vos processus, et non l’inverse',
  'We design, build and set it up, then train your staff':
    'Nous concevons, développons et installons, puis formons votre personnel',
  'Ongoing support and changes as the school grows':
    'Assistance continue et évolutions à mesure que l’établissement grandit',
  'Priced per project': 'Tarif au projet',
  /* ------------------------------------------------- the blog's own words */

  /*
   * Article titles and bodies are NOT here and never can be: they are free
   * text written in Owner → Blog, so a dictionary shipped with the build
   * could not contain them. Each post carries its own French version
   * instead — see `localisePost` in `src/lib/site.ts`. What IS here is the
   * closed set: the category names, which come from `POST_CATEGORIES`.
   */
  'in English': 'en anglais',
  'This article has not been translated yet. It is shown in English.':
    'Cet article n’a pas encore été traduit. Il est affiché en anglais.',
  'GetSchool blog': 'Blog GetSchool',

  News: 'Actualités',
  Guides: 'Guides',
  Product: 'Produit',
  Stories: 'Témoignages',
  'For parents': 'Pour les parents',
  'For teachers': 'Pour les enseignants',
  'Partners||category': 'Partenaires',

  /* Contoric upgrade: shell, guide, lock and Create school. */
  'About {page}': 'À propos de {page}',
  'OK': 'OK',
  'Quick settings': 'Réglages rapides',
  'Close quick settings': 'Fermer les réglages rapides',
  'Full screen': 'Plein écran',
  'Leave full screen': 'Quitter le plein écran',
  'Editing': 'Modification',
  'Locked. Tap to edit.': 'Verrouillé. Touchez pour modifier.',
  'Editing. Tap to lock again.': 'Modification en cours. Touchez pour verrouiller.',
  'Fold menu': 'Replier le menu',
  'Open menu': 'Ouvrir le menu',
  'And your email address?': 'Et votre adresse e-mail ?',
  'Our team calls this number within 24 hours. WhatsApp is fine.': 'Notre équipe appelle ce numéro sous 24 heures. WhatsApp convient aussi.',
  'Our team will call you within 24 hours to set your school up.': 'Notre équipe vous appellera sous 24 heures pour mettre votre école en place.',
  'Thank you. We have your details.': 'Merci. Nous avons bien vos coordonnées.',
  'A confirmation is in your inbox now.': 'Une confirmation vous attend dans votre boîte de réception.',
  'Need us sooner? WhatsApp': 'Besoin de nous plus tôt ? WhatsApp',
  'or write to': 'ou écrivez à',
  'Tap anything to change it.': 'Touchez une réponse pour la modifier.',
  'We use this only to call you back. We do not sell it or add you to a mailing list.': 'Nous l’utilisons uniquement pour vous rappeler. Nous ne la vendons pas et ne vous inscrivons à aucune liste de diffusion.',
  /* The page guides behind the (i): lib/pageGuides.ts. */
  'A sent register cannot be changed. Only a super administrator can amend it.': 'Un appel envoyé ne peut plus être modifié. Seul un super administrateur peut le corriger.',
  'Bottom right: language, light or dark mode, your home screen and, on a laptop, full screen.': 'En bas à droite\xa0: la langue, le mode clair ou sombre, votre écran d’accueil et, sur ordinateur, le plein écran.',
  'Call within 24 hours': 'Rappeler sous 24 heures',
  'Create school requests and walkthrough bookings from the website land here, whether or not the email went through.': 'Les demandes de création d’établissement et les réservations de démonstration du site arrivent ici, que l’e-mail soit parti ou non.',
  'Each school was told the team would call within 24 hours. The phone number is on every row.': 'Chaque établissement a été prévenu que l’équipe rappellerait sous 24 heures. Le numéro figure sur chaque ligne.',
  'Every Create school request lands in Enquiries with a name, school, phone and email. The team calls each one within 24 hours.': 'Chaque demande de création d’établissement arrive dans Demandes avec un nom, un établissement, un téléphone et un e-mail. L’équipe rappelle chacune sous 24 heures.',
  'Every request, in one place': 'Toutes les demandes, au même endroit',
  'Every screen has this (i) at the top right. Tap it for a short guide to that page.': 'Chaque écran a ce (i) en haut à droite. Touchez-le pour un court guide de la page.',
  'Getting around': 'Se déplacer',
  'HR for your pay and clock in, CRM for the schools you are following up, Company info and your cards.': 'RH pour votre salaire et votre pointage, CRM pour les établissements que vous suivez, les infos de l’entreprise et vos cartes.',
  'Help on every page': 'De l’aide sur chaque page',
  'How many schools are on it, what they are worth a month, and how many GetSchool AI credits are left across all of them.': 'Combien d’établissements y sont, ce qu’ils représentent par mois, et combien de crédits GetSchool AI restent pour l’ensemble.',
  'If the school is new, it is the whole thing in order: the term, classes, subjects, teachers, sign-ins, students and the schemes of work. Each one needs the one before it, and the list ticks itself off.': 'Si l’établissement est nouveau, tout y est dans l’ordre\xa0: le trimestre, les classes, les matières, les enseignants, les accès, les élèves et les progressions. Chaque étape dépend de la précédente, et la liste se coche d’elle-même.',
  'In order, top to bottom': 'Dans l’ordre, de haut en bas',
  'It is the first shortcut because it is the one thing that has to happen this morning. Everyone starts present: you tap only the children who are away. Then marks, lesson notes and your scheme of work.': 'C’est le premier raccourci parce que c’est la seule chose qui doit être faite ce matin. Tout le monde est présent par défaut\xa0: vous ne touchez que les absents. Viennent ensuite les notes, les fiches de leçon et votre progression.',
  'It ticks itself off': 'La liste se coche d’elle-même',
  'New schools': 'Nouveaux établissements',
  'No code to enter': 'Aucun code à saisir',
  'Nothing here is ticked by hand. A step is done when the school’s records say it is.': 'Rien ne se coche à la main. Une étape est faite quand les données de l’établissement le disent.',
  'On a phone, the bar at the bottom: Home brings you back here and Menu opens everything else. On a laptop, the menu down the left. Ctrl K searches it and Ctrl B folds it.': 'Sur téléphone, la barre du bas\xa0: Accueil vous ramène ici et Menu ouvre tout le reste. Sur ordinateur, le menu à gauche. Ctrl K pour y chercher, Ctrl B pour le replier.',
  'Platform is the business: the schools, enquiries, pricing and credits. Content is what everybody sees: the notice above every home screen, the website and the blog.': 'Plateforme, c’est l’activité\xa0: les établissements, les demandes, les tarifs et les crédits. Contenu, c’est ce que tout le monde voit\xa0: le bandeau au-dessus de chaque écran d’accueil, le site et le blog.',
  'Sample report cards, lesson notes, test papers and proposals to show a school what GetSchool does.': 'Des exemples de bulletins, de fiches de leçon, de sujets d’examen et de propositions pour montrer à un établissement ce que fait GetSchool.',
  'Sending is final': 'L’envoi est définitif',
  'Start with Set up school': 'Commencez par Configurer l’établissement',
  'Tap only the children who are not here: once for absent, again for late.': 'Touchez seulement les enfants absents\xa0: une fois pour absent, une seconde fois pour en retard.',
  'The flower button': 'Le bouton fleur',
  'The platform, in three numbers': 'La plateforme, en trois chiffres',
  'The register comes first': 'L’appel d’abord',
  'The report card opens the moment the school publishes it. Attendance shows which days your child was away. My children is where you correct a phone number or a blood group.': 'Le bulletin s’ouvre dès que l’établissement le publie. Les présences indiquent les jours d’absence de votre enfant. Mes enfants est l’endroit où corriger un numéro de téléphone ou un groupe sanguin.',
  'The term, classes, subjects, teachers, sign-ins, students, then the schemes of work. Each step needs the one before it.': 'Le trimestre, les classes, les matières, les enseignants, les accès, les élèves, puis les progressions. Chaque étape dépend de la précédente.',
  'Their attendance this term, the report cards you can read, and the children on this account.': 'Sa présence ce trimestre, les bulletins que vous pouvez lire et les enfants rattachés à ce compte.',
  'Two jobs, in two sections': 'Deux métiers, en deux sections',
  'Your To do list comes from the school’s records and ticks itself off as the work gets done.': 'Votre liste À faire est établie à partir des données de l’établissement et se coche d’elle-même à mesure que le travail avance.',
  'Your child, at a glance': 'Votre enfant en un coup d’œil',
  'Your office': 'Votre bureau',
  'Your school at a glance': 'Votre établissement en un coup d’œil',
  'Your shortcuts or your three numbers sit on the red panel: the roll, the report cards built this term, and what is waiting for you to approve. Choose which in Home screen, inside the flower button.': 'Vos raccourcis ou vos trois chiffres sont sur le panneau rouge\xa0: les inscrits, les bulletins établis ce trimestre et ce qui attend votre approbation. Choisissez dans Écran d’accueil, dans le bouton fleur.',
  'Your showcase': 'Votre vitrine',
  /* The Contoric public site and the three interface colours. */
  'African schools.': 'écoles africaines.',
  'The operating system for': 'Le système d’exploitation des',
  'Ask us anything': 'Posez-nous vos questions',
  'Basic Science': 'Sciences de base',
  'Mathematics': 'Mathématiques',
  'English': 'Anglais',
  'Blue': 'Bleu',
  'Charcoal': 'Anthracite',
  'Grey': 'Gris',
  'Built for how a school actually runs.': 'Pensé pour la vraie vie d’un établissement.',
  'Create your school in four questions. Our team calls you within 24 hours to set it up with you.': 'Créez votre établissement en quatre questions. Notre équipe vous appelle sous 24 heures pour le mettre en place avec vous.',
  'Drafted by GetSchool AI': 'Rédigée par GetSchool AI',
  'Every feature': 'Toutes les fonctionnalités',
  'Everything a term needs, in one place.': 'Tout ce qu’il faut pour un trimestre, au même endroit.',
  'Lesson note': 'Fiche de leçon',
  'Marks, registers, lesson notes and report cards, joined up so nothing is typed twice.': 'Notes, appels, fiches de leçon et bulletins, reliés pour que rien ne soit saisi deux fois.',
  'Priced per pupil, per term': 'Prix par élève et par trimestre',
  'School management for African schools': 'La gestion scolaire pour les écoles africaines',
  'See how it works': 'Voir comment ça marche',
  'We call within 24 hours': 'Nous rappelons sous 24 heures',
  'What the portal wears for everybody at this school: Charcoal, Grey or Blue. Report cards and printed papers are not affected.': 'La couleur du portail pour tout l’établissement\xa0: Anthracite, Gris ou Bleu. Les bulletins et documents imprimés ne changent pas.',
  'Why schools choose it': 'Pourquoi les établissements le choisissent',
  /* Contoric site, round two. */
  'CBT exams on any phone or computer, marked the moment they submit.': 'Des examens CBT sur n’importe quel téléphone ou ordinateur, corrigés dès qu’ils sont remis.',
  'English and French': 'Anglais et français',
  'For everyone in the school': 'Pour tout l’établissement',
  'One place for the whole school.': 'Un seul endroit pour tout l’établissement.',
  'Registers, marks and lesson notes from a phone, between periods.': 'Appels, notes et fiches de leçon depuis un téléphone, entre deux cours.',
  'Report cards, attendance and fees with one login, on any phone.': 'Bulletins, présences et frais avec un seul compte, sur n’importe quel téléphone.',
  'Results, fees and approvals in one place, with nothing typed twice.': 'Résultats, frais et approbations au même endroit, sans rien saisir deux fois.',
  'The school office': 'Le secrétariat',
  'What it covers': 'Ce que cela couvre',
  'Teachers': 'Enseignants',
  'Families': 'Familles',
  /* Certificates studio and Website. */
  'A YouTube or Vimeo link, or an .mp4 hosted elsewhere.': 'Un lien YouTube ou Vimeo, ou un fichier .mp4 hébergé ailleurs.',
  'A picture of the signature, ideally on a clear or white background.': 'Une image de la signature, de préférence sur fond transparent ou blanc.',
  'Awarded to': 'Décerné à',
  'Border and colour': 'Bordure et couleur',
  'Certificate preview': 'Aperçu du certificat',
  'Certificates': 'Certificats',
  'Choose a picture': 'Choisir une image',
  'Course of study': 'Filière',
  'Course or programme': 'Cours ou programme',
  'Crest or logo': 'Blason ou logo',
  'Date awarded': 'Date de délivrance',
  'Degree': 'Diplôme',
  'Design a degree or certificate, then export it as a PDF or a picture.': 'Concevez un diplôme ou un certificat, puis exportez-le en PDF ou en image.',
  'Drawing…': 'Dessin…',
  'Export PDF': 'Exporter en PDF',
  'Export PNG': 'Exporter en PNG',
  'Institution and signatures': 'Établissement et signatures',
  'Left signature': 'Signature de gauche',
  'Name of signatory': 'Nom du signataire',
  'Name of the institution': 'Nom de l’établissement',
  'New border pattern': 'Nouveau motif de bordure',
  'Nothing plays until a visitor presses it. The page shows a still and a play button, and fetches the player only on the press.': 'Rien ne se lance avant qu’un visiteur appuie. La page affiche une image fixe et un bouton de lecture, et ne charge le lecteur qu’au moment de l’appui.',
  'Optional. Left empty, only the role is printed.': 'Facultatif. Laissé vide, seule la fonction est imprimée.',
  'Paste a YouTube, Vimeo or .mp4 link': 'Collez un lien YouTube, Vimeo ou .mp4',
  'Pattern': 'Modèle',
  'Printed as "Given at …".': 'Imprimé sous la forme «\xa0Fait à …\xa0».',
  'Right signature': 'Signature de droite',
  'Role': 'Fonction',
  'Saving…': 'Enregistrement…',
  'Signature': 'Signature',
  'Surname, First names': 'Nom, Prénoms',
  'That did not save. Check the connection and try again.': 'L’enregistrement a échoué. Vérifiez la connexion et réessayez.',
  'That file is not a picture.': 'Ce fichier n’est pas une image.',
  'The paragraph under the name. The degree, course, class and date are filled in below it on their own lines.': 'Le paragraphe sous le nom. Le diplôme, la filière, la mention et la date sont inscrits en dessous, chacun sur sa ligne.',
  'The saved institution details did not load, so the defaults are shown.': 'Les informations enregistrées de l’établissement ne se sont pas chargées, les valeurs par défaut sont donc affichées.',
  'This certificate': 'Ce certificat',
  'Use the standard wording': 'Utiliser la formulation standard',
  'Where it is given': 'Lieu de délivrance',
  'Wording': 'Formulation',
  'Year': 'Année',
  'e.g. Prof. A. Bello': 'ex. Pr A. Bello',
  'Certificate of Completion': 'Certificat de réussite',
  'Certification': 'Certification',
  'Design degree and course certificates, then export them as PDF or PNG.': 'Concevez des diplômes et des certificats de formation, puis exportez-les en PDF ou PNG.',
  'Masters (MA, MSc, MBA)': 'Master (MA, MSc, MBA)',
  'The walkthrough videos, partners and social links on getschool.app.': 'Les vidéos de présentation, les partenaires et les liens sociaux sur getschool.app.',
  'Undergraduate (BA, BSc)': 'Licence (BA, BSc)',
  'Account details': 'Coordonnées bancaires',
  'Admission no': "N° d'inscription",
  'Card': 'Carte',
  'Checking': 'Vérification',
  'Choose a photo': 'Choisir une photo',
  'Choose a student first.': "Choisissez d'abord un élève.",
  'Choose another photo': 'Choisir une autre photo',
  'Clocked in': 'Arrivée pointée',
  'Clocked out': 'Départ pointé',
  'Copy account number {n}': 'Copier le numéro de compte {n}',
  'Done for today': 'Journée terminée',
  'Download as a picture': 'Télécharger en image',
  'Fill in your name and position first.': "Renseignez d'abord votre nom et votre poste.",
  'Front and back side by side with cut marks. Any printer.': 'Recto et verso côte à côte avec traits de coupe. Toute imprimante.',
  'GetSchool accepts no other account.': "GetSchool n'accepte aucun autre compte.",
  'GetSchool does not accept payment into any other account, whoever asks. If someone sends different details, check here first.': "GetSchool n'accepte aucun paiement sur un autre compte, quel que soit le demandeur. Si l'on vous envoie d'autres coordonnées, vérifiez d'abord ici.",
  'Have a good day.': 'Bonne journée.',
  'It’s salary day': "C'est le jour de paie",
  'Marked present for today.': "Marqué présent aujourd'hui.",
  'Not clocked in': 'Pas encore pointé',
  'On duty': 'En service',
  'Pay only into this account': 'Payez uniquement sur ce compte',
  'Press and hold to copy it instead.': 'Appuyez longuement pour le copier.',
  'See you tomorrow.': 'À demain.',
  'Staff identity card': "Carte d'identité du personnel",
  'Staff no': 'N° du personnel',
  'Student identity card': "Carte d'identité d'élève",
  'That picture could not be read. Try a JPG or PNG.': "Cette image n'a pas pu être lue. Essayez un JPG ou un PNG.",
  'The card could not be made.': "La carte n'a pas pu être créée.",
  'This card belongs to the school and identifies the holder as a student. It is not transferable. If found, please return it to the school.': "Cette carte appartient à l'école et identifie son titulaire comme élève. Elle est incessible. Si vous la trouvez, merci de la rapporter à l'école.",
  'To confirm, call': 'Pour confirmer, appelez',
  'Try again.': 'Réessayez.',
  'Two pages, 54 × 85.6 mm. For an ID card printer or a print shop.': 'Deux pages, 54 × 85,6 mm. Pour une imprimante à cartes ou un imprimeur.',
  'Valid for {session}': 'Valable pour {session}',
  'Weekend.': 'Week-end.',
  'Working day {n} of {total}': 'Jour ouvré {n} sur {total}',
  'You worked {hours} today. Well done.': "Vous avez travaillé {hours} aujourd'hui. Bravo.",
  'Your GetSchool staff ID, front and back. Download it and print at 100%, or take the card size PDF to a print shop. Your photo is not uploaded anywhere.': "Votre carte du personnel GetSchool, recto et verso. Téléchargez-la et imprimez à 100 %, ou apportez le PDF au format carte chez un imprimeur. Votre photo n'est envoyée nulle part.",
  '{label} copied': '{label} copié',
  '{month} salary, for {from} to {to}': 'Salaire de {month}, du {from} au {to}',
  '{name} (a holiday).': '{name} (jour férié).',
  'A few details and we call you within two working days.': 'Quelques informations et nous vous appelons sous deux jours ouvrés.',
  'Anything to add? (optional)': 'Autre chose à ajouter ? (facultatif)',
  'Become a partner.': 'Devenez partenaire.',
  'Choose one': 'Choisissez',
  'Earn up to': "Gagnez jusqu'à",
  'Four ways in. One reward.': 'Quatre façons de participer. Une seule récompense.',
  'GetSchool pays the partner up to {reward} of what each qualifying school pays. The share is the same for every partner.': "GetSchool verse au partenaire jusqu'à {reward} de ce que paie chaque école éligible. La part est la même pour tous les partenaires.",
  'Of what each school you introduce pays': 'De ce que paie chaque école que vous présentez',
  'Phone or WhatsApp number': 'Numéro de téléphone ou WhatsApp',
  'Reward, up to (% of what the school pays)': "Récompense, jusqu'à (% de ce que paie l'école)",
  'Same for every partner · No cap · Paid in {n} working days': 'Identique pour tous les partenaires · Sans plafond · Payée sous {n} jours ouvrés',
  'Send my application': 'Envoyer ma candidature',
  'Shown as cards beside the artwork. Up to four. The reward is the same for all of them and is set above.': "Affichées en cartes à côté de l'illustration. Quatre au maximum. La récompense est la même pour toutes et se règle plus haut.",
  'Up to {reward}': "Jusqu'à {reward}",
  'Up to {reward} of what the school pays, for every school you introduce that subscribes.': "Jusqu'à {reward} de ce que paie l'école, pour chaque école présentée qui s'abonne.",
  'When the school pays its first invoice, you are paid up to {reward} of what it paid.': "Quand l'école paie sa première facture, vous recevez jusqu'à {reward} de ce qu'elle a payé.",
  'of what each school pays': 'de ce que paie chaque école',
  /* Mode picker and Game mode sign in. */
  'Choose a mode': 'Choisissez un mode',
  'How will you use GetSchool?': 'Comment allez-vous utiliser GetSchool ?',
  'Choose a mode. You can switch at any time.': 'Choisissez un mode. Vous pouvez changer à tout moment.',
  'School mode': 'Mode école',
  'Game mode': 'Mode jeu',
  'Run your school: results, registers, report cards, fees and parents.': 'Gérez votre établissement : résultats, appels, bulletins, frais de scolarité et parents.',
  'Learn business by running one. Start with a farm and earn a certificate.': "Apprenez l'entrepreneuriat en le pratiquant. Commencez par une ferme et obtenez un certificat.",
  'Sign in to your school, or create one.': 'Connectez-vous à votre établissement, ou créez-en un.',
  'Sign in to play, or create an account.': 'Connectez-vous pour jouer, ou créez un compte.',
  'I already have a school account': "J'ai déjà un compte école",
  'I already have a game account': "J'ai déjà un compte de jeu",
  'Create account': 'Créer un compte',
  'Four questions, then we call you': 'Quatre questions, puis nous vous appelons',
  'Free to start, in a minute': 'Gratuit pour commencer, en une minute',
  'An account already uses this email. Sign in instead.': 'Un compte utilise déjà cet e-mail. Connectez-vous plutôt.',
  'Use a password of at least 8 characters.': 'Utilisez un mot de passe d’au moins 8 caractères.',
  'That email address does not look right.': 'Cette adresse e-mail ne semble pas correcte.',
  'No connection. Check your internet and try again.': 'Pas de connexion. Vérifiez votre internet et réessayez.',
  'Email or password is not correct.': 'E-mail ou mot de passe incorrect.',
  'Type your email address first, then tap Forgot password.': "Saisissez d'abord votre adresse e-mail, puis touchez Mot de passe oublié.",
  'Local mode: there is no email to send. Create a new account instead.': 'Mode local : aucun e-mail à envoyer. Créez plutôt un nouveau compte.',
  'We sent a link to reset your password. Check your email.': 'Nous avons envoyé un lien pour réinitialiser votre mot de passe. Consultez vos e-mails.',
  'Create your game account': 'Créez votre compte de jeu',
  'Sign in to Game mode': 'Connectez-vous au mode jeu',
  'Learn business by running one': "Apprenez l'entrepreneuriat en le pratiquant",
  'Your farm kept growing while you were away. Come and see it.': 'Votre ferme a continué de pousser pendant votre absence. Venez la voir.',
  'Already playing?': 'Vous jouez déjà ?',
  'Could not create the account': 'Impossible de créer le compte',
  'Password (at least 8 characters)': 'Mot de passe (au moins 8 caractères)',
  'Creating': 'Création',
  'Running a school?': 'Vous dirigez une école ?',
  'Switch mode': 'Changer de mode',
  'Here to play?': 'Vous venez pour jouer ?',
};


export default fr;
