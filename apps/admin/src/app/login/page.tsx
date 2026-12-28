import Image from "next/image";
import { redirect } from "next/navigation";
import { current, home } from "@/lib/queries/access";
import { Brand } from "@/components/brand";
import { LoginForm } from "./form";
import hero from "../../../showroom.webp";
export default async function Login() {
  const active = await current();
  if (active) redirect(home(active.staff.role));
  return (
    <main className="login">
      <aside className="hero">
        <Image src={hero} alt="" fill preload decoding="sync" unoptimized />
        <Brand />
        <div className="heroFoot">
          <span /> TWO-WHEELER DIVISION
        </div>
      </aside>
      <section className="sign">
        <div className="loginBox">
          <div className="eyebrow">
            <i /> STAFF PORTAL
          </div>
          <h1>Welcome back</h1>
          <p>Sign in to manage your showroom.</p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
