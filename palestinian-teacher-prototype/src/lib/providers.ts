import {runGenerationQuality} from './generation-quality.ts';
import { scopeSnapshot } from "../data/curriculum.ts";
import type { Artifact } from "../types.ts";
import { GenerationError } from "./generation-contract.ts";
import type {
  GenerationInput,
  GenerationProvider,
} from "./generation-contract.ts";
import { generateArtifact } from "./generation.ts";

export class MockGenerationProvider implements GenerationProvider {
  async generate(input: GenerationInput, school: string): Promise<Artifact> {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return runGenerationQuality(generateArtifact(
      input.task,
      scopeSnapshot(input.selection, input.config.lessonIds),
      input.config,
      school,
    ), {config:input.config,lessonIds:input.config.lessonIds,documentType:input.documentType});
  }
}
export class RemoteGenerationProvider implements GenerationProvider {
  async generate(input: GenerationInput, school: string): Promise<Artifact> {
    let response: Response;
    try {
      response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(75_000),
      });
    } catch (error) {
      throw new GenerationError(
        error instanceof Error && error.name === "TimeoutError"
          ? "ai_timeout"
          : "network_error",
      );
    }
    if (!response.headers.get("content-type")?.includes("application/json"))
      throw new GenerationError("backend_unavailable");
    const result = await response.json().catch(() => null);
    if (!response.ok)
      throw new GenerationError(result?.error || "backend_unavailable");
    if (
      !result?.id ||
      !result.scope ||
      result.type !== input.task ||
      result.generationMeta?.mode !== "real" ||
      !Array.isArray(result.questions) ||
      !Array.isArray(result.sections)
    )
      throw new GenerationError("invalid_output");
    return { ...result, schoolName: school };
  }
}
export const failureMessage: Record<string, string> = {
  backend_unavailable: "خدمة الإنشاء غير متاحة الآن.",
  ai_timeout: "استغرقت خدمة الإنشاء وقتاً أطول من المتوقع.",
  invalid_output: "لم يصل مستند صالح للتحرير.",
  OUTPUT_LIMIT_EXCEEDED: "تعذر إكمال إنشاء المحتوى. لم يُحفظ مستند جديد.",
  invalid_assessment_quality: "لم يجتز المورد فحص الجودة التربوية. لم يتم حفظه أو خصم رصيد.",
  invalid_document_structure: "بنية المورد غير صالحة. لم يتم حفظه أو خصم رصيد.",
  insufficient_source: "المحتوى المحدد لا يحتوي معلومات كافية لإنشاء المورد المطلوب.",
  source_too_large: "نطاق الدروس أكبر من الحد المدعوم للإنشاء. اختر دروسا أقل.",
  source_render_failed: "تعذر تجهيز صور صفحات الدرس.",
  external_use_not_authorized: "الإرسال لخدمة الذكاء الاصطناعي غير مفعل لهذا الكتاب.",
  source_missing: "تعذر إعداد محتوى الدرس المحدد. احتفظنا باختيارك ولم يُخصم من رصيدك.",
  source_unreviewed: "هذا الدرس غير جاهز لإنشاء المحتوى بعد.",
  monthly_exam_disabled: "إنشاء الاختبار الشهري غير متاح حالياً.",
  unsupported_document_type: "نوع المستند هذا غير مدعوم للإنشاء.",
  document_type_required: "يرجى اختيار نوع الاختبار قبل المتابعة.",
  practical_assessment_type_required: "اختر نوع تقييم التدريب العملي قبل الإنشاء، ثم تابع دروسك المحددة.",
  grounding_pack_missing: "النسخة المعتمدة من مادة الدرس غير متاحة حالياً.",
  MULTI_LESSON_MONTHLY_EXAM_NOT_YET_ENABLED: "الاختبار الشهري يدعم درساً واحداً حالياً. اختر درساً واحداً.",
  provider_unconfigured: "خدمة الإنشاء غير مهيأة.",
  backend_busy: "خدمة الإنشاء مشغولة الآن. حاول مرة أخرى.",
  ollama_unreachable: "خدمة الإنشاء المحلية غير متاحة حاليا.",
  ollama_model_missing: "نموذج الإنشاء المحلي غير مثبت.",
  ollama_model_not_vision: "نموذج الإنشاء المحلي لا يدعم قراءة الصور.",
  ollama_version_unsupported: "إصدار خدمة الإنشاء المحلية لا يدعم النموذج المحدد.",
  ollama_remote_model: "يتطلب إنشاء هذا المورد نموذجا محليا يدعم قراءة الصور.",
  unsupported_evidence: "تعذر التحقق من مراجع المورد.",
  unsupported_notation: "تعذر التحقق من الرموز العلمية في المورد.",
  low_confidence: "تعذر إنشاء مورد موثوق من هذا الدرس.",
  provider_rate_limited: "خدمة الإنشاء مشغولة حاليا. حاول بعد قليل.",
  invalid_grounding_pack: "هذا الدرس غير جاهز لإنشاء المحتوى بعد.",
  TEACHER_QUOTA_EXHAUSTED: "استُنفد رصيد إنشاء المستندات. يمكنك ترقية خطتك.",
  TEACHER_COST_LIMIT: "وصل حسابك إلى حد الاستخدام الشهري. يمكنك متابعة أعمالك السابقة.",
  TEACHER_PLAN_EXPIRED: "انتهت صلاحية خطتك. جدّد الاشتراك للمتابعة.",
  TEACHER_ACCOUNT_INCOMPLETE: "أكمل إعداد حسابك للمتابعة.",
  cached_grounding_pack_missing: "تعذر التحقق من محتوى الدرس. احتفظنا باختيارك ولم يُخصم من رصيدك.",
  suspect_grounding_pack: "محتوى الدرس يحتاج إلى مراجعة قبل الإنشاء.",
  model_error: "تعذر على خدمة الإنشاء إكمال الطلب.",
  invalid_request: "راجع نطاق الدروس وتوزيع الأسئلة قبل الإنشاء.",
  network_error: "تعذر الاتصال بخدمة الإنشاء. تحقق من الاتصال.",
};
