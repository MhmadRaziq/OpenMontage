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
import { christianSubjectProfile } from "./subjects/christian.ts";
import { subjectPracticalTrainingSubjectProfile } from "./subjects/subject-practical-training.ts";
import { subjectSpecializationMobileApplicationsSubjectProfile } from "./subjects/subject-specialization-mobile-applications.ts";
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
    christian: christianSubjectProfile,
    "subject-practical-training": subjectPracticalTrainingSubjectProfile,
    "subject-specialization-mobile-applications": subjectSpecializationMobileApplicationsSubjectProfile,
    // Science sub-disciplines share the science profile
    biology: scienceSubjectProfile,
    physics: scienceSubjectProfile,
    chemistry: scienceSubjectProfile,
    general_science: scienceSubjectProfile,
    // Vocational theory subjects share the vocational profile
    "subject-ac224dd8b71338b33ddb": vocationalSubjectProfile,
    "subject-d3230df5f7c49acbd323": vocationalSubjectProfile,
    "subject-5a205e6d436becd462c8": vocationalSubjectProfile,
    "subject-8622120952c7ab73e370": vocationalSubjectProfile,
    "subject-715534be58a273da4492": vocationalSubjectProfile,
    // Islamic studies specializations share the islamic profile
    "subject-116f8b608fefaa19e65b": islamicSubjectProfile,
    "subject-2a06f2b4bbadd97ab915": islamicSubjectProfile,
    "subject-89e9bbdb02451753e9f4": islamicSubjectProfile,
    "subject-e47d1ee7e1a08300ce63": islamicSubjectProfile,
    "subject-6bf5da66b8ac5e54ac17": islamicSubjectProfile,
    // Humanities/social studies specializations share the social_studies profile
    "subject-f0634f190bb7bd1850f3": socialStudiesSubjectProfile,
    "subject-1b1f75b72d02779f4f9c": socialStudiesSubjectProfile,
    "subject-5dd5f9e3508fafea6dfc": socialStudiesSubjectProfile,
    // Arabic language specializations share the arabic profile
    "subject-d36fb72ce916b7ab6b27": arabicSubjectProfile,
    "subject-c1d3278f4d1df2ee8165": arabicSubjectProfile,
    // Remaining catalog subjects resolved by title evidence (Phase D)
    "subject-aad37fef17ca931970cd": socialStudiesSubjectProfile,
    "subject-d6da6ead696903188955": socialStudiesSubjectProfile,
    "subject-2210aff562127cf1143b": technologySubjectProfile,
    "subject-2eef2203b6eac974f526": islamicSubjectProfile,
    "subject-768378d07994a863f544": scienceSubjectProfile,
  },
};
