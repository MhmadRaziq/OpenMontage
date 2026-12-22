import { type ReactNode } from 'react';
import { toolCopy } from './tool-flow-copy';
import './original-scoped.css';
import './arabic-adapter.css';

/** Lesson Plan Generating State — matches TeachPad fresh-account evidence exactly.
 *
 * Evidence (08-generating):
 * - Route: /dashboard/lesson-plans/generating
 * - Full-screen centered card with white background (color-scheme: light)
 * - Lottie animation (220-280px height) showing lesson plan generation
 * - Title: "Drafting lesson structure..."
 * - Subtitle: "Finding key concepts and preparing teacher-ready content"
 * - Min height: calc(100vh - 120px)
 * - Padding: px-4 py-6 (sm:px-5 lg:px-8)
 * - Arabic RTL via dir="rtl"
 */
interface LessonPlanGeneratingProps {
  _busy?: boolean;
  children?: ReactNode;
}

export function LessonPlanGenerating({
  _busy = true,
  children,
}: LessonPlanGeneratingProps) {
  void _busy;
  return (
    <div className="tool-flow tool-flow-lesson-plan-generating" data-source-section="tool-lesson-plan-generating" dir="rtl">
      {/* Main generating content - centered full-screen card */}
      <main className="mx-auto flex min-h-[calc(100vh-120px)] w-full max-w-full items-center justify-center bg-white px-4 py-6 text-slate-900 [color-scheme:light] sm:px-5 lg:px-8">
        <section className="relative w-full overflow-hidden bg-white">
          <div className="relative mx-auto min-h-[480px] max-w-[800px] px-5 py-8 sm:px-8 sm:py-10">
            <div className="relative flex flex-col items-center justify-center">
              {/* Lottie animation container */}
              <div className="relative h-[220px] w-full max-w-[340px] sm:h-[280px] sm:max-w-[420px]">
                <div className="relative flex h-full w-full items-center justify-center bg-white [color-scheme:light]">
                  <div className="relative h-full w-full select-none" aria-hidden="true">
                    <LessonPlanLottieAnimation />
                  </div>
                </div>
              </div>

              {/* Title and subtitle */}
              <div className="mt-8 text-center">
                <h2 className="text-xl font-bold text-slate-800 sm:text-2xl">
                  {toolCopy('Drafting lesson structure...')}
                </h2>
                <p className="mt-2 text-base font-medium text-slate-600 sm:text-lg">
                  {toolCopy('Finding key concepts and preparing teacher-ready content')}
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Children slot for any additional content */}
      {children}
    </div>
  );
}

/** Lottie animation for lesson plan generation — matches TeachPad evidence.
 * The original uses a Lottie animation; we recreate the visual with CSS animation. */
function LessonPlanLottieAnimation() {
  return (
    <svg
      className="h-full w-full"
      viewBox="0 0 340 280"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="جاري إنشاء خطة الدرس"
    >
      <defs>
        <clipPath id="lesson-plan-clip">
          <rect width="340" height="280" />
        </clipPath>
      </defs>
      <g clipPath="url(#lesson-plan-clip)">
        {/* Animated document pages */}
        <g className="lesson-plan-page-stack">
          <rect x="60" y="40" width="220" height="180" rx="8" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="1.5" />
          <rect x="70" y="50" width="200" height="160" rx="6" fill="white" stroke="#e2e8f0" strokeWidth="1" />
          {/* Header line */}
          <rect x="85" y="65" width="170" height="4" rx="2" fill="#1e40af" className="animate-pulse" />
          {/* Section lines */}
          <rect x="85" y="85" width="140" height="3" rx="1.5" fill="#94a3b8" className="animate-pulse" style={{ animationDelay: '0.2s' }} />
          <rect x="85" y="100" width="170" height="3" rx="1.5" fill="#94a3b8" className="animate-pulse" style={{ animationDelay: '0.4s' }} />
          <rect x="85" y="115" width="120" height="3" rx="1.5" fill="#94a3b8" className="animate-pulse" style={{ animationDelay: '0.6s' }} />
          {/* Section 2 */}
          <rect x="85" y="135" width="170" height="4" rx="2" fill="#1e40af" className="animate-pulse" style={{ animationDelay: '0.8s' }} />
          <rect x="85" y="150" width="150" height="3" rx="1.5" fill="#94a3b8" className="animate-pulse" style={{ animationDelay: '1s' }} />
          <rect x="85" y="165" width="160" height="3" rx="1.5" fill="#94a3b8" className="animate-pulse" style={{ animationDelay: '1.2s' }} />
          {/* Section 3 */}
          <rect x="85" y="185" width="170" height="4" rx="2" fill="#1e40af" className="animate-pulse" style={{ animationDelay: '1.4s' }} />
          <rect x="85" y="200" width="130" height="3" rx="1.5" fill="#94a3b8" className="animate-pulse" style={{ animationDelay: '1.6s' }} />
        </g>

        {/* Floating particles */}
        <g className="lesson-plan-particles" aria-hidden="true">
          <circle cx="40" cy="60" r="3" fill="#3b82f6" opacity="0.6" className="animate-float" style={{ animationDelay: '0s' }} />
          <circle cx="300" cy="50" r="2" fill="#3b82f6" opacity="0.4" className="animate-float" style={{ animationDelay: '0.5s' }} />
          <circle cx="30" cy="200" r="2.5" fill="#3b82f6" opacity="0.5" className="animate-float" style={{ animationDelay: '1s' }} />
          <circle cx="310" cy="220" r="2" fill="#3b82f6" opacity="0.4" className="animate-float" style={{ animationDelay: '1.5s' }} />
          <circle cx="50" cy="150" r="1.5" fill="#3b82f6" opacity="0.3" className="animate-float" style={{ animationDelay: '2s' }} />
        </g>

        {/* Checkmark appearing */}
        <g className="lesson-plan-checkmark" transform="translate(170, 120)" aria-hidden="true">
          <circle r="24" fill="#1e40af" opacity="0.1" className="animate-scale" />
          <path
            d="M-8 0 L-2 6 L10 -6"
            stroke="#1e40af"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            className="animate-draw"
            style={{ animationDelay: '1.8s' }}
          />
        </g>
      </g>
    </svg>
  );
}