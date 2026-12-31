// One shared set of study areas so "similar courses" works across universities.
// Keywords cover English plus common Spanish, Portuguese, French, German and Italian words.
const AREAS: [string, RegExp][] = [
  ["Computing & IT", /comput|software|information technology|cyber|data science|\bit\b|games|artificial intelligence|inform[aá]tica|informatique|informatik|ciencia de datos|telecomunicaci/i],
  ["Engineering", /engineer|ingenier|engenharia|ingénieur|ingenieur/i],
  ["Health & Medicine", /nursing|medic|health|salud|saúde|enfermer|logopedia|pharma|biomedical|osteopath|chiropractic|physio|optom|dental|midwif|psycholog|psicolog|nutrition|exercise|sport|radiation|podiatry|speech/i],
  ["Law", /\blaws?\b|legal|justice|criminolog|derecho|direito|\bdroit\b|\brecht|giurisprudenza/i],
  ["Business & Economics", /business|commerce|accounting|econom|finance|management|marketing|property|actuarial|logistics|administraci|contabil|turismo|tourism|empresa/i],
  ["Design & Architecture", /design|diseño|architect|arquitect|landscape|interior|fashion|urban|planning/i],
  ["Creative Arts & Media", /fine arts|music|música|\bart\b|arts \(|creative|media|communication|comunicaci|periodismo|journalism|film|screen|photograph|animation|performance|dance|writing/i],
  ["Education", /education|teaching|educaci|educação|enseignement|pädagog|magisterio/i],
  ["Science & Maths", /science|ciencia|ciência|mathemat|matem|physics|física|chemistry|química|biolog|environment|ambient|statistic|geograph|aviation/i],
  ["Arts & Humanities", /\barts\b|\bartes\b|humanit|humanidades|languages|lenguas|asian|international|politic|philosoph|filosof|histor|social|global|pacific|māori|maori|antropolog|anthropolog/i],
];

export function studyAreaFor(title: string): string {
  return AREAS.find(([, re]) => re.test(title))?.[0] ?? "Other";
}

export const STUDY_AREAS = [...AREAS.map(([a]) => a), "Other"];

/** One colour per study area (used for chips, card glows and the course page header). */
export const AREA_COLORS: Record<string, string> = {
  "Computing & IT": "#06b6d4",
  Engineering: "#f97316",
  "Health & Medicine": "#ec4899",
  Law: "#8b5cf6",
  "Business & Economics": "#f59e0b",
  "Design & Architecture": "#14b8a6",
  "Creative Arts & Media": "#d946ef",
  Education: "#22c55e",
  "Science & Maths": "#3b82f6",
  "Arts & Humanities": "#e11d48",
  Other: "#64748b",
};
export const areaColor = (area: string) => AREA_COLORS[area] ?? AREA_COLORS.Other;
