// One shared set of study areas so "similar courses" works across universities.
const AREAS: [string, RegExp][] = [
  ["Computing & IT", /comput|software|information technology|cyber|data science|\bit\b|games|artificial intelligence/i],
  ["Engineering", /engineer/i],
  ["Health & Medicine", /nursing|medic|health|pharma|biomedical|osteopath|chiropractic|physio|optom|dental|midwif|psycholog|nutrition|exercise|sport|radiation|podiatry|speech/i],
  ["Law", /\blaws?\b|legal|justice|criminolog/i],
  ["Business & Economics", /business|commerce|accounting|economic|finance|management|marketing|property|actuarial|logistics/i],
  ["Design & Architecture", /design|architect|landscape|interior|fashion|urban|planning/i],
  ["Creative Arts & Media", /fine arts|music|art\b|arts \(|creative|media|communication|journalism|film|screen|photograph|animation|performance|dance|writing/i],
  ["Education", /education|teaching/i],
  ["Science & Maths", /science|mathemat|physics|chemistry|biolog|environment|statistic|geograph|aviation/i],
  ["Arts & Humanities", /\barts\b|humanit|languages|asian|international|politic|philosoph|histor|social|global|pacific|māori|maori/i],
];

export function studyAreaFor(title: string): string {
  return AREAS.find(([, re]) => re.test(title))?.[0] ?? "Other";
}

export const STUDY_AREAS = [...AREAS.map(([a]) => a), "Other"];
