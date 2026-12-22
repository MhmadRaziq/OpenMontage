/**
 * Explicit, reviewed outcomes for the Quality Engine's emitted rule codes.
 *
 * BLOCK is reserved for structural integrity, source integrity, answer-key,
 * marks, and required-contract failures. AUTO_FIX codes are deterministic
 * local edits and are recorded in `autoFixes`, never as blocking findings.
 * Everything else is advisory: warnings stay on the saved DRAFT for teacher
 * review. New or unknown codes default to WARNING until deliberately reviewed.
 */
export type QualityRuleDisposition = "BLOCK" | "AUTO_FIX" | "WARNING";

const blockingRules = new Set([
  "answer_key_incomplete",
  "answer_not_in_options",
  "assessment_rule_marks_mismatch",
  "broken_or_empty_text",
  "document_subtype_mismatch",
  "duplicate_item_identity",
  "duplicate_section_identity",
  "empty_assessment",
  "evidence_page_mismatch",
  "invalid_mcq_options",
  "invalid_marks",
  "invalid_section_duration",
  "invalid_true_false_answer",
  "item_answer_key_incomplete",
  "item_marks_mismatch",
  "lesson_plan_duration",
  "lesson_plan_roles",
  "lesson_plan_structure",
  "lesson_scope_mismatch",
  "marks_total_mismatch",
  "missing_evidence",
  "missing_page_citations",
  "missing_source_lesson",
  "pack_scope_mismatch",
  "practical_assessment_structure",
  "requested_question_mix_mismatch",
  "source_lesson_mismatch",
  "source_page_not_allowed",
  "unknown_section_question",
  "unsupported_evidence",
] as const);

const autoFixRules = new Set([
  "whitespace_normalized",
  "duplicate_evidence_removed",
  "answer_option_canonicalized",
  "declared_marks_reconciled",
] as const);

const advisoryRules = new Set([
  "answer_semantics_requires_review",
  "arabic_wording_review",
  "assessment_validator_warning",
  "duplicate_question",
  "grade_difficulty_requires_review",
  "grade_readability_review",
  "item_answer_semantics_requires_review",
  "learned_preferences_not_applied",
  "limited_question_diversity",
  "near_duplicate_question",
  "print_font_risk",
  "print_overflow_risk",
  "repeated_concept_demand",
  "requested_approach_mismatch",
  "requested_difficulty_mismatch",
  "requested_duration_mismatch",
  "semantic_grounding_requires_review",
  "unknown_difficulty",
  "unknown_print_break",
  "unsupported_claims_require_source_review",
] as const);

export function qualityRuleDisposition(code: string): QualityRuleDisposition {
  if ((blockingRules as ReadonlySet<string>).has(code)) return "BLOCK";
  if ((autoFixRules as ReadonlySet<string>).has(code)) return "AUTO_FIX";
  if ((advisoryRules as ReadonlySet<string>).has(code)) return "WARNING";
  // Unknown/future codes intentionally share the non-blocking outcome until
  // they are deliberately reviewed and added to one of the explicit sets.
  return "WARNING";
}
