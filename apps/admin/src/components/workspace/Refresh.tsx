"use client";
import { useRouter, usePathname } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { useTransition, useEffect } from "react";
export function Refresh() {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (path !== "/conversations") return;
    const timer = setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        !document.querySelector(".composer textarea:not(:placeholder-shown)")
      )
        router.refresh();
    }, 20000);
    return () => clearInterval(timer);
  }, [path, router]);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="refresh"
      onClick={() => start(() => router.refresh())}
    >
      <RefreshCw size={16} className={pending ? "animate-spin" : ""} />
      Refresh
    </button>
  );
}
