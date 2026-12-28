import { redirect } from "next/navigation";
import { requireStaff, home } from "@/lib/queries/access";
export default async function Home() {
  const { staff } = await requireStaff();
  redirect(home(staff.role));
}
