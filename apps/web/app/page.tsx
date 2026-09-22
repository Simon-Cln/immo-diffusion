import { FloatingNavbar } from "@/components/landing/floating-navbar";
import { Footer } from "@/components/landing/footer";
import { HeroSection } from "@/components/landing/hero-section";
import { ProcessTimeline } from "@/components/landing/process-timeline";
import { TransparencySection } from "@/components/landing/transparency-section";

export default function HomePage() {
  return (
    <>
      <FloatingNavbar />
      <main className="landing-page relative">
        <HeroSection />
        <ProcessTimeline />
        <TransparencySection />
      </main>
      <Footer />
    </>
  );
}
