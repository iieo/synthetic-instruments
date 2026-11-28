export default function Placeholder({ title, team, children }: { title: string; team: string; children?: React.ReactNode }) {
  return (
    <div className="grid h-full place-items-center p-6 text-center">
      <div className="max-w-sm space-y-2">
        <div className="text-sm font-semibold text-fl-text">{title}</div>
        <div className="text-xs text-fl-dim">Platzhalter. Hier baut das Team {team} weiter.</div>
        {children}
      </div>
    </div>
  );
}
