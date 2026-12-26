import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import { FilterProvider } from "@/components/FilterContext";
import { getFilterOptions, getSummary } from "@/lib/data-service";
import "./globals.css";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Activities ZZK2.0",
  description:
    "Light-themed ODK Daily Activity analytics dashboard, kiln tracking, adoption rankings, and MongoDB dataset inspector.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [initialOptions, initialSummary] = await Promise.all([
    getFilterOptions(),
    getSummary(),
  ]);

  return (
    <html lang="en">
      <body>
        <FilterProvider initialOptions={initialOptions} initialSummary={initialSummary}>
          <AppShell>{children}</AppShell>
        </FilterProvider>
      </body>
    </html>
  );
}
