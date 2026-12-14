/** A repeating cue for work whose duration is unknown. */
export default function BusyLabel({ children }: { children: string }) {
  return (
    <span className="busy-label">
      {children}
      <span className="busy-dots" aria-hidden="true"><i /><i /><i /></span>
    </span>
  );
}
