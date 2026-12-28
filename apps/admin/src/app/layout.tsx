import "./globals.css";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Honda Showroom · Staff",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
