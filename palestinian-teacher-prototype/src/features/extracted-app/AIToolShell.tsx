import { ArrowLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toolAccentStyle, type Tool } from '../tool-identities';
import { ToolStepper } from './ToolStepper';
import { ToolAssistantBanner } from './ToolAssistantBanner';
import './original-scoped.css';
import './arabic-adapter.css';

type ToolPageShellProps = {
  tool: Tool;
  title: string;
  subtitle: string;
  step: 1 | 2;
  enabled?: boolean;
  illustration: ReactNode;
  onBack: () => void;
  onAssistant: () => void;
  children: ReactNode;
};

export function ToolPageShell({ tool, title, subtitle, step, enabled = true, illustration, onBack, onAssistant, children }: ToolPageShellProps) {
  const [dismissed, setDismissed] = useState(false);

  if (!enabled) return <>{children}</>;

  return (
    <div className={`tool-flow tool-flow-${tool} mx-auto w-full max-w-[1240px] space-y-4`} data-source-section={`tool-${tool}`} style={toolAccentStyle(tool)} dir="rtl">
      <button type="button" data-tool-action="back" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> رجوع إلى الأدوات
      </button>
      {!dismissed && <ToolAssistantBanner onOpen={onAssistant} onDismiss={() => setDismissed(true)} />}
      <div className="overflow-visible rounded-[28px] border border-teachpad-cardBorder bg-white/86 shadow-[0_14px_34px_var(--teachpad-shadowCard)] backdrop-blur-sm" data-tool-page-card>
        <header className="tool-page-header flex min-h-[100px] items-center justify-between gap-4 rounded-t-[28px] border-b border-teachpad-cardBorder px-4 py-4 sm:min-h-[130px] sm:px-6 sm:py-5">
          <div className="min-w-0 max-w-[560px]">
            <h1 className="text-h2 font-black tracking-tight text-teachpad-ink sm:text-h1">{title}</h1>
            <p className="mt-2.5 text-sm font-medium leading-6 text-teachpad-muted">{subtitle}</p>
          </div>
          <div className="hidden shrink-0 sm:block" aria-hidden="true">{illustration}</div>
        </header>
        <ToolStepper current={step} count={2} />
        <div className="p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}
