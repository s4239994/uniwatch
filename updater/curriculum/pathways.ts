// Career pathways for every field of study, scored with the MCDA of the
// "Strategic Academic Pathway Planning" framework (JAE, R2, Dec 2026).
// Computing uses the framework's own 12 pathways (TBL-03). Other fields apply the
// same logic with their own pathways; their "coding intensity" criterion becomes the
// field's technical/quantitative intensity. Employment and higher-study ratings are
// illustrative planning defaults, as the framework states; students can change them.

export type CriterionId = "passion" | "career" | "aptitude" | "employment" | "coding" | "higherStudy";

export const CRITERIA: { id: CriterionId; label: string; weight: number; help: string }[] = [
  { id: "passion", label: "Passion and interest", weight: 0.3, help: "How much you enjoy this area" },
  { id: "career", label: "Career aspirations", weight: 0.25, help: "How much you want to work in it" },
  { id: "aptitude", label: "Aptitude and existing competencies", weight: 0.15, help: "How good you already are at it" },
  { id: "employment", label: "Employment opportunities", weight: 0.15, help: "Illustrative default; adjust to your market" },
  { id: "coding", label: "Preferred work intensity (coding / technical)", weight: 0.1, help: "Worked out from your preference" },
  { id: "higherStudy", label: "Higher education prospects", weight: 0.05, help: "Illustrative default; adjust to your plans" },
];

export type Weights = Record<CriterionId, number>;
export const DEFAULT_WEIGHTS: Weights = Object.fromEntries(CRITERIA.map((c) => [c.id, c.weight])) as Weights;

export interface Pathway {
  id: string;
  area: string;
  name: string;
  /** Coding (computing) or technical/quantitative (other fields) intensity, 0-10. */
  intensity: number;
  employment: number;
  higherStudy: number;
  /** Words in subject titles that relate to this pathway. */
  keywords: RegExp;
  /** Words in course (degree) titles that lead to this pathway, for course matches. */
  courseWords: string[];
  blurb: string;
  color: string;
}

/** What the intensity criterion means in each field, for labels and the preference slider. */
export const AREA_AXIS: Record<string, { term: string; question: string; low: string; high: string }> = {
  "Computing & IT": { term: "coding", question: "How much do you enjoy coding?", low: "As little as possible", high: "All day, every day" },
  default: { term: "technical & maths", question: "How much do you enjoy technical, maths-heavy work?", low: "As little as possible", high: "As much as possible" },
};
export const axisFor = (area: string) => AREA_AXIS[area] ?? AREA_AXIS.default;

export function intensityLabel(x: number): string {
  if (x >= 9) return "Very high";
  if (x >= 7.5) return "High";
  if (x >= 6) return "Moderate to high";
  if (x >= 4.5) return "Moderate";
  if (x >= 2.5) return "Low to moderate";
  return "Low";
}

type P = Omit<Pathway, "area">;
const AREAS: Record<string, { color: string; pathways: P[] }> = {
  "Computing & IT": {
    color: "#06b6d4",
    pathways: [
      { id: "CP-01", name: "AI & ML", intensity: 9.5, employment: 8, higherStudy: 8, keywords: /artificial intelligence|machine learning|deep learning|intelligent|neural|robot|autonomous|genai|generative|decision making|\bai\b/i, courseWords: ["artificial intelligence", "machine learning"], blurb: "Build systems that learn, predict and decide.", color: "#8b5cf6" },
      { id: "CP-02", name: "Data Science", intensity: 8, employment: 8, higherStudy: 8, keywords: /data science|semi-structured|unstructured|analytics|practical data|big data|data mining/i, courseWords: ["data science", "analytics"], blurb: "Turn messy data into models and answers.", color: "#06b6d4" },
      { id: "CP-03", name: "Data Analysis & BI", intensity: 5, employment: 8, higherStudy: 6, keywords: /statistic|visualisation|visualization|linear models|multivariate|forecasting|time series|bayesian|categorical|optimisation for decision|database|business intelligence|data analysis/i, courseWords: ["data analytics", "business analytics", "statistics"], blurb: "Explain what the numbers mean for decisions.", color: "#0ea5e9" },
      { id: "CP-04", name: "Cybersecurity Engineering", intensity: 6.5, employment: 9, higherStudy: 6, keywords: /security|cyber|forensic|attack|incidence|incident|net-centric|network|secure|penetration/i, courseWords: ["cyber", "security"], blurb: "Defend systems and hunt down attackers.", color: "#ef4444" },
      { id: "CP-05", name: "Cyber Assurance, Risk & Compliance", intensity: 3, employment: 7, higherStudy: 7, keywords: /governance|assurance|risk|compliance|security testing|audit|forensic|legal|law|ethic|privacy/i, courseWords: ["cyber", "information security", "governance"], blurb: "Keep organisations safe, audited and compliant.", color: "#f97316" },
      { id: "CP-06", name: "Cloud Computing & Infrastructure", intensity: 6.5, employment: 9, higherStudy: 5, keywords: /cloud|operating systems|network|infrastructure|internet of things|distributed|systems architecture|devops/i, courseWords: ["cloud", "network", "information technology"], blurb: "Run the platforms everything else depends on.", color: "#3b82f6" },
      { id: "CP-07", name: "Enterprise Systems Development", intensity: 8, employment: 8, higherStudy: 5, keywords: /software|full stack|web|database|enterprise|mobile|application development|testing|requirements|architecture|usability|further programming|iphone|ios/i, courseWords: ["software", "information technology", "computer science"], blurb: "Design and ship the software businesses run on.", color: "#10b981" },
      { id: "CP-08", name: "Advanced Computer Science", intensity: 9.5, employment: 7, higherStudy: 9, keywords: /algorithm|computing theory|operating systems|theory|compiler|computation|advanced programming|parallel|concurrent/i, courseWords: ["computer science", "computing"], blurb: "Go deep on algorithms, theory and systems.", color: "#6366f1" },
      { id: "CP-09", name: "Creative Computing", intensity: 6.5, employment: 6, higherStudy: 6, keywords: /games|mixed reality|virtual reality|creative|\bui\b|\bux\b|interaction|media|animation|fashion ai|art\b|design/i, courseWords: ["games", "interactive", "creative"], blurb: "Make games, XR and interactive experiences.", color: "#d946ef" },
      { id: "CP-10", name: "Blockchain Technologies", intensity: 8, employment: 5, higherStudy: 6, keywords: /blockchain|digital economy|electronic commerce|crypto|distributed ledger/i, courseWords: ["blockchain", "fintech"], blurb: "Build decentralised apps and digital economies.", color: "#f59e0b" },
      { id: "CP-11", name: "Bioinformatics", intensity: 8, employment: 6, higherStudy: 8, keywords: /biolog|bioinformatic|genetic|genomic|cell|biochem|health|medical/i, courseWords: ["bioinformatics", "computational biology"], blurb: "Use computing to decode biology and health.", color: "#22c55e" },
      { id: "CP-12", name: "Business Analysis & Technology Management", intensity: 3, employment: 8, higherStudy: 6, keywords: /innovation|business|entrepreneur|digital fluency|future of work|economy|management|requirements|project|professional|usability|digital innovation/i, courseWords: ["information systems", "business information", "technology management"], blurb: "Bridge people, process and technology.", color: "#64748b" },
    ],
  },
  Engineering: {
    color: "#f97316",
    pathways: [
      { id: "EN-01", name: "Civil & Structural Engineering", intensity: 8, employment: 9, higherStudy: 6, keywords: /civil|structur|concrete|geotech|hydraulic|transport|construction|surveying/i, courseWords: ["civil", "structural", "infrastructure"], blurb: "Design the bridges, buildings and roads cities need.", color: "#f97316" },
      { id: "EN-02", name: "Mechanical & Manufacturing", intensity: 8.5, employment: 8, higherStudy: 6, keywords: /mechanic|thermo|fluid|dynamics|manufactur|machine|materials|solid/i, courseWords: ["mechanical", "manufacturing", "mechatronic"], blurb: "Make machines, engines and products work.", color: "#ea580c" },
      { id: "EN-03", name: "Electrical & Electronic", intensity: 9, employment: 8, higherStudy: 7, keywords: /electric|electronic|circuit|signal|power|communication|embedded|control/i, courseWords: ["electrical", "electronic", "telecommunication"], blurb: "Power grids, circuits and connected devices.", color: "#eab308" },
      { id: "EN-04", name: "Software & Computer Systems Engineering", intensity: 9, employment: 9, higherStudy: 6, keywords: /software|computer|programming|embedded|systems|digital/i, courseWords: ["software engineering", "computer systems", "computer engineering"], blurb: "Engineer reliable software and hardware systems.", color: "#0ea5e9" },
      { id: "EN-05", name: "Chemical & Process Engineering", intensity: 8.5, employment: 7, higherStudy: 7, keywords: /chemical|process|reaction|separation|biochem|petroleum|polymer/i, courseWords: ["chemical", "process"], blurb: "Scale chemistry into safe industrial processes.", color: "#84cc16" },
      { id: "EN-06", name: "Aerospace & Automotive", intensity: 9, employment: 7, higherStudy: 7, keywords: /aero|flight|aircraft|propulsion|automotive|vehicle|space/i, courseWords: ["aerospace", "aviation", "automotive"], blurb: "Aircraft, spacecraft and the vehicles of tomorrow.", color: "#6366f1" },
      { id: "EN-07", name: "Environmental & Sustainable Engineering", intensity: 7, employment: 8, higherStudy: 7, keywords: /environment|sustainab|renewable|energy|water|waste|climate/i, courseWords: ["environmental engineering", "sustainable", "renewable"], blurb: "Engineer solutions for energy, water and climate.", color: "#10b981" },
      { id: "EN-08", name: "Biomedical Engineering", intensity: 8, employment: 7, higherStudy: 8, keywords: /biomedical|medical device|biomechanic|tissue|imaging/i, courseWords: ["biomedical engineering"], blurb: "Design devices and tools that improve health.", color: "#ec4899" },
    ],
  },
  "Health & Medicine": {
    color: "#ec4899",
    pathways: [
      { id: "HM-01", name: "Medicine & Surgery", intensity: 7.5, employment: 9, higherStudy: 9, keywords: /medicine|clinical|anatomy|physiology|pathology|surgery|pharmacology/i, courseWords: ["medicine", "medical science", "surgery"], blurb: "Diagnose, treat and care as a doctor.", color: "#e11d48" },
      { id: "HM-02", name: "Nursing & Midwifery", intensity: 5, employment: 10, higherStudy: 6, keywords: /nursing|midwif|patient|clinical practice|care/i, courseWords: ["nursing", "midwifery"], blurb: "Front-line care for patients and families.", color: "#ec4899" },
      { id: "HM-03", name: "Pharmacy & Pharmaceutical Science", intensity: 7.5, employment: 8, higherStudy: 7, keywords: /pharma|drug|medicinal|dispens|toxicolog/i, courseWords: ["pharmacy", "pharmaceutical"], blurb: "Medicines: how they work and how to use them safely.", color: "#d946ef" },
      { id: "HM-04", name: "Allied Health & Rehabilitation", intensity: 5.5, employment: 9, higherStudy: 6, keywords: /physio|occupational|rehab|speech|podiatr|exercise|movement|chiropract|osteopath/i, courseWords: ["physiotherapy", "occupational therapy", "speech", "exercise", "podiatry", "osteopathy"], blurb: "Help people move, speak and live independently.", color: "#f472b6" },
      { id: "HM-05", name: "Psychology & Mental Health", intensity: 5, employment: 7, higherStudy: 9, keywords: /psycholog|mental|counsel|behavio|cognitive|neuro/i, courseWords: ["psychology", "counselling", "mental health"], blurb: "Understand minds and support wellbeing.", color: "#a855f7" },
      { id: "HM-06", name: "Public Health & Health Policy", intensity: 4.5, employment: 7, higherStudy: 7, keywords: /public health|epidemiolog|population|health policy|health promotion|global health/i, courseWords: ["public health", "health science", "health promotion"], blurb: "Protect the health of whole populations.", color: "#f59e0b" },
      { id: "HM-07", name: "Biomedical & Lab Science", intensity: 7.5, employment: 6, higherStudy: 9, keywords: /biomedical|laboratory|microbiolog|immunolog|biochem|genetic|cell biology/i, courseWords: ["biomedical science", "laboratory medicine", "medical laboratory"], blurb: "Research and test in the medical lab.", color: "#22c55e" },
      { id: "HM-08", name: "Nutrition & Dietetics", intensity: 5, employment: 7, higherStudy: 6, keywords: /nutrition|diet|food|metabolism/i, courseWords: ["nutrition", "dietetics", "food science"], blurb: "Use food and nutrition to improve health.", color: "#84cc16" },
    ],
  },
  "Business & Economics": {
    color: "#f59e0b",
    pathways: [
      { id: "BE-01", name: "Accounting & Audit", intensity: 6.5, employment: 9, higherStudy: 5, keywords: /accounting|audit|taxation|financial reporting|assurance/i, courseWords: ["accounting", "accountancy"], blurb: "Keep the books honest and the taxes right.", color: "#f59e0b" },
      { id: "BE-02", name: "Finance & Investment", intensity: 8, employment: 8, higherStudy: 7, keywords: /finance|financial|investment|banking|portfolio|corporate finance|derivative/i, courseWords: ["finance", "banking", "financial"], blurb: "Markets, investment and corporate finance.", color: "#eab308" },
      { id: "BE-03", name: "Marketing & Brand", intensity: 3.5, employment: 8, higherStudy: 5, keywords: /marketing|brand|consumer|advertising|digital marketing|market research/i, courseWords: ["marketing", "advertising"], blurb: "Understand customers and grow brands.", color: "#ec4899" },
      { id: "BE-04", name: "Management & Human Resources", intensity: 2.5, employment: 8, higherStudy: 6, keywords: /management|leadership|human resource|organisation|organization|people|strategy/i, courseWords: ["management", "human resource", "business administration"], blurb: "Lead teams and run organisations well.", color: "#64748b" },
      { id: "BE-05", name: "Economics & Policy", intensity: 7.5, employment: 7, higherStudy: 9, keywords: /economic|econometric|macro|micro|policy|trade/i, courseWords: ["economics", "economic"], blurb: "Explain how economies work and what to do about them.", color: "#3b82f6" },
      { id: "BE-06", name: "Entrepreneurship & Innovation", intensity: 3.5, employment: 6, higherStudy: 5, keywords: /entrepreneur|innovation|startup|venture|new business|design thinking/i, courseWords: ["entrepreneurship", "innovation"], blurb: "Start and scale new ventures.", color: "#8b5cf6" },
      { id: "BE-07", name: "Supply Chain & Logistics", intensity: 5.5, employment: 8, higherStudy: 5, keywords: /supply chain|logistic|procurement|operations|transport/i, courseWords: ["supply chain", "logistics"], blurb: "Move goods around the world efficiently.", color: "#f97316" },
      { id: "BE-08", name: "Business Analytics", intensity: 7.5, employment: 9, higherStudy: 6, keywords: /analytic|data|statistic|business intelligence|forecast|quantitative/i, courseWords: ["business analytics", "analytics"], blurb: "Use data to make better business decisions.", color: "#06b6d4" },
    ],
  },
  Law: {
    color: "#8b5cf6",
    pathways: [
      { id: "LW-01", name: "Corporate & Commercial Law", intensity: 4, employment: 8, higherStudy: 6, keywords: /corporate|commercial|contract|company|competition|tax law|banking law/i, courseWords: ["laws", "law", "juris doctor"], blurb: "Advise businesses on deals and disputes.", color: "#8b5cf6" },
      { id: "LW-02", name: "Criminal Law & Justice", intensity: 3, employment: 7, higherStudy: 6, keywords: /criminal|criminolog|justice|evidence|policing|sentencing/i, courseWords: ["criminology", "criminal justice", "law"], blurb: "Prosecute, defend and reform justice.", color: "#6d28d9" },
      { id: "LW-03", name: "International & Human Rights Law", intensity: 3, employment: 6, higherStudy: 8, keywords: /international|human rights|humanitarian|refugee|public international/i, courseWords: ["international law", "human rights", "law"], blurb: "Law across borders and for human rights.", color: "#a855f7" },
      { id: "LW-04", name: "Legal Technology & Policy", intensity: 5.5, employment: 7, higherStudy: 6, keywords: /technology|privacy|data|cyber|intellectual property|media law|regulation/i, courseWords: ["law", "legal"], blurb: "Law for tech, privacy and regulation.", color: "#4f46e5" },
    ],
  },
  "Design & Architecture": {
    color: "#14b8a6",
    pathways: [
      { id: "DA-01", name: "Architecture", intensity: 7, employment: 7, higherStudy: 7, keywords: /architect|building|design studio|construction|structure/i, courseWords: ["architecture", "architectural"], blurb: "Design buildings people love to use.", color: "#14b8a6" },
      { id: "DA-02", name: "Interior & Spatial Design", intensity: 4.5, employment: 6, higherStudy: 5, keywords: /interior|spatial|furniture|lighting/i, courseWords: ["interior", "spatial"], blurb: "Shape the spaces we live and work in.", color: "#0d9488" },
      { id: "DA-03", name: "Industrial & Product Design", intensity: 6.5, employment: 6, higherStudy: 5, keywords: /industrial design|product|prototyp|manufactur|materials/i, courseWords: ["industrial design", "product design"], blurb: "Design the products in everyone's hands.", color: "#f97316" },
      { id: "DA-04", name: "UX, UI & Communication Design", intensity: 5, employment: 8, higherStudy: 5, keywords: /\bux\b|\bui\b|interaction|user|graphic|communication design|visual|typograph|digital design/i, courseWords: ["design", "communication design", "digital media"], blurb: "Design digital experiences and visual identities.", color: "#d946ef" },
      { id: "DA-05", name: "Urban Planning & Landscape", intensity: 5.5, employment: 7, higherStudy: 7, keywords: /urban|planning|landscape|city|property|environment/i, courseWords: ["urban", "planning", "landscape"], blurb: "Plan better cities and landscapes.", color: "#22c55e" },
      { id: "DA-06", name: "Fashion & Textiles", intensity: 3.5, employment: 5, higherStudy: 5, keywords: /fashion|textile|garment|apparel|merchandis/i, courseWords: ["fashion", "textile"], blurb: "Create and run fashion from idea to store.", color: "#ec4899" },
    ],
  },
  "Creative Arts & Media": {
    color: "#d946ef",
    pathways: [
      { id: "CA-01", name: "Journalism & Writing", intensity: 2.5, employment: 5, higherStudy: 6, keywords: /journalism|writing|editing|publishing|news|media/i, courseWords: ["journalism", "writing", "communication"], blurb: "Report, write and tell true stories.", color: "#d946ef" },
      { id: "CA-02", name: "Film, Screen & Animation", intensity: 5.5, employment: 5, higherStudy: 5, keywords: /film|screen|cinema|animation|video|visual effects|production/i, courseWords: ["film", "screen", "animation"], blurb: "Make films, series and animation.", color: "#a855f7" },
      { id: "CA-03", name: "Music & Sound", intensity: 4.5, employment: 4, higherStudy: 6, keywords: /music|sound|audio|composition|performance/i, courseWords: ["music", "audio", "sound"], blurb: "Perform, compose and produce sound.", color: "#8b5cf6" },
      { id: "CA-04", name: "Visual & Performing Arts", intensity: 2.5, employment: 4, higherStudy: 6, keywords: /fine art|visual art|painting|sculpture|theatre|dance|drama|performance|photograph/i, courseWords: ["fine art", "arts", "theatre", "dance", "photography"], blurb: "Create art, theatre and performance.", color: "#ec4899" },
      { id: "CA-05", name: "Communication & Public Relations", intensity: 2.5, employment: 7, higherStudy: 5, keywords: /public relations|communication|advertising|media|strategic/i, courseWords: ["communication", "public relations", "media"], blurb: "Shape messages for organisations and causes.", color: "#f43f5e" },
      { id: "CA-06", name: "Games & Interactive Media", intensity: 7, employment: 6, higherStudy: 5, keywords: /games|interactive|virtual|mixed reality|digital media/i, courseWords: ["games", "interactive media"], blurb: "Design games and interactive worlds.", color: "#6366f1" },
    ],
  },
  Education: {
    color: "#22c55e",
    pathways: [
      { id: "ED-01", name: "Early Childhood Education", intensity: 2.5, employment: 9, higherStudy: 5, keywords: /early childhood|infant|play|early years/i, courseWords: ["early childhood"], blurb: "Teach and care for the youngest learners.", color: "#22c55e" },
      { id: "ED-02", name: "Primary Teaching", intensity: 3.5, employment: 9, higherStudy: 5, keywords: /primary|literacy|numeracy|curriculum/i, courseWords: ["primary", "education"], blurb: "Teach every subject to primary students.", color: "#16a34a" },
      { id: "ED-03", name: "Secondary Teaching", intensity: 5, employment: 9, higherStudy: 6, keywords: /secondary|teaching|pedagog|curriculum/i, courseWords: ["secondary", "teaching", "education"], blurb: "Teach your specialist subjects to teenagers.", color: "#15803d" },
      { id: "ED-04", name: "Inclusive & Special Education", intensity: 3, employment: 8, higherStudy: 6, keywords: /inclusive|special|disability|diverse learners/i, courseWords: ["inclusive", "special education"], blurb: "Support learners with diverse needs.", color: "#84cc16" },
      { id: "ED-05", name: "Educational Leadership & Learning Design", intensity: 4, employment: 7, higherStudy: 7, keywords: /leadership|learning design|instructional|policy|adult learning|digital learning/i, courseWords: ["education", "learning design"], blurb: "Design learning and lead schools.", color: "#0d9488" },
    ],
  },
  "Science & Maths": {
    color: "#3b82f6",
    pathways: [
      { id: "SC-01", name: "Biological & Life Sciences", intensity: 6.5, employment: 6, higherStudy: 9, keywords: /biolog|ecology|genetic|zoolog|botany|microbiolog|cell/i, courseWords: ["biological", "biology", "life science", "zoology"], blurb: "Study living things from cells to ecosystems.", color: "#22c55e" },
      { id: "SC-02", name: "Chemistry", intensity: 8, employment: 6, higherStudy: 9, keywords: /chemi|organic|inorganic|analytical|spectroscop/i, courseWords: ["chemistry"], blurb: "Understand and create new molecules and materials.", color: "#84cc16" },
      { id: "SC-03", name: "Physics & Astronomy", intensity: 9.5, employment: 6, higherStudy: 9, keywords: /physics|quantum|astro|optics|electromagnet|relativity/i, courseWords: ["physics", "astronomy"], blurb: "From particles to galaxies.", color: "#6366f1" },
      { id: "SC-04", name: "Environmental & Earth Science", intensity: 6, employment: 7, higherStudy: 8, keywords: /environment|earth|geolog|climate|ocean|conservation|ecolog|sustainab/i, courseWords: ["environmental", "earth science", "geology", "marine"], blurb: "Understand the planet and protect it.", color: "#10b981" },
      { id: "SC-05", name: "Mathematics & Statistics", intensity: 9.5, employment: 8, higherStudy: 9, keywords: /mathemat|statistic|calculus|algebra|probability|modelling|analysis/i, courseWords: ["mathematics", "statistics", "actuarial"], blurb: "Prove, model and predict with numbers.", color: "#3b82f6" },
      { id: "SC-06", name: "Food & Agricultural Science", intensity: 6, employment: 7, higherStudy: 6, keywords: /food|agricultur|crop|animal science|soil|horticult/i, courseWords: ["agriculture", "food science", "agricultural"], blurb: "Feed the world sustainably.", color: "#f59e0b" },
    ],
  },
  "Arts & Humanities": {
    color: "#e11d48",
    pathways: [
      { id: "AH-01", name: "History & Culture", intensity: 1.5, employment: 4, higherStudy: 8, keywords: /histor|cultur|heritage|archaeolog|indigenous/i, courseWords: ["history", "archaeology", "cultural"], blurb: "Understand the past to explain the present.", color: "#e11d48" },
      { id: "AH-02", name: "Languages & Linguistics", intensity: 3, employment: 6, higherStudy: 7, keywords: /language|linguistic|translation|interpreting|chinese|japanese|french|spanish|german/i, courseWords: ["languages", "linguistics", "translation"], blurb: "Master languages and how they work.", color: "#f43f5e" },
      { id: "AH-03", name: "Politics & International Relations", intensity: 3, employment: 6, higherStudy: 8, keywords: /politic|international relations|government|diplomacy|policy|global/i, courseWords: ["politics", "international relations", "international studies", "global studies"], blurb: "Power, policy and how the world is governed.", color: "#be123c" },
      { id: "AH-04", name: "Sociology & Social Work", intensity: 2.5, employment: 8, higherStudy: 6, keywords: /sociolog|social work|community|welfare|youth|social policy/i, courseWords: ["social work", "sociology", "social science", "community"], blurb: "Support communities and change society.", color: "#fb7185" },
      { id: "AH-05", name: "Philosophy & Ethics", intensity: 3.5, employment: 4, higherStudy: 9, keywords: /philosoph|ethic|logic|reasoning/i, courseWords: ["philosophy"], blurb: "Think clearly about the hardest questions.", color: "#9f1239" },
      { id: "AH-06", name: "Anthropology & Human Geography", intensity: 3, employment: 5, higherStudy: 8, keywords: /anthropolog|geograph|human|culture|society/i, courseWords: ["anthropology", "geography"], blurb: "Study people, places and cultures.", color: "#fda4af" },
    ],
  },
};

export const FIELDS = Object.keys(AREAS);
export const fieldColor = (area: string) => AREAS[area]?.color ?? "#64748b";
export const PATHWAYS: Pathway[] = Object.entries(AREAS).flatMap(([area, v]) => v.pathways.map((p) => ({ ...p, area })));
/** The framework's own 12 Computing pathways (TBL-03). */
export const COMPUTING = PATHWAYS.filter((p) => p.area === "Computing & IT");
export const pathwaysFor = (area: string) => PATHWAYS.filter((p) => p.area === area);
export const pathwayById = (id: string) => PATHWAYS.find((p) => p.id === id);
