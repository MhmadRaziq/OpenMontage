import type { Artifact } from "../types.ts";

/** Read-only projection of the latest persisted V2.1 worksheet artifact. */
export const persistedV21ArtifactId = "f91481a3-8fea-4a92-a248-a7486a6e17d3";
export const persistedV21WorksheetArtifact = {
  "title": "ورقة عمل: المجاهر",
  "instructions": "أجب عن الأسئلة الآتية بخط واضح.",
  "questions": [
    {
      "id": "q1",
      "type": "short",
      "sourceLessonId": "lesson-01-01",
      "prompt": "عرّف المجهر المركب.",
      "options": [],
      "answer": "مجهر يحتوي على عدستين للتكبير: عدسة عينية وعدسة شيئية.",
      "marks": 1,
      "rubric": "ذكر أن المجهر يحتوي على عدستين للتكبير: عينية وشيئية. (1)",
      "sources": [
        {
          "page": 10,
          "printedPage": 6
        }
      ],
      "sourceEvidence": [
        "lesson-01-01:definition:1"
      ],
      "answerEvidence": [
        "lesson-01-01:definition:1"
      ],
      "requiresVisualContext": false,
      "questionType": "definition",
      "cognitiveLevel": "knowledge",
      "activitySectionId": "worksheet-activity-1"
    },
    {
      "id": "q2",
      "type": "short",
      "sourceLessonId": "lesson-01-01",
      "prompt": "أجب عما يأتي: ما الذي شاهده كلٌّ من ليفينهوك وهوك باستخدام المجهر؟",
      "options": [],
      "answer": "فحص ليفينهوك ماء بركة ووصف كائنات دقيقة، وشاهد هوك خلايا الفلين.",
      "marks": 2,
      "rubric": "ذكر أن ليفينهوك فحص ماء بركة ووصف كائنات دقيقة. (1)؛ ذكر أن هوك شاهد خلايا الفلين. (1)",
      "sources": [
        {
          "page": 8,
          "printedPage": 4
        },
        {
          "page": 9,
          "printedPage": 5
        }
      ],
      "sourceEvidence": [
        "lesson-01-01:concept:leeuwenhoek",
        "lesson-01-01:concept:hooke_cells"
      ],
      "answerEvidence": [
        "lesson-01-01:concept:leeuwenhoek",
        "lesson-01-01:concept:hooke_cells"
      ],
      "requiresVisualContext": false,
      "questionType": "short_answer",
      "cognitiveLevel": "knowledge",
      "activitySectionId": "worksheet-activity-1"
    },
    {
      "id": "q3",
      "type": "short",
      "sourceLessonId": "lesson-01-01",
      "prompt": "اذكر مثالاً واحداً على كائن دقيق يوجد في المياه الراكدة.",
      "options": [],
      "answer": "البراميسيوم، أو اليوغلينا، أو الكلاميدوموناس، أو السبيروجيرا.",
      "marks": 1,
      "rubric": "ذكر مثال صحيح من كائنات المياه الراكدة الواردة في الدرس. (1)",
      "sources": [
        {
          "page": 11,
          "printedPage": 7
        }
      ],
      "sourceEvidence": [
        "lesson-01-01:concept:pond_organisms"
      ],
      "answerEvidence": [
        "lesson-01-01:concept:pond_organisms"
      ],
      "requiresVisualContext": false,
      "questionType": "short_answer",
      "cognitiveLevel": "knowledge",
      "activitySectionId": "worksheet-activity-1"
    },
    {
      "id": "q4-item1",
      "type": "short",
      "sourceLessonId": "lesson-01-01",
      "prompt": "اذكر الاحتياط الذي يوضحه الرسم عند وضع الغطاء الزجاجي.",
      "options": [],
      "answer": "يُنزَل الغطاء الزجاجي ببطء لتجنّب تكوّن فقاعات الهواء.",
      "marks": 1,
      "rubric": "ذكر إنزال الغطاء ببطء لتجنّب فقاعات الهواء. (1)",
      "sources": [
        {
          "page": 10,
          "printedPage": 6
        }
      ],
      "sourceEvidence": [
        "lesson-01-01:figure:2",
        "lesson-01-01:relationship:3"
      ],
      "answerEvidence": [
        "lesson-01-01:figure:2",
        "lesson-01-01:relationship:3"
      ],
      "requiresVisualContext": true,
      "visualRef": "lesson-01-01:figure:2",
      "visualCaption": "يوضح طريقة وضع الغطاء عند تحضير الشريحة مع مراعاة تجنب فقاعات الهواء.",
      "questionType": "diagram_interpretation",
      "cognitiveLevel": "understanding",
      "items": [
        {
          "id": "q4-item1",
          "label": "1)",
          "prompt": "اذكر الاحتياط الذي يوضحه الرسم عند وضع الغطاء الزجاجي.",
          "marks": 1,
          "answer": "يُنزَل الغطاء الزجاجي ببطء لتجنّب تكوّن فقاعات الهواء.",
          "rubric": "ذكر إنزال الغطاء ببطء لتجنّب فقاعات الهواء. (1)"
        }
      ],
      "activitySectionId": "worksheet-activity-2"
    },
    {
      "id": "q6",
      "type": "short",
      "sourceLessonId": "lesson-01-01",
      "prompt": "بدأت بفحص عينة من الماء الراكد بالمجهر المركب. بأي عدسة شيئية تبدأ الفحص؟",
      "options": [],
      "answer": "أبدأ بالعدسة الشيئية الصغرى.",
      "marks": 1,
      "rubric": "ذكر البدء بالعدسة الشيئية الصغرى. (1)",
      "sources": [
        {
          "page": 10,
          "printedPage": 6
        },
        {
          "page": 11,
          "printedPage": 7
        }
      ],
      "sourceEvidence": [
        "lesson-01-01:concept:pond_sample",
        "lesson-01-01:objective:3"
      ],
      "answerEvidence": [
        "lesson-01-01:concept:pond_sample",
        "lesson-01-01:objective:3"
      ],
      "requiresVisualContext": false,
      "questionType": "procedure",
      "cognitiveLevel": "application",
      "activitySectionId": "worksheet-activity-2"
    },
    {
      "id": "q7",
      "type": "short",
      "sourceLessonId": "lesson-01-01",
      "prompt": "فسّر كيف تساعد الأهداب على تمييز البراميسيوم.",
      "options": [],
      "answer": "الأهداب وسيلة حركة البراميسيوم.",
      "marks": 1,
      "rubric": "ربط الأهداب بحركة البراميسيوم. (1)",
      "sources": [
        {
          "page": 11,
          "printedPage": 7
        }
      ],
      "sourceEvidence": [
        "lesson-01-01:fact:paramecium_cilia",
        "lesson-01-01:concept:pond_organisms"
      ],
      "answerEvidence": [
        "lesson-01-01:fact:paramecium_cilia",
        "lesson-01-01:concept:pond_organisms"
      ],
      "requiresVisualContext": false,
      "questionType": "explanation",
      "cognitiveLevel": "understanding",
      "activitySectionId": "worksheet-activity-2"
    },
    {
      "id": "q8",
      "type": "short",
      "sourceLessonId": "lesson-01-01",
      "prompt": "قارن بين خلايا بشرة الصبار التي فُحصت وخلايا الفلين التي شاهدها هوك.",
      "options": [],
      "answer": "خلايا بشرة الصبار حية وتحتوي على أنوية، أما خلايا الفلين التي شاهدها هوك فمن نبات بلوط ميت.",
      "marks": 2,
      "rubric": "ذكر أن خلايا بشرة الصبار حية وتحتوي على أنوية. (1)؛ ذكر أن خلايا الفلين التي شاهدها هوك مأخوذة من نبات بلوط ميت. (1)",
      "sources": [
        {
          "page": 9,
          "printedPage": 5
        },
        {
          "page": 11,
          "printedPage": 7
        },
        {
          "page": 12,
          "printedPage": 8
        }
      ],
      "sourceEvidence": [
        "lesson-01-01:concept:plant_cells",
        "lesson-01-01:concept:hooke_cells",
        "lesson-01-01:relationship:2"
      ],
      "answerEvidence": [
        "lesson-01-01:concept:plant_cells",
        "lesson-01-01:concept:hooke_cells",
        "lesson-01-01:relationship:2"
      ],
      "requiresVisualContext": false,
      "questionType": "comparison",
      "cognitiveLevel": "analysis",
      "activitySectionId": "worksheet-activity-3"
    },
    {
      "id": "q9",
      "type": "short",
      "sourceLessonId": "lesson-01-01",
      "prompt": "ما الذي يعتمد عليه المجهر الإلكتروني في مبدأ عمله؟",
      "options": [],
      "answer": "يعتمد على مرور حزمة إلكترونات عبر العينة.",
      "marks": 1,
      "rubric": "ذكر مرور حزمة إلكترونات عبر العينة. (1)",
      "sources": [
        {
          "page": 13,
          "printedPage": 9
        }
      ],
      "sourceEvidence": [
        "lesson-01-01:concept:electron",
        "lesson-01-01:objective:7"
      ],
      "answerEvidence": [
        "lesson-01-01:concept:electron",
        "lesson-01-01:objective:7"
      ],
      "requiresVisualContext": false,
      "questionType": "short_answer",
      "cognitiveLevel": "understanding",
      "activitySectionId": "worksheet-activity-3"
    },
    {
      "id": "q10",
      "type": "short",
      "sourceLessonId": "lesson-01-01",
      "prompt": "فسّر فائدة قدرة المجاهر الإلكترونية على تكبير الصورة أكثر من مليون مرة في دراسة الخلية.",
      "options": [],
      "answer": "تتيح دراسة تفاصيل الخلية وعضياتها والعمليات الحيوية داخلها.",
      "marks": 1,
      "rubric": "ربط التكبير الكبير بإمكانية دراسة تفاصيل الخلية وعضياتها أو العمليات الحيوية داخلها. (1)",
      "sources": [
        {
          "page": 13,
          "printedPage": 9
        }
      ],
      "sourceEvidence": [
        "lesson-01-01:fact:electron_power",
        "lesson-01-01:concept:electron"
      ],
      "answerEvidence": [
        "lesson-01-01:fact:electron_power",
        "lesson-01-01:concept:electron"
      ],
      "requiresVisualContext": false,
      "questionType": "explanation",
      "cognitiveLevel": "understanding",
      "activitySectionId": "worksheet-activity-3"
    },
    {
      "id": "q5",
      "type": "problem",
      "sourceLessonId": "lesson-01-01",
      "prompt": "عدسة عينية مقدار تكبيرها ١٥× وعدسة شيئية مقدار تكبيرها ٤٠×. احسب مقدار تكبير المجهر المركب.",
      "options": [],
      "answer": "١٥ × ٤٠ = ٦٠٠ مرة.",
      "marks": 2,
      "rubric": "ضرب مقدار تكبير العدسة العينية في مقدار تكبير العدسة الشيئية. (1)؛ الوصول إلى الناتج الصحيح: ٦٠٠ مرة. (1)",
      "sources": [
        {
          "page": 9,
          "printedPage": 5
        },
        {
          "page": 10,
          "printedPage": 6
        }
      ],
      "sourceEvidence": [
        "lesson-01-01:concept:compound",
        "lesson-01-01:relationship:1",
        "lesson-01-01:notation:3"
      ],
      "answerEvidence": [
        "lesson-01-01:concept:compound",
        "lesson-01-01:relationship:1",
        "lesson-01-01:notation:3"
      ],
      "requiresVisualContext": false,
      "questionType": "calculation",
      "cognitiveLevel": "application",
      "activitySectionId": "worksheet-activity-2"
    }
  ],
  "sections": [
    {
      "id": "worksheet-activity-1",
      "type": "worksheet",
      "title": "نشاط (1): التعرّف والفهم",
      "purpose": "تهيئة المتعلّم وربط الأفكار الأساسية بمعنى واضح بدلاً من التذكّر المنفصل.",
      "text": "",
      "questionIds": [
        "q1",
        "q2",
        "q3"
      ],
      "sourceEvidence": [
        "lesson-01-01:concept:compound",
        "lesson-01-01:concept:hooke_cells",
        "lesson-01-01:concept:leeuwenhoek",
        "lesson-01-01:concept:pond_organisms"
      ],
      "sources": [
        {
          "page": 8,
          "printedPage": 4
        },
        {
          "page": 9,
          "printedPage": 5
        },
        {
          "page": 10,
          "printedPage": 6
        },
        {
          "page": 11,
          "printedPage": 7
        }
      ]
    },
    {
      "id": "worksheet-activity-2",
      "type": "worksheet",
      "title": "نشاط (2): التطبيق والممارسة العملية",
      "purpose": "توظيف المعرفة في موقف أو مهمة عملية مستندة إلى المادة المصدرية.",
      "text": "",
      "questionIds": [
        "q4-item1",
        "q5",
        "q6",
        "q7"
      ],
      "sourceEvidence": [
        "lesson-01-01:concept:pond_sample",
        "lesson-01-01:concept:compound",
        "lesson-01-01:fact:paramecium_cilia",
        "lesson-01-01:figure:2",
        "lesson-01-01:relationship:1"
      ],
      "sources": [
        {
          "page": 9,
          "printedPage": 5
        },
        {
          "page": 10,
          "printedPage": 6
        },
        {
          "page": 11,
          "printedPage": 7
        }
      ]
    },
    {
      "id": "worksheet-activity-3",
      "type": "worksheet",
      "title": "نشاط (3): التفكير والمقارنة",
      "purpose": "ربط الأفكار وتفسيرها أو مقارنتها بلغة الطالب.",
      "text": "",
      "questionIds": [
        "q8",
        "q9",
        "q10"
      ],
      "sourceEvidence": [
        "lesson-01-01:concept:plant_cells",
        "lesson-01-01:concept:hooke_cells",
        "lesson-01-01:concept:electron",
        "lesson-01-01:fact:electron_power",
        "lesson-01-01:objective:7"
      ],
      "sources": [
        {
          "page": 9,
          "printedPage": 5
        },
        {
          "page": 11,
          "printedPage": 7
        },
        {
          "page": 12,
          "printedPage": 8
        },
        {
          "page": 13,
          "printedPage": 9
        }
      ]
    }
  ],
  "id": "f91481a3-8fea-4a92-a248-a7486a6e17d3",
  "type": "worksheet",
  "creationConfig": {
    "lessonIds": [
      "lesson-01-01"
    ],
    "duration": 45,
    "target": 13,
    "difficulty": "متوازن",
    "approach": "تلقائي",
    "instructions": "",
    "rows": [
      {
        "type": "mcq",
        "enabled": true,
        "count": 4,
        "marks": 1
      },
      {
        "type": "true_false",
        "enabled": true,
        "count": 3,
        "marks": 1
      },
      {
        "type": "short",
        "enabled": true,
        "count": 3,
        "marks": 2
      },
      {
        "type": "problem",
        "enabled": false,
        "count": 2,
        "marks": 3
      }
    ]
  },
  "createdAt": "2026-11-29T18:15:45.572Z",
  "updatedAt": "2026-11-29T18:15:45.572Z",
  "saved": false,
  "schoolName": "مدرسة البيروني الثانوية",
  "duration": 45,
  "target": 13,
  "difficulty": "متوازن",
  "approach": "تلقائي",
  "scope": {
    "gradeId": "grade-08",
    "subjectId": "science",
    "semesterId": "1",
    "gradeLabel": "الصف الثامن",
    "subjectLabel": "العلوم والحياة",
    "semesterLabel": "الفصل الأول",
    "unitIds": [
      "unit-01"
    ],
    "unitLabels": [
      "الخلية والحياة"
    ],
    "lessonIds": [
      "lesson-01-01"
    ],
    "lessonLabels": [
      "المجاهر"
    ],
    "bookEdition": "ps-edition-af90ad4f440bab1d9789",
    "sourceLabel": "الكتاب المدرسي · 8، 9، 10، 11، 12، 13، 14"
  },
  "curriculumSnapshot": {
    "academicYear": "2026/27",
    "grade": {
      "id": "grade-08",
      "label": "الصف الثامن"
    },
    "semester": {
      "number": 1,
      "label": "الفصل الأول"
    },
    "subject": {
      "id": "science",
      "label": "العلوم والحياة"
    },
    "assignmentId": "official-375efc827963afb6f9",
    "bookEditionId": "ps-edition-af90ad4f440bab1d9789",
    "officialPdfUrl": "https://elearnps.blob.core.windows.net/public/Books/c8/sc8-p01.pdf",
    "currentApplicability": "CURRENT_CONFIRMED",
    "provenance": [
      {
        "source_url": "https://elearn.edu.ps/c8/#sc8-p1",
        "source_title": "العلوم والحياة",
        "source_date": null,
        "official_source": true,
        "evidence_type": "BOOK_LISTING",
        "retrieved_at": "2026-11-24"
      },
      {
        "source_url": "https://elearnps.blob.core.windows.net/public/Books/c8/sc8-p01.pdf",
        "source_title": "العلوم والحياة",
        "source_date": null,
        "official_source": true,
        "evidence_type": "TEXTBOOK_PDF",
        "retrieved_at": "2026-11-24"
      }
    ],
    "rights": "unverified_for_commercial_ai_use",
    "unit": {
      "id": "unit-01",
      "label": "الخلية والحياة"
    },
    "lesson": {
      "id": "lesson-01-01",
      "label": "المجاهر"
    },
    "unitId": "unit-01",
    "lessonId": "lesson-01-01",
    "lessonIds": [
      "lesson-01-01"
    ],
    "startPage": 8,
    "endPage": 14,
    "pdfPages": [
      8,
      9,
      10,
      11,
      12,
      13,
      14
    ],
    "fileSha256": "4c343a5e21d34a558e94ca775904c9a49b309664f932042874492d13bc3ce567",
    "sourceTextHash": "04ededf2b59c60e6071af39600bb75fb4579703dae67f32e448e30c7f3e4ab5c",
    "sources": [
      {
        "lessonId": "lesson-01-01",
        "unitId": "unit-01",
        "fileSha256": "4c343a5e21d34a558e94ca775904c9a49b309664f932042874492d13bc3ce567",
        "startPage": 8,
        "endPage": 14,
        "pages": [
          8,
          9,
          10,
          11,
          12,
          13,
          14
        ],
        "printedStartPage": 4,
        "printedEndPage": 10,
        "visualDependency": false
      }
    ]
  },
  "generationMeta": {
    "mode": "real",
    "provider": "openai",
    "model": "gpt-6-luna",
    "generatedAt": "2026-11-29T18:15:45.572Z",
    "sourceLessonIds": [
      "lesson-01-01"
    ],
    "sourceEditionIds": [
      "ps-edition-af90ad4f440bab1d9789"
    ],
    "visualGrounding": {
      "requestId": "74b70a9a98b00e5cab8f1a137af87b7d533d7c79b638d81951ca5d15f34f8190",
      "assignmentId": "official-375efc827963afb6f9",
      "bookEditionId": "ps-edition-af90ad4f440bab1d9789",
      "pdfSha256": "4c343a5e21d34a558e94ca775904c9a49b309664f932042874492d13bc3ce567",
      "unitId": "unit-01",
      "lessonIds": [
        "lesson-01-01"
      ],
      "physicalPages": [
        8,
        9,
        10,
        11,
        12,
        13,
        14
      ],
      "groundingMode": "REVIEWED_TEXT_PLUS_VISUAL",
      "sourceTextHash": "04ededf2b59c60e6071af39600bb75fb4579703dae67f32e448e30c7f3e4ab5c",
      "rightsStatus": "unverified_for_commercial_ai_use",
      "pages": [
        {
          "physicalPage": 8,
          "printedPage": 4,
          "textSource": "HUMAN_REVIEWED"
        },
        {
          "physicalPage": 9,
          "printedPage": 5,
          "textSource": "HUMAN_REVIEWED"
        },
        {
          "physicalPage": 10,
          "printedPage": 6,
          "textSource": "HUMAN_REVIEWED"
        },
        {
          "physicalPage": 11,
          "printedPage": 7,
          "textSource": "HUMAN_REVIEWED"
        },
        {
          "physicalPage": 12,
          "printedPage": 8,
          "textSource": "HUMAN_REVIEWED"
        },
        {
          "physicalPage": 13,
          "printedPage": 9,
          "textSource": "HUMAN_REVIEWED"
        },
        {
          "physicalPage": 14,
          "printedPage": 10,
          "textSource": "HUMAN_REVIEWED"
        }
      ]
    },
    "cachedGrounding": {
      "generationModel": "gpt-6-luna",
      "groundingModel": "gpt-6.1-terra",
      "fallbackUsed": false,
      "groundingCacheHit": true,
      "groundingCacheHits": 1,
      "providerCachedInputTokens": 0,
      "packs": [
        {
          "key": "e6e060f52f9f340d17938baaac8f035e1c750d3efbdb7054cf13c3a755e58eee",
          "lessonId": "lesson-01-01",
          "model": "gpt-6.1-terra",
          "promptVersion": "2",
          "schemaVersion": "2"
        }
      ]
    },
    "assessmentEngine": {
      "compilerVersion": "palestinian-assessment-prompt-v2.1",
      "qualityValidatorVersion": "palestinian-assessment-quality-v2.1",
      "responseSchemaVersion": "assessment-response-v2.1",
      "adapterVersion": "assessment-response-adapter-v2.1",
      "documentType": "worksheet",
      "blueprintSections": 3,
      "validationStatus": "WARNING",
      "validationStage": "complete",
      "warnings": []
    },
    "artifactState": "DRAFT",
    "reviewStatus": "HUMAN_REVIEW_REQUIRED"
  }
} as unknown as Artifact;
