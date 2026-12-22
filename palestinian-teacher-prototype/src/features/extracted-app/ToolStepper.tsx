import { Fragment } from 'react';
import { Check } from 'lucide-react';
import './tool-stepper.css';

export function ToolStepper({ current, count }: { current: number; count: number }) {
  return (
    <div dir="rtl" role="group" aria-label="خطوات الإنشاء" className="flex items-center gap-2 px-5 pt-5 sm:px-6" data-tool-stepper>
      {Array.from({ length: count }, (_, index) => {
        const number = index + 1;
        const complete = number < current;
        const active = number === current;

        return (
          <Fragment key={number}>
            {index > 0 && (
              <span aria-hidden="true" data-tool-step-link={number <= current ? 'complete' : 'pending'} className="h-0.5 w-10 rounded transition-colors" />
            )}
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors"
              role="img"
              data-tool-step={number}
              data-tool-step-complete={complete || undefined}
              aria-label={complete ? `الخطوة ${number}، مكتملة` : `الخطوة ${number}`}
              aria-current={active ? 'step' : undefined}
            >
              {complete ? <Check size={14} aria-hidden="true" /> : number}
            </span>
          </Fragment>
        );
      })}
    </div>
  );
}
