import type { GeneratedAssessmentResponse } from "../validators/qualityTypes.ts";

/**
 * Read-only projection of the retained Grade 8 Science worksheet provider response.
 * Source: provider_response_diagnostics attempt 404e633a5a1c4310f678762046c444a298ea9b34dddc79c22e1ad41a9f3e1538:generate:8,9,10,11,12,13,14:1.
 * This is diagnostic content only; it never rewrites the historical artifact.
 */
export const realGrade8WorksheetResponse = {
  "metadata": {
    "title": "ورقة عمل علوم: المجاهر",
    "documentType": "worksheet",
    "totalMarks": 13,
    "durationMinutes": 45,
    "sourceLessonIds": [
      "lesson-01-01"
    ]
  },
  "sections": [
    {
      "id": "worksheet-activity-1",
      "title": "نشاط (1): التذكّر والفهم",
      "marks": 4,
      "evidenceRefs": [
        "lesson-01-01:definition:1",
        "lesson-01-01:fact:hooke_1665",
        "lesson-01-01:fact:leeuwenhoek_magnification",
        "lesson-01-01:fact:paramecium_cilia"
      ],
      "questions": [
        {
          "id": "q1",
          "kind": "definition",
          "prompt": "عرّف المجهر المركب.",
          "problemStatement": null,
          "marks": 1,
          "options": null,
          "expectedAnswer": "مجهر يحتوي على عدستين للتكبير: عدسة عينية وعدسة شيئية.",
          "rubric": [
            {
              "point": "يذكر أنه يحتوي على عدستين للتكبير: عينية وشيئية.",
              "marks": 1
            }
          ],
          "evidenceRefs": [
            "lesson-01-01:definition:1"
          ],
          "cognitiveLevel": "knowledge",
          "difficulty": "easy",
          "questionType": "definition",
          "parts": [],
          "items": []
        },
        {
          "id": "q2",
          "kind": "short_answer",
          "prompt": "في أي عام شاهد روبرت هوك خلايا الفلين؟",
          "problemStatement": null,
          "marks": 1,
          "options": null,
          "expectedAnswer": "عام ١٦٦٥م.",
          "rubric": [
            {
              "point": "يذكر عام ١٦٦٥م.",
              "marks": 1
            }
          ],
          "evidenceRefs": [
            "lesson-01-01:fact:hooke_1665"
          ],
          "cognitiveLevel": "knowledge",
          "difficulty": "easy",
          "questionType": "short_answer",
          "parts": [],
          "items": []
        },
        {
          "id": "q3",
          "kind": "short_answer",
          "prompt": "أكمل الفراغ: وصل مقدار تكبير المجهر الذي طوّره ليفينهوك إلى .......... مرة.",
          "problemStatement": null,
          "marks": 1,
          "options": null,
          "expectedAnswer": "٢٥٠ مرة.",
          "rubric": [
            {
              "point": "يكتب ٢٥٠.",
              "marks": 1
            }
          ],
          "evidenceRefs": [
            "lesson-01-01:fact:leeuwenhoek_magnification"
          ],
          "cognitiveLevel": "knowledge",
          "difficulty": "easy",
          "questionType": "fill_blank",
          "parts": [],
          "items": []
        },
        {
          "id": "q4",
          "kind": "short_answer",
          "prompt": "ما وسيلة الحركة التي تميّز البراميسيوم؟",
          "problemStatement": null,
          "marks": 1,
          "options": null,
          "expectedAnswer": "الأهداب.",
          "rubric": [
            {
              "point": "يذكر الأهداب.",
              "marks": 1
            }
          ],
          "evidenceRefs": [
            "lesson-01-01:fact:paramecium_cilia"
          ],
          "cognitiveLevel": "knowledge",
          "difficulty": "easy",
          "questionType": "short_answer",
          "parts": [],
          "items": []
        }
      ]
    },
    {
      "id": "worksheet-activity-2",
      "title": "نشاط (2): التطبيق",
      "marks": 6,
      "evidenceRefs": [
        "lesson-01-01:concept:pond_sample",
        "lesson-01-01:concept:pond_organisms",
        "lesson-01-01:concept:compound",
        "lesson-01-01:relationship:1",
        "lesson-01-01:relationship:3",
        "lesson-01-01:objective:2",
        "lesson-01-01:objective:3"
      ],
      "questions": [
        {
          "id": "q5",
          "kind": "procedure",
          "prompt": "تُحضّر شريحتان من ماء راكد. اذكر خطوتين مهمتين عند إعداد العينة للفحص.",
          "problemStatement": null,
          "marks": 2,
          "options": null,
          "expectedAnswer": "يُضاف الميثيل سليلوز إلى إحدى الشريحتين. ويوضع الغطاء الزجاجي مع تجنّب فقاعات الهواء، ثم يُجفف الماء بلطف بورق النشاف.",
          "rubric": [
            {
              "point": "يذكر إضافة الميثيل سليلوز إلى إحدى الشريحتين.",
              "marks": 1
            },
            {
              "point": "يذكر وضع الغطاء مع تجنّب فقاعات الهواء وتجفيف الماء بلطف بورق النشاف.",
              "marks": 1
            }
          ],
          "evidenceRefs": [
            "lesson-01-01:concept:pond_sample",
            "lesson-01-01:relationship:3",
            "lesson-01-01:objective:3"
          ],
          "cognitiveLevel": "understanding",
          "difficulty": "balanced",
          "questionType": "procedure",
          "parts": [],
          "items": []
        },
        {
          "id": "q6",
          "kind": "explanation",
          "prompt": "فسّر كيف تساعد الأهداب البراميسيوم.",
          "problemStatement": null,
          "marks": 1,
          "options": null,
          "expectedAnswer": "تُستخدم الأهداب وسيلةً لحركة البراميسيوم.",
          "rubric": [
            {
              "point": "يربط الأهداب بحركة البراميسيوم.",
              "marks": 1
            }
          ],
          "evidenceRefs": [
            "lesson-01-01:fact:paramecium_cilia",
            "lesson-01-01:concept:pond_organisms"
          ],
          "cognitiveLevel": "understanding",
          "difficulty": "balanced",
          "questionType": "explanation",
          "parts": [],
          "items": []
        },
        {
          "id": "q7",
          "kind": "calculation",
          "prompt": "مقدار تكبير العدسة العينية ١٥×، ومقدار تكبير العدسة الشيئية ٤٠×. احسب مقدار التكبير الكلي للمجهر المركب.",
          "problemStatement": null,
          "marks": 2,
          "options": null,
          "expectedAnswer": "مقدار التكبير الكلي = ١٥ × ٤٠ = ٦٠٠ مرة.",
          "rubric": [
            {
              "point": "يضرب مقدار تكبير العدسة العينية في مقدار تكبير العدسة الشيئية.",
              "marks": 1
            },
            {
              "point": "يصل إلى ٦٠٠ مرة.",
              "marks": 1
            }
          ],
          "evidenceRefs": [
            "lesson-01-01:concept:compound",
            "lesson-01-01:relationship:1",
            "lesson-01-01:notation:3",
            "lesson-01-01:objective:2"
          ],
          "cognitiveLevel": "application",
          "difficulty": "balanced",
          "questionType": "calculation",
          "parts": [],
          "items": []
        },
        {
          "id": "q8",
          "kind": "procedure",
          "prompt": "عند فحص عينة الماء الراكد بالمجهر المركب، بأي عدسة شيئية تبدأ؟",
          "problemStatement": null,
          "marks": 1,
          "options": null,
          "expectedAnswer": "أبدأ بالعدسة الشيئية الصغرى.",
          "rubric": [
            {
              "point": "يحدد العدسة الشيئية الصغرى.",
              "marks": 1
            }
          ],
          "evidenceRefs": [
            "lesson-01-01:concept:pond_sample",
            "lesson-01-01:objective:3"
          ],
          "cognitiveLevel": "application",
          "difficulty": "balanced",
          "questionType": "procedure",
          "parts": [],
          "items": []
        }
      ]
    },
    {
      "id": "worksheet-activity-3",
      "title": "نشاط (3): التفكير والتعبير",
      "marks": 3,
      "evidenceRefs": [
        "lesson-01-01:concept:electron",
        "lesson-01-01:concept:plant_cells",
        "lesson-01-01:concept:hooke_cells",
        "lesson-01-01:relationship:2",
        "lesson-01-01:objective:5",
        "lesson-01-01:objective:7"
      ],
      "questions": [
        {
          "id": "q9",
          "kind": "short_answer",
          "prompt": "ما الذي يمر عبر العينة في المجهر الإلكتروني؟",
          "problemStatement": null,
          "marks": 1,
          "options": null,
          "expectedAnswer": "حزمة من الإلكترونات.",
          "rubric": [
            {
              "point": "يذكر حزمة الإلكترونات.",
              "marks": 1
            }
          ],
          "evidenceRefs": [
            "lesson-01-01:concept:electron",
            "lesson-01-01:objective:7"
          ],
          "cognitiveLevel": "understanding",
          "difficulty": "balanced",
          "questionType": "short_answer",
          "parts": [],
          "items": []
        },
        {
          "id": "q10",
          "kind": "comparison",
          "prompt": "قارن بين خلايا بشرة الصبار التي فُحصت وخلايا الفلين التي شاهدها هوك، من حيث كونها حية ووجود الأنوية.",
          "problemStatement": null,
          "marks": 2,
          "options": null,
          "expectedAnswer": "خلايا بشرة الصبار حية وتحتوي على أنوية، أما خلايا الفلين التي شاهدها هوك فكانت ميتة.",
          "rubric": [
            {
              "point": "يذكر أن خلايا بشرة الصبار حية وتحتوي على أنوية.",
              "marks": 1
            },
            {
              "point": "يذكر أن خلايا الفلين التي شاهدها هوك ميتة.",
              "marks": 1
            }
          ],
          "evidenceRefs": [
            "lesson-01-01:concept:plant_cells",
            "lesson-01-01:concept:hooke_cells",
            "lesson-01-01:relationship:2",
            "lesson-01-01:objective:5"
          ],
          "cognitiveLevel": "analysis",
          "difficulty": "balanced",
          "questionType": "comparison",
          "parts": [],
          "items": []
        }
      ]
    }
  ]
} as unknown as GeneratedAssessmentResponse;
