import { useEffect, useRef, type ReactNode } from 'react';
import { toolAccentStyle, type Tool } from './tool-identities';
import './tool-generation-state.css';

export function ToolGenerationState({ title, tool, illustration, variant, description = 'نعمل على إعداد المحتوى من الدروس التي اخترتها.' }: {
  title: string;
  tool: Tool;
  illustration: ReactNode;
  variant?: 'card';
  description?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (tool === 'worksheet' && window.matchMedia('(max-width: 1023px)').matches) {
      panel.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else {
      window.scrollTo(0, 0);
    }
  }, [tool]);

  return (
    <section ref={panel} className="tool-generation-state" data-generation-variant={variant} data-tool={tool} dir="rtl" style={toolAccentStyle(tool)}>
      <div className="tool-generation-content" role="status" aria-live="polite">
        <div className="tool-generation-art" aria-hidden="true">
          <div className="tool-generation-illustration">{illustration}</div>
        </div>
        <h2 ref={heading} tabIndex={-1}>{tool === 'worksheet' ? <span key={title} className="worksheet-generation-label">{title}</span> : title}</h2>
        <p>{description}</p>
        <div className="tool-generation-pulse" aria-hidden="true"><span /><span /><span /></div>
      </div>
    </section>
  );
}
