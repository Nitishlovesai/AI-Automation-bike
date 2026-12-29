"use client";
import { startTransition, useActionState, useRef } from "react";
import { Button } from "../ui/button";
export function Mutation({
  action,
  id,
  children,
  label,
  confirm,
  outline = false,
}: {
  action: (form: FormData) => Promise<string>;
  id: string;
  children?: React.ReactNode;
  label: string;
  confirm?: string;
  outline?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [notice, send, busy] = useActionState(
    async (_prev: string, form: FormData) => {
      const result = await action(form);
      if (result === "Sent") formRef.current?.reset();
      return result;
    },
    "",
  );
  return (
    <form
      ref={formRef}
      className="mutation"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || (confirm && !window.confirm(confirm))) return;
        const values = new FormData(e.currentTarget);
        startTransition(() => send(values));
      }}
    >
      <input type="hidden" name="id" value={id} />
      {children}
      <Button variant={outline ? "outline" : "default"} disabled={busy}>
        {busy ? "Working…" : label}
      </Button>
      {!busy && notice && (
        <p
          role="status"
          className={
            notice === "Saved" ||
            notice === "Sent" ||
            notice === "Bot reachable"
              ? "positive"
              : "negative"
          }
        >
          {notice}
        </p>
      )}
    </form>
  );
}
