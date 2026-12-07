import type { GroundingPack } from "../compiler/compilerTypes.ts";

/**
 * Sanitized copy of the validated cached GroundingPack for lesson-01-01.
 * It contains only the factual authority needed by the offline compiler.
 * Provider, model, cost, OCR and raw source metadata are intentionally omitted.
 */
export const lesson01GroundingPack: GroundingPack = {
  packKey: "e6e060f52f9f340d17938baaac8f035e1c750d3efbdb7054cf13c3a755e58eee",
  lessonId: "lesson-01-01",
  lessonTitle: "المجاهر",
  unitId: "unit-01",
  physicalPages: [8, 9, 10, 11, 12, 13, 14],
  printedPages: [4, 5, 6, 7, 8, 9, 10],
  concepts: [
    {
      sourcePages: [8],
      id: "leeuwenhoek",
      label: "اكتشاف الكائنات الحية الدقيقة",
      explanation: "فحص أنتوني فان ليفينهوك ماء بركة بمجهر طوّره، ووصف كائنات دقيقة متنوعة الأشكال والألوان والحركة.",
    },
    {
      sourcePages: [9],
      id: "hooke_cells",
      label: "مشاهدة خلايا الفلين",
      explanation: "شاهد روبرت هوك خلايا الفلين بمجهر صنعه من عدستين محدبتين، ووصفها بأنها تشبه الصناديق المرتبة.",
    },
    {
      sourcePages: [9, 10],
      id: "compound",
      label: "المجهر المركب والتكبير",
      explanation: "يستخدم المجهر المركب عدسة عينية وأخرى شيئية للتكبير، ويُحسب مقدار تكبيره بضرب مقدارَي تكبير العدستين.",
    },
    {
      sourcePages: [10, 11],
      id: "pond_sample",
      label: "فحص عينة من الماء الراكد",
      explanation: "تُحضّر شريحتان من ماء راكد، ويُضاف الميثيل سليلوز إلى إحداهما، ثم تُفحصان بالمجهر بدءاً بالعدسة الشيئية الصغرى.",
    },
    {
      sourcePages: [11],
      id: "pond_organisms",
      label: "كائنات الماء الراكد",
      explanation: "تضم مياه المستنقعات والمياه الراكدة كائنات دقيقة، منها البراميسيوم واليوغلينا والكلاميدوموناس والسبيروجيرا، كما تضم مفصليات مثل الدافنيا.",
    },
    {
      sourcePages: [11, 12],
      id: "plant_cells",
      label: "مشاهدة خلايا نباتية",
      explanation: "تُفحص بشرة ساق الصبار على شريحة باستخدام المجهر المركب ومحلول اليود. وخلايا العينة حية وتحتوي على أنوية، بخلاف خلايا الفلين التي درسها هوك.",
    },
    {
      sourcePages: [12, 13],
      id: "dissecting",
      label: "استخدام المجهر التشريحي",
      explanation: "يُستخدم المجهر التشريحي في النشاط لفحص مسطرة شفافة وعينات مثل أوراق النباتات والديدان والحشرات وأجزاء الخضار والفواكه.",
    },
    {
      sourcePages: [13],
      id: "electron",
      label: "المجهر الإلكتروني",
      explanation: "يعرض الدرس مبدأ عمل المجهر الإلكتروني المعتمد على مرور حزمة إلكترونات عبر العينة، ودوره في دراسة تفاصيل الخلية وعضياتها.",
    },
    {
      sourcePages: [14],
      id: "model",
      label: "تصميم نموذج مجهر مركب",
      explanation: "يقترح مشروع المخترع الصغير تصميم نموذج لمجهر مركب والاستعانة بمصادر المعلومات.",
    },
  ],
  facts: [
    { sourcePages: [8], id: "leeuwenhoek_magnification", statement: "وصل مقدار تكبير المجهر الذي طوّره ليفينهوك إلى ٢٥٠ مرة." },
    { sourcePages: [9], id: "hooke_1665", statement: "شاهد روبرت هوك خلايا الفلين عام ١٦٦٥م، وسمّاها خلايا لشبهها بخلايا النحل." },
    { sourcePages: [11], id: "paramecium_cilia", statement: "تُميّز الأهداب البراميسيوم بوصفها وسيلة حركة." },
    { sourcePages: [11], id: "chlorophyll", statement: "يذكر الدرس وجود صبغة الكلوروفيل في اليوغلينا والكلاميدوموناس والسبيروجيرا." },
    { sourcePages: [13], id: "electron_history", statement: "يذكر الدرس أن المجهر الإلكتروني اختُرع في أواسط القرن العشرين، وأن له أنواعاً عدة." },
    { sourcePages: [13], id: "electron_power", statement: "المجاهر الإلكترونية قادرة على تكبير الصورة أكثر من مليون مرة، وقد مكّنت العلماء من دراسة تفاصيل الخلية وعضياتها والعمليات الحيوية داخلها." },
  ],
  definitions: [
    { sourcePages: [10], term: "المجهر المركب", definition: "مجهر يحتوي على عدستين للتكبير: عدسة عينية وعدسة شيئية." },
  ],
  relationships: [
    { sourcePages: [10], description: "مقدار التكبير = مقدار تكبير العدسة العينية × مقدار تكبير العدسة الشيئية." },
    { sourcePages: [12], description: "خلايا بشرة الصبار المفحوصة حية وتحتوي على أنوية، بينما أخذ هوك خلايا الفلين من جذع نبات البلوط الميتة." },
    { sourcePages: [10], description: "في تحضير شريحة الماء الراكد، يوضع الغطاء الزجاجي مع مراعاة عدم تكوّن فقاعات هواء، ثم يُجفف الماء بلطف بورق النشاف." },
  ],
  scientificNotation: [
    { sourcePages: [8], value: "٢٥٠ مرة", context: "مقدار تكبير المجهر الذي طوّره ليفينهوك." },
    { sourcePages: [9], value: "10×، 40×", context: "أمثلة لأرقام تظهر على عدسات المجهر المركب في نشاط التعرف إليه." },
    { sourcePages: [9], value: "40×، 15×", context: "مقدارا تكبير العدسة الشيئية والعدسة العينية في نشاط حساب التكبير." },
    { sourcePages: [12], value: "40×", context: "مقدار التكبير المستخدم لفحص المسطرة الشفافة في نشاط المجهر التشريحي." },
  ],
  tables: [],
  figures: [
    { sourcePages: [8], description: "صورة لليفينهوك وأخرى لبركة ماء.", educationalMeaning: "تربط الصور بين ليفينهوك وعينة ماء البركة التي وصف مشاهداته فيها." },
    { sourcePages: [10], description: "رسم يوضح إنزال غطاء الشريحة ببطء فوق قطرة الماء.", educationalMeaning: "يوضح طريقة وضع الغطاء عند تحضير الشريحة مع مراعاة تجنب فقاعات الهواء." },
    { sourcePages: [11], description: "صور معنونة: البراميسيوم، السبيروجيرا، الدافنيا.", educationalMeaning: "تعرض أمثلة لكائنات يذكرها الدرس ضمن الكائنات الموجودة في المياه الراكدة." },
    { sourcePages: [13], description: "صورة لمجهر إلكتروني في مختبر.", educationalMeaning: "تُظهر جهازاً يُستخدم لمشاهدة العينات في سياق درس المجهر الإلكتروني." },
    { sourcePages: [14], description: "صور نماذج لمجاهر وصورة لهاتف يعرض ورقة نبات مكبرة.", educationalMeaning: "تدعم مشروع تصميم نموذج مجهر مركب والتفكير في تطوير المجهر باستخدام التقنيات." },
  ],
  learningObjectivesSuggested: [
    "وصف دور ليفينهوك وهوك في المشاهدة المجهرية.",
    "حساب مقدار التكبير في المجهر المركب باستخدام تكبير العدستين العينية والشيئية.",
    "تحضير عينة ماء راكد وفحصها بالمجهر المركب.",
    "التعرف إلى أمثلة من كائنات المياه الراكدة وخصائص يذكرها الدرس.",
    "تحضير شريحة لبشرة الصبار ومقارنة خلاياها بخلايا الفلين التي شاهدها هوك.",
    "استخدام المجهر التشريحي لفحص عينات متنوعة.",
    "وصف مبدأ عمل المجهر الإلكتروني ومجال استخدامه في دراسة الخلية.",
    "تصميم نموذج لمجهر مركب بالاستعانة بمصادر المعلومات.",
  ],
  questionOpportunities: [
    { conceptIds: ["leeuwenhoek", "hooke_cells"], suggestedType: "short", sourcePages: [8, 9] },
    { conceptIds: ["compound"], suggestedType: "problem", sourcePages: [9, 10] },
    { conceptIds: ["pond_sample"], suggestedType: "short", sourcePages: [10] },
    { conceptIds: ["pond_organisms"], suggestedType: "mcq", sourcePages: [11] },
    { conceptIds: ["plant_cells", "hooke_cells"], suggestedType: "short", sourcePages: [9, 12] },
    { conceptIds: ["dissecting"], suggestedType: "short", sourcePages: [12] },
    { conceptIds: ["electron"], suggestedType: "true_false", sourcePages: [13] },
    { conceptIds: ["model"], suggestedType: "short", sourcePages: [14] },
  ],
};
