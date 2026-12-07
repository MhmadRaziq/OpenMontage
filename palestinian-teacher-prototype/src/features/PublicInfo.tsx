import { ArrowRight } from "lucide-react";
import "./landing.css";

const pages: Record<string, { title: string; message: string }> = {
  "/contact": { title: "تواصل معنا", message: "التواصل مع فريق المنصة غير متاح بعد في النسخة التجريبية. يمكنكم الاطلاع على الأدوات داخل مساحة العمل." },
  "/faq": { title: "الأسئلة الشائعة", message: "تتضمن النسخة التجريبية ورقة العمل والاختبار وتحضير الدرس. تحتوي على بيانات توضيحية ويمكن تجربتها مباشرة." },
  "/privacy": { title: "الخصوصية", message: "يحفظ النموذج التجريبي ملفك الشخصي وصفوفك وموادك في حسابك. تبقى الموارد التي تنشئها في هذا المتصفح. لم تُنشر سياسة خصوصية للخدمة بعد." },
  "/terms": { title: "الشروط", message: "منصة المعلم نموذج تجريبي بمحتوى توضيحي. لم تُنشر شروط استخدام للخدمة بعد." },
};

export function PublicInfo({ path }: { path: string }) {
  const page = pages[path];
  return <div className="landing-page lp-info">
    <main className="lp-container">
      <a href="/" className="lp-inline-link"><ArrowRight size={16} /> العودة للرئيسية</a>
      <h1>{page.title}</h1>
      <p className="lp-copy">{page.message}</p>
      <a href="/app" className="lp-cta lp-primary">جرب مساحة العمل</a>
    </main>
  </div>;
}
