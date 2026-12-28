import { requireStaff } from "@/lib/queries/access";
import { Nav } from "@/components/workspace/Nav";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { staff } = await requireStaff();
  return (
    <div className="workspace">
      <Nav role={staff.role} name={staff.full_name} />
      <main className="desk">{children}</main>
    </div>
  );
}
