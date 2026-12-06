import React, { useEffect } from 'react'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import Experience from './components/Experience'
import Skills from './components/Skills'
import Projects from './components/Projects'
import Education from './components/Education'
import Contact from './components/Contact'
import Footer from './components/Footer'
import ThreeBackground from './components/ThreeBackground'
import ScrollReveal from './components/ScrollReveal'

function App() {
  useEffect(() => {
    // Prevent the browser from restoring the previous scroll position
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    
    // Clear any hash tags from the URL dynamically on load
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    
    // Explicitly force scroll to the very top
    window.scrollTo(0, 0);

    // Optional self-visit opt-out (?notrack=1 or ?notrack=0)
    const params = new URLSearchParams(window.location.search);
    if (params.get('notrack') === '1') {
      window.localStorage.setItem('portfolio_notrack', '1');
    } else if (params.get('notrack') === '0') {
      window.localStorage.removeItem('portfolio_notrack');
    }

    // Send 1 background visit alert per browser session (skip bots/webdriver & self-opt-out)
    const isOptedOut = window.localStorage.getItem('portfolio_notrack') === '1';
    const alreadyNotified = window.sessionStorage.getItem('portfolio_visit_notified') === '1';
    if (navigator.webdriver || isOptedOut || alreadyNotified) {
      return;
    }

    const timer = setTimeout(() => {
      fetch('/api/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: window.location.href,
          referrer: document.referrer || '',
          screen: `${window.screen.width}x${window.screen.height}`,
        }),
      })
        .then((res) => {
          if (res.ok) {
            window.sessionStorage.setItem('portfolio_visit_notified', '1');
          }
        })
        .catch(() => {
          // Ignore silent tracking network errors
        });
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-[100dvh] bg-[var(--color-dark-bg)] text-[var(--color-text-primary)] selection:bg-brand-primary selection:text-white relative overflow-x-hidden">
      <ThreeBackground />
      
      {/* Background ambient light effects */}
      <div className="fixed top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-brand-primary/10 blur-[100px] pointer-events-none z-0" />
      <div className="fixed bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-brand-secondary/10 blur-[100px] pointer-events-none z-0" />
      
      <Navbar />
      
      <main className="relative z-10 flex flex-col items-center max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 pb-12 gap-10 md:gap-20 w-full">
        <Hero />
        
        <div id="experience" className="w-full scroll-mt-28">
          <ScrollReveal style="fade-up">
            <Experience />
          </ScrollReveal>
        </div>
        
        <div id="skills" className="w-full scroll-mt-28">
          <ScrollReveal style="scale">
            <Skills />
          </ScrollReveal>
        </div>
        
        <div id="projects" className="w-full scroll-mt-28">
          <ScrollReveal style="fade-left">
            <Projects />
          </ScrollReveal>
        </div>
        
        <div id="education" className="w-full scroll-mt-28">
          <ScrollReveal style="fade-right">
            <Education />
          </ScrollReveal>
        </div>

        <div id="contact" className="w-full scroll-mt-28">
          <ScrollReveal style="fade-up">
            <Contact />
          </ScrollReveal>
        </div>
      </main>

      <Footer />
      <Analytics />
      <SpeedInsights />
    </div>
  )
}

export default App
