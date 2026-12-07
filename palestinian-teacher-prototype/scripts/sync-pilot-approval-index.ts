import { join } from "node:path";
import { textbookRepository } from "../server/curriculum/textbook.ts";
import { saveReviewSummaries } from "../server/curriculum/text-review.ts";

const repo = textbookRepository();
saveReviewSummaries(join("curriculum-data/catalog/lesson-spans", repo.source.bookEditionId), repo.audited, repo.approvals);
