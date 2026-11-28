import { useStudio } from '../store';
import { sendMessage } from './agent';
import { useAiSettings } from './settings';
import { useAiUi, type AiScope } from './ui';

/**
 * Starts an AI request from anywhere in the app and shows the assistant. Without an API key the
 * request waits in useAiUi.pendingAsk; the sidebar opens its settings and sends it after saving.
 */
export function askAi(text: string, scope?: AiScope): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  useAiUi.getState().setSidebarOpen(true);
  const go = () => {
    if (!useAiSettings.getState().hasKey) { useAiUi.getState().setPendingAsk({ text: trimmed, scope }); return; }
    void sendMessage(useStudio.getState().project.id, trimmed, scope ? { scope } : undefined);
  };
  if (useAiSettings.getState().hasKey === null) void useAiSettings.getState().refreshKey().then(go);
  else go();
}
