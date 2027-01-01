import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { scorePathways, weightedScore } from "../curriculum/mcda.ts";
import { planRoadmaps } from "../curriculum/optimizer.ts";
import { COMPUTING, PATHWAYS, pathwaysFor } from "../curriculum/pathways.ts";
import { parseRmitPlan } from "../curriculum/rmitPlan.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(here, "fixtures", "rmit-bp094p23-plan.html"), "utf8");
const URL_ = "https://www.rmit.edu.au/study-with-us/levels-of-study/undergraduate-study/bachelor-degrees/bachelor-of-computer-science-bp094/bp094p23auscy";
const plan = parseRmitPlan(html, URL_, { universityId: "Q1057890", programCode: "BP094", title: "Bachelor of Computer Science" })!;

describe("MCDA (framework section 5)", () => {
  it("reproduces the worked example: Path A (AI) = 6.35, Path B (assurance) = 8.45", () => {
    expect(weightedScore({ passion: 6, career: 7, aptitude: 6, employment: 8, coding: 3, higherStudy: 8 }).score).toBe(6.35);
    expect(weightedScore({ passion: 9, career: 9, aptitude: 8, employment: 7, coding: 9, higherStudy: 7 }).score).toBe(8.45);
  });
  it("normalises weights and derives coding fit from the student's preference", () => {
    const scores = scorePathways({ ratings: { "CP-01": { passion: 6, career: 7, aptitude: 6 }, "CP-05": { passion: 9, career: 9, aptitude: 8 } }, codingPreference: 2.5 });
    const ai = scores.find((s) => s.pathway.id === "CP-01")!;
    const assurance = scores.find((s) => s.pathway.id === "CP-05")!;
    expect(ai.ratings.coding).toBe(3);
    expect(assurance.ratings.coding).toBe(9.5);
    expect(assurance.score).toBeGreaterThan(ai.score);
    expect(scores[0].pathway.id).toBe("CP-05");
    expect(COMPUTING).toHaveLength(12);
    expect(new Set(PATHWAYS.map((p) => p.id)).size).toBe(PATHWAYS.length);
    expect(pathwaysFor("Health & Medicine").length).toBeGreaterThanOrEqual(6);
  });
});

describe("RMIT BP094P23 curriculum extraction", () => {
  it("reads the real plan: 288 CP, 3 years, 3 majors, 12 minors", () => {
    expect(plan.totalCp).toBe(288);
    expect(plan.years).toBe(3);
    expect(plan.sections.filter((s) => s.kind === "major").map((s) => s.name)).toEqual(["Advanced Computer Science", "Cyber Security", "Enterprise Systems Development"]);
    expect(plan.sections.filter((s) => s.kind === "minor")).toHaveLength(12);
    const y1 = plan.sections.find((s) => s.year === 1)!;
    expect(y1.blocks[0].subjects!.map((s) => s.code)).toEqual(["COSC2801", "COSC2803", "MATH2466", "COSC2802", "COSC2804", "MATH2411"]);
    expect(y1.blocks[0].subjects!.find((s) => s.code === "COSC2803")!.cp).toBe(24);
  });
});

describe("Subject selection and six-semester roadmap (sections 6 and 10)", () => {
  const assuranceStudent = scorePathways({ ratings: { "CP-05": { passion: 9, career: 9, aptitude: 8 }, "CP-04": { passion: 7, career: 7, aptitude: 6 }, "CP-01": { passion: 4, career: 4, aptitude: 4 } }, codingPreference: 2.5 });
  const roadmaps = planRoadmaps(plan, assuranceStudent, 2.5);

  it("produces valid alternative roadmaps that pass every hard check", () => {
    expect(roadmaps.length).toBeGreaterThanOrEqual(2);
    for (const r of roadmaps) {
      expect(r.valid).toBe(true);
      expect(r.totalCp).toBe(288);
      expect(r.semesters.map((s) => s.cp)).toEqual([48, 48, 48, 48, 48, 48]);
    }
  });
  it("keeps compulsory programming even for a low-coding student", () => {
    const codes = roadmaps[0].selected.map((s) => s.subject.code);
    for (const c of ["COSC2801", "COSC2803", "COSC2802", "COSC2804"]) expect(codes).toContain(c);
  });
  it("steers an assurance-minded student toward security and assurance streams", () => {
    expect(roadmaps[0].combination.label).toMatch(/Cyber|Assurance|Security/);
  });
  it("puts Java/C++ in year 1 and the project in year 3", () => {
    const sem = (code: string) => roadmaps[0].selected.find((s) => s.subject.code === code)!.semester;
    expect(sem("COSC2801")).toBeLessThanOrEqual(2);
    expect(sem("COSC2408")).toBeGreaterThanOrEqual(5);
  });
  it("an AI-minded student gets an AI/ML stream", () => {
    const ai = scorePathways({ ratings: { "CP-01": { passion: 10, career: 9, aptitude: 8 }, "CP-02": { passion: 7, career: 7, aptitude: 7 } }, codingPreference: 9 });
    const r = planRoadmaps(plan, ai, 9)[0];
    expect(r.valid).toBe(true);
    expect(r.combination.label).toMatch(/Artificial Intelligence|Advanced Computer Science|Data Science/);
  });
});
