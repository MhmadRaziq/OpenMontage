import test from 'node:test';
import assert from 'node:assert/strict';
import { textbookRepository } from '../server/curriculum/textbook.ts';
import { readReconstruction, readReviewReconstruction } from '../server/curriculum/reconstruction-dev.ts';
import { pageApproved } from '../server/curriculum/text-review.ts';

test('page 9 review candidate uses the existing general layout without changing generation reconstruction or approvals', () => {
  const repo = textbookRepository();
  const page = repo.audited[8];
  const old = readReconstruction(repo.source.bookEditionId, page)!;
  const review = readReviewReconstruction(repo.source.bookEditionId, page)!;
  assert.notEqual(old.reconstructedTextHash, review.reconstructedTextHash);
  assert.equal(review.reconstructedTextHash, '90245f339334fbfaca613a9c15ce3856aa2eab92f98eb08908e9ddd532ff8793');
  assert.match(review.reconstructedText, /^٣- لماذا تكون مياه البِرَك عكرة ومخضّرة في فصل الصيف؟/u);
  assert.equal(Array.from(review.reconstructedText).filter(c=>/\p{M}/u.test(c)).length,75);
  assert.doesNotMatch(review.reconstructedText,/(?:^|\s)\p{M}/u);
  assert.equal(pageApproved(page),page.reviewStatus === 'HUMAN_REVIEWED');
  assert.equal(repo.approvals['lesson-01-01'].status,'HUMAN_REVIEWED');
  assert.equal(repo.activationReady(),false);
  assert.equal(repo.activeSources().length,0);
  const page8=repo.audited[7];
  assert.equal(repo.fingerprint(page8),'e4a24230abb511af099e3d5f532ba9049815600b4bc1e44d92debbd668060b28');
  assert.equal(pageApproved(page8),true);
  assert.equal(readReviewReconstruction(repo.source.bookEditionId,repo.audited[11])?.structuredCandidate?.physicalPage,12);
  assert.equal(readReviewReconstruction(repo.source.bookEditionId,repo.audited[12])?.structuredCandidate?.physicalPage,13);
  const page14Review = readReviewReconstruction(repo.source.bookEditionId,repo.audited[13]);
  assert.equal(page14Review?.structuredCandidate?.version, 'structured_v2');
  assert.equal(page14Review?.structuredCandidate?.physicalPage, 14);
});
