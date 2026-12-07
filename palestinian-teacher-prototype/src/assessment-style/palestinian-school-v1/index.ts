import { palestinianSchoolBaseProfile } from "./base.ts";
import { grades1To4Profile } from "./grade-bands/grades-1-4.ts";
import { grades5To7Profile } from "./grade-bands/grades-5-7.ts";
import { grades8To10Profile } from "./grade-bands/grades-8-10.ts";
import { grades11To12Profile } from "./grade-bands/grades-11-12.ts";
import { worksheetDocumentProfile } from "./document-types/worksheet.ts";
import { quizDocumentProfile } from "./document-types/quiz.ts";
import { monthlyExamDocumentProfile } from "./document-types/monthly-exam.ts";
import { midtermExamDocumentProfile } from "./document-types/midterm-exam.ts";
import { finalExamDocumentProfile } from "./document-types/final-exam.ts";
import { scienceSubjectProfile } from "./subjects/science.ts";
import { mathematicsSubjectProfile } from "./subjects/mathematics.ts";
import { arabicSubjectProfile } from "./subjects/arabic.ts";
import { englishSubjectProfile } from "./subjects/english.ts";
import { islamicSubjectProfile } from "./subjects/islamic.ts";
import { socialStudiesSubjectProfile } from "./subjects/social-studies.ts";
import { technologySubjectProfile } from "./subjects/technology.ts";
import { vocationalSubjectProfile } from "./subjects/vocational.ts";
import { practicalTrainingSubjectProfile } from "./subjects/practical-training.ts";
import type { AssessmentStyleProfile } from "../types.ts";

export const palestinianSchoolV1: AssessmentStyleProfile = {
  version: palestinianSchoolBaseProfile.version,
  base: palestinianSchoolBaseProfile,
  gradeBands: {
    "grades-1-4": grades1To4Profile,
    "grades-5-7": grades5To7Profile,
    "grades-8-10": grades8To10Profile,
    "grades-11-12": grades11To12Profile,
  },
  documentTypes: {
    worksheet: worksheetDocumentProfile,
    quiz: quizDocumentProfile,
    monthly_exam: monthlyExamDocumentProfile,
    midterm_exam: midtermExamDocumentProfile,
    final_exam: finalExamDocumentProfile,
  },
  subjects: {
    science: scienceSubjectProfile,
    mathematics: mathematicsSubjectProfile,
    arabic: arabicSubjectProfile,
    english: englishSubjectProfile,
    islamic: islamicSubjectProfile,
    social_studies: socialStudiesSubjectProfile,
    technology: technologySubjectProfile,
    vocational: vocationalSubjectProfile,
    practical_training: practicalTrainingSubjectProfile,
  },
};
