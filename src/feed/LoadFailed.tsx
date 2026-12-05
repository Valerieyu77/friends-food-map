/** What a page shows when its data could not load: what went wrong, and a button to try again. */
export function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="state-card" role="alert">
      <p>{message}</p>
      <button type="button" className="button secondary" onClick={onRetry}>Try again</button>
    </div>
  );
}
