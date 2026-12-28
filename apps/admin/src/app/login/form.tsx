"use client";
import { useActionState, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { login } from "./actions";
export function LoginForm() {
  const [show, toggle] = useState(false);
  const [error, action, pending] = useActionState(login, "");
  const [email, setEmail] = useState("");
  return (
    <form action={action} className="loginForm">
      <label htmlFor="email">Email address</label>
      <div className="credential">
        <Mail />
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter your email"
          required
        />
      </div>
      <label htmlFor="password">Password</label>
      <div className="credential">
        <LockKeyhole />
        <input
          id="password"
          name="password"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          placeholder="Enter your password"
          required
        />
        <button
          type="button"
          aria-label={show ? "Hide password" : "Show password"}
          onClick={() => toggle(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <Button size="lg" disabled={pending} className="w-full mt-2">
        {pending ? "Signing in…" : "Sign in"}
        <ArrowRight size={18} />
      </Button>
      <details className="help">
        <summary>Need help signing in?</summary>
        <p>
          Ask the showroom owner to reset your password or activate your staff
          account.
        </p>
      </details>
      <div className="secure">
        <ShieldCheck size={16} /> Authorized staff only
      </div>
    </form>
  );
}
