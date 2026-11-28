'use client';

import type { ReactNode, Ref } from 'react';
import { useEffect, useState } from 'react';
import { SquareIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea, PromptInputTools } from '@/components/ai-elements/prompt-input';
import { Suggestion, Suggestions } from '@/components/ai-elements/suggestion';
import { Kbd } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { Suggestion as Sugg } from './context';

export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Strg+';

interface ComposerProps {
  onSubmit: (text: string) => void;
  /** A request is running: Enter sends a follow-up hint into the running request, a separate button stops it. */
  busy?: boolean;
  onStop?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  textareaRef?: Ref<HTMLTextAreaElement>;
  /** Left side of the toolbar under the text (context chip). */
  tools?: ReactNode;
  onEscape?: () => void;
  className?: string;
  textareaClassName?: string;
  /** Replaces the text once when it changes (e.g. "In der KI verfeinern"). */
  prefill?: string | null;
  onPrefillTaken?: () => void;
}

/** The AI text field (AI Elements PromptInput): Enter sends, Shift+Enter breaks the line. */
export default function Composer({
  onSubmit, busy, onStop, placeholder, autoFocus, textareaRef, tools, onEscape, className, textareaClassName, prefill, onPrefillTaken,
}: ComposerProps) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (prefill == null) return;
    setText(prefill);
    onPrefillTaken?.();
  }, [prefill, onPrefillTaken]);
  return (
    <PromptInput
      className={cn('rounded-lg bg-field', className)}
      onSubmit={(m) => {
        const t = m.text.trim();
        if (!t) return;
        setText('');
        onSubmit(t);
      }}
    >
      <PromptInputTextarea
        ref={textareaRef}
        value={text}
        onChange={(e) => setText(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); if (onEscape) onEscape(); else e.currentTarget.blur(); }
        }}
        autoFocus={autoFocus}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        data-1p-ignore
        placeholder={busy ? 'Claude arbeitet. Weitere Hinweise kannst du jetzt schon schicken …' : (placeholder ?? 'Was soll passieren?')}
        className={cn('min-h-14 px-2.5 text-[13px] md:text-[13px]', textareaClassName)}
      />
      <PromptInputFooter className="gap-1 px-1.5 pb-1.5">
        <PromptInputTools className="min-w-0 flex-1">{tools}</PromptInputTools>
        {busy && onStop && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="outline" size="icon-xs" className="size-7" onClick={onStop} aria-label="Anhalten">
                <SquareIcon className="size-3 fill-current" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Anhalten</TooltipContent>
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <PromptInputSubmit size="icon-xs" className="size-7" disabled={!text.trim()} />
          </TooltipTrigger>
          <TooltipContent>{busy ? <>Hinweis nachreichen <Kbd>Enter</Kbd></> : <>Senden <Kbd>Enter</Kbd></>}</TooltipContent>
        </Tooltip>
      </PromptInputFooter>
    </PromptInput>
  );
}

/** Up to three prompt suggestions in one row that scrolls sideways instead of wrapping. */
export function SuggestionRow({ items, onPick, className, max = 3, wrap }: {
  items: Sugg[]; onPick: (prompt: string) => void; className?: string; max?: number; wrap?: boolean;
}) {
  if (!items.length) return null;
  const Row = wrap ? WrapRow : Suggestions;
  return (
    <Row className={cn('gap-1', className)}>
      {items.slice(0, max).map((s) => (
        <Tooltip key={s.label}>
          <TooltipTrigger asChild>
            <Suggestion suggestion={s.prompt} onClick={onPick} size="xs" className="h-6 px-2.5 text-xs font-normal text-muted-foreground hover:text-foreground">
              {s.label}
            </Suggestion>
          </TooltipTrigger>
          <TooltipContent className="max-w-64">{s.prompt}</TooltipContent>
        </Tooltip>
      ))}
    </Row>
  );
}

const WrapRow = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn('flex flex-wrap items-center', className)}>{children}</div>
);
