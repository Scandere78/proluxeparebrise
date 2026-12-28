/** Où on en est, sur une seule ligne. L'étape en cours est la dernière remplie. */
export function TrackLine({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="track-line" style={{ gridTemplateColumns: `repeat(${steps.length}, 1fr)` }}>
      {steps.map((step, index) => (
        <li key={step} data-done={index <= current || undefined} aria-current={index === current ? "step" : undefined}>
          {step}
        </li>
      ))}
    </ol>
  );
}
