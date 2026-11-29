'use client';

import { CheckIcon, Loader2Icon, SquareIcon, UsersIcon, XIcon } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { abortAllTasks, abortTask, clearFinishedTasks, useTasks, type SubTask } from '@/lib/ai/subagents';
import { cn } from '@/lib/utils';

/** Subagents of the conversation: what each one works on right now, and its report when done. */
export default function TasksStrip({ chatKey }: { chatKey: string }) {
  const all = useTasks((s) => s.tasks);
  const tasks = useMemo(() => all.filter((t) => t.key === chatKey), [all, chatKey]);
  if (!tasks.length) return null;
  const running = tasks.filter((t) => t.status === 'running').length;
  return (
    <div className="space-y-1 rounded-md border border-sidebar-border bg-background/60 p-1.5">
      <div className="flex items-center gap-1.5 px-0.5 text-2xs text-muted-foreground">
        <UsersIcon className="size-3" />
        <span>{running ? `${running} ${running === 1 ? 'Subagent arbeitet' : 'Subagents arbeiten'}` : 'Subagents fertig'}</span>
        <span className="ml-auto flex gap-1">
          {running > 0 && <Button size="xs" variant="ghost" className="h-5 px-1.5 text-2xs" onClick={() => abortAllTasks(chatKey)}>Alle stoppen</Button>}
          {running < tasks.length && <Button size="xs" variant="ghost" className="h-5 px-1.5 text-2xs" onClick={() => clearFinishedTasks(chatKey)}>Erledigte ausblenden</Button>}
        </span>
      </div>
      <div className="max-h-40 space-y-0.5 overflow-y-auto">
        {tasks.map((t) => <TaskRow key={t.id} task={t} />)}
      </div>
    </div>
  );
}

function TaskRow({ task }: { task: SubTask }) {
  const busy = task.status === 'running';
  const line = busy ? task.current ?? task.steps.at(-1) ?? 'liest das Projekt …' : task.result ?? '';
  const icon = busy ? <Loader2Icon className="size-3 shrink-0 animate-spin text-primary" />
    : task.status === 'done' ? <CheckIcon className="size-3 shrink-0 text-success" />
      : <XIcon className={cn('size-3 shrink-0', task.status === 'error' ? 'text-destructive' : 'text-muted-foreground')} />;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 hover:bg-sidebar-accent">
          {icon}
          <span className="shrink-0 truncate text-xs font-medium" style={{ maxWidth: '45%' }}>{task.title}</span>
          <span className="min-w-0 flex-1 truncate text-2xs text-muted-foreground">{line}</span>
          {task.steps.length > 0 && <span className="shrink-0 font-mono text-2xs text-muted-foreground tabular-nums">{task.steps.length}</span>}
          {busy && (
            <Button size="icon-xs" variant="ghost" className="size-5 shrink-0" aria-label={`${task.title} stoppen`} onClick={() => abortTask(task.id)}>
              <SquareIcon className="size-2.5" />
            </Button>
          )}
        </div>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-80 whitespace-pre-wrap">
        <div className="font-medium">{task.title}</div>
        {task.steps.length > 0 && <div className="mt-1">{task.steps.slice(-8).join('\n')}</div>}
        {!busy && task.result && <div className="mt-1 opacity-80">{task.result}</div>}
      </TooltipContent>
    </Tooltip>
  );
}
