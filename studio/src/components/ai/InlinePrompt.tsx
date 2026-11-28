'use client';

import { SparklesIcon } from 'lucide-react';
import { useMemo } from 'react';
import { Kbd } from '@/components/ui/kbd';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { askAi } from '@/lib/ai/ask';
import { useAiUi, type InlinePromptState } from '@/lib/ai/ui';
import { useStudio } from '@/lib/store';
import Composer, { SuggestionRow } from './Composer';
import { isProjectEmpty, suggestionsFor } from './context';

/** Small prompt popover at the selection. Editors open it with useAiUi.openInline. */
export default function InlinePrompt() {
  const inline = useAiUi((s) => s.inline);
  if (!inline) return null;
  // Keyed, so a new openInline starts with an empty field.
  return <Inline key={`${inline.x},${inline.y},${inline.scope.kind}`} state={inline} />;
}

function Inline({ state }: { state: InlinePromptState }) {
  const close = () => useAiUi.getState().closeInline();
  const empty = useStudio((s) => isProjectEmpty(s.project));
  const chips = suggestionsFor(state.scope.kind === 'project' && empty ? 'empty' : state.scope.kind).slice(0, 4);
  const anchor = useMemo(() => ({
    getBoundingClientRect: () => DOMRect.fromRect({ x: state.x, y: state.y, width: 0, height: 0 }),
  }), [state.x, state.y]);

  const send = (t: string) => {
    if (!t.trim()) return;
    close();
    askAi(t, state.scope);
  };

  return (
    <Popover open onOpenChange={(o) => { if (!o) close(); }}>
      <PopoverAnchor virtualRef={{ current: anchor }} />
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={10}
        collisionPadding={8}
        className="w-80 gap-2 p-2"
        onContextMenu={(e) => { e.preventDefault(); close(); }}
      >
        <div className="flex items-center gap-1.5 text-xs">
          <SparklesIcon className="size-3.5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate font-medium">{state.label ?? 'Frag die KI'}</span>
          <Kbd>Esc</Kbd>
        </div>
        <Composer
          autoFocus
          onSubmit={send}
          onEscape={close}
          placeholder="Was soll damit passieren?"
          textareaClassName="min-h-10"
        />
        <SuggestionRow items={chips} onPick={send} max={4} wrap />
      </PopoverContent>
    </Popover>
  );
}
