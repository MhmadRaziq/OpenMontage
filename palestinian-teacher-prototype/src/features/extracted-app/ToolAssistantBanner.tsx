import { ArrowLeft, X } from 'lucide-react';
import './tool-assistant-banner.css';

export function ToolAssistantBanner({
  onOpen,
  onDismiss,
}: {
  onOpen: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="tool-assistant-banner" role="note" data-tool-surface="try_in_elif">
      <img src="/teachpad-app/assets/avatars/elif-chatbot-avatar.webp" alt="" width={32} height={32} />
      <p><strong>مساند</strong> يساعدك في إعداد مواد من درسك عبر المحادثة.</p>
      <a href="/app?view=assistant" onClick={event => {
        event.preventDefault();
        onOpen();
      }}>
        افتح مساند <ArrowLeft size={16} aria-hidden="true" />
      </a>
      <button type="button" aria-label="إخفاء" onClick={onDismiss} data-source-control>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
