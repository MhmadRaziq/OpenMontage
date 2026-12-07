import { textbookRepository } from "../server/curriculum/textbook.ts";
import { registerGroundingSource } from "../server/curriculum/lesson-grounding-source.ts";

const repository = textbookRepository();
const lesson = repository.lessons.find((entry) => entry.id === "lesson-01-01");
if (!lesson || repository.approvals[lesson.id]?.status !== "HUMAN_REVIEWED") {
  console.error("Lesson source registration requires the approved lesson boundary and page reviews.");
  process.exitCode = 1;
} else {
  const descriptor = registerGroundingSource(repository.source, lesson,
    `curriculum-data/catalog/lesson-spans/${repository.source.bookEditionId}/lesson-source`);
  console.log(JSON.stringify({ sourceId: descriptor.sourceId, lessonId: descriptor.lessonId,
    pages: descriptor.physicalPages, authority: descriptor.authority, ocrCount: descriptor.ocr.transcriptionCount,
    imageCount: descriptor.providerImages.imageCount, profile: descriptor.providerImages.profile,
    estimatedInputTokens: descriptor.estimatedInputTokens, rightsStatus: descriptor.rightsStatus }, null, 2));
}
