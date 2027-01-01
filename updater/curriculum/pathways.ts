// The 12 proposed career pathways (TBL-03) and the MCDA weights (TBL-04) from
// "Strategic Academic Pathway Planning for BCS Students" (JAE, R2, Dec 2026).
// Employment and higher-study ratings are illustrative planning defaults, as the
// framework states; every student can change them.

export type CriterionId = "passion" | "career" | "aptitude" | "employment" | "coding" | "higherStudy";

export const CRITERIA: { id: CriterionId; label: string; weight: number; help: string }[] = [
  { id: "passion", label: "Passion and interest", weight: 0.3, help: "How much you enjoy this area" },
  { id: "career", label: "Career aspirations", weight: 0.25, help: "How much you want to work in it" },
  { id: "aptitude", label: "Aptitude and existing competencies", weight: 0.15, help: "How good you already are at it" },
  { id: "employment", label: "Employment opportunities", weight: 0.15, help: "Illustrative default; adjust to your market" },
  { id: "coding", label: "Preferred coding intensity", weight: 0.1, help: "Worked out from your coding preference" },
  { id: "higherStudy", label: "Higher education prospects", weight: 0.05, help: "Illustrative default; adjust to your plans" },
];

export type Weights = Record<CriterionId, number>;
export const DEFAULT_WEIGHTS: Weights = Object.fromEntries(CRITERIA.map((c) => [c.id, c.weight])) as Weights;

export interface Pathway {
  id: string;
  name: string;
  intensityLabel: "Very high" | "High" | "Moderate to high" | "Moderate" | "Low to moderate";
  /** Coding intensity on the same 0-10 scale as the student's preference. */
  intensity: number;
  employment: number;
  higherStudy: number;
  /** Words in subject titles that relate to this pathway. */
  keywords: RegExp;
  /** Names of majors/minors (any university) that lead to this pathway. */
  streams: RegExp;
  blurb: string;
  color: string;
}

const I = { "Very high": 9.5, High: 8, "Moderate to high": 6.5, Moderate: 5, "Low to moderate": 3 } as const;

export const PATHWAYS: Pathway[] = [
  { id: "CP-01", name: "AI & ML", intensityLabel: "Very high", intensity: I["Very high"], employment: 8, higherStudy: 8, keywords: /artificial intelligence|machine learning|deep learning|intelligent|neural|robot|autonomous|genai|generative|decision making|\bai\b/i, streams: /artificial intelligence|machine learning|\bai\b/i, blurb: "Build systems that learn, predict and decide.", color: "#8b5cf6" },
  { id: "CP-02", name: "Data Science", intensityLabel: "High", intensity: I.High, employment: 8, higherStudy: 8, keywords: /data science|semi-structured|unstructured|analytics|practical data|big data|data mining/i, streams: /data science/i, blurb: "Turn messy data into models and answers.", color: "#06b6d4" },
  { id: "CP-03", name: "Data Analysis & BI", intensityLabel: "Moderate", intensity: I.Moderate, employment: 8, higherStudy: 6, keywords: /statistic|visualisation|visualization|linear models|multivariate|forecasting|time series|bayesian|categorical|optimisation for decision|database|business intelligence|data analysis/i, streams: /data analy|statistic|business intelligence/i, blurb: "Explain what the numbers mean for decisions.", color: "#0ea5e9" },
  { id: "CP-04", name: "Cybersecurity Engineering", intensityLabel: "Moderate to high", intensity: I["Moderate to high"], employment: 9, higherStudy: 6, keywords: /security|cyber|forensic|attack|incidence|incident|net-centric|network|secure|penetration/i, streams: /cyber security|cybersecurity|security/i, blurb: "Defend systems and hunt down attackers.", color: "#ef4444" },
  { id: "CP-05", name: "Cyber Assurance, Risk & Compliance", intensityLabel: "Low to moderate", intensity: I["Low to moderate"], employment: 7, higherStudy: 7, keywords: /governance|assurance|risk|compliance|security testing|audit|forensic|legal|law|ethic|privacy/i, streams: /assurance|governance|risk|compliance/i, blurb: "Keep organisations safe, audited and compliant.", color: "#f97316" },
  { id: "CP-06", name: "Cloud Computing & Infrastructure", intensityLabel: "Moderate to high", intensity: I["Moderate to high"], employment: 9, higherStudy: 5, keywords: /cloud|operating systems|network|infrastructure|internet of things|distributed|systems architecture|devops/i, streams: /cloud|infrastructure|network/i, blurb: "Run the platforms everything else depends on.", color: "#3b82f6" },
  { id: "CP-07", name: "Enterprise Systems Development", intensityLabel: "High", intensity: I.High, employment: 8, higherStudy: 5, keywords: /software|full stack|web|database|enterprise|mobile|application development|testing|requirements|architecture|usability|further programming|iphone|ios/i, streams: /enterprise|software engineering|software development|web/i, blurb: "Design and ship the software businesses run on.", color: "#10b981" },
  { id: "CP-08", name: "Advanced Computer Science", intensityLabel: "Very high", intensity: I["Very high"], employment: 7, higherStudy: 9, keywords: /algorithm|computing theory|operating systems|theory|compiler|computation|advanced programming|parallel|concurrent/i, streams: /advanced computer science|computer science|theory/i, blurb: "Go deep on algorithms, theory and systems.", color: "#6366f1" },
  { id: "CP-09", name: "Creative Computing", intensityLabel: "Moderate to high", intensity: I["Moderate to high"], employment: 6, higherStudy: 6, keywords: /games|mixed reality|virtual reality|creative|\bui\b|\bux\b|interaction|media|animation|fashion ai|art\b|design/i, streams: /creative|games|media|design/i, blurb: "Make games, XR and interactive experiences.", color: "#d946ef" },
  { id: "CP-10", name: "Blockchain Technologies", intensityLabel: "High", intensity: I.High, employment: 5, higherStudy: 6, keywords: /blockchain|digital economy|electronic commerce|crypto|distributed ledger/i, streams: /blockchain/i, blurb: "Build decentralised apps and digital economies.", color: "#f59e0b" },
  { id: "CP-11", name: "Bioinformatics", intensityLabel: "High", intensity: I.High, employment: 6, higherStudy: 8, keywords: /biolog|bioinformatic|genetic|genomic|cell|biochem|health|medical/i, streams: /bioinformatic|biolog|health/i, blurb: "Use computing to decode biology and health.", color: "#22c55e" },
  { id: "CP-12", name: "Business Analysis & Technology Management", intensityLabel: "Low to moderate", intensity: I["Low to moderate"], employment: 8, higherStudy: 6, keywords: /innovation|business|entrepreneur|digital fluency|future of work|economy|management|requirements|project|professional|usability|digital innovation/i, streams: /business|innovation|management|digital innovation/i, blurb: "Bridge people, process and technology.", color: "#64748b" },
];

export const pathwayById = (id: string) => PATHWAYS.find((p) => p.id === id)!;
