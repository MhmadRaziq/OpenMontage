import { textbookRepository } from "../server/curriculum/textbook.ts";

try {
  const stamp = textbookRepository().activate();
  console.log(`Activated ${stamp.bookEditionId} with ${stamp.lessons.length} reviewed lessons.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Pilot activation failed");
  process.exitCode = 1;
}
