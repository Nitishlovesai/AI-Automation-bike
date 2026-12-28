"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="empty">
      <h2>Unable to load this page</h2>
      <p>Check your connection and staff permissions.</p>
      <button onClick={reset}>Try again</button>
    </div>
  );
}
