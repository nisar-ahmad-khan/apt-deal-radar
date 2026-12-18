import { AppNav } from "@/components/AppNav";
import { Footer } from "@/components/Footer";
import { Onboarding } from "@/components/Onboarding";
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <AppNav />
      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-4">{children}</main>
      <Footer />
      <Onboarding />
    </div>
  );
}
