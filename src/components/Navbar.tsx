import React, { useState, useEffect } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenDemo?: () => void;
}

const NAV_LINKS = [
  { label: 'Capabilities', target: 'features-section' },
  { label: 'Modules', target: 'products-section' },
  { label: 'Pricing', target: 'pricing-section' },
  { label: 'FAQ', target: 'faq-section' },
];

export const Navbar: React.FC<NavbarProps> = ({ onOpenLogin, onOpenRegister }) => {
  const [activeLink, setActiveLink] = useState('Capabilities');
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = NAV_LINKS;

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 24);
      const offset = window.scrollY + 200;
      const positioned = NAV_LINKS.map((item) => {
        const el = document.getElementById(item.target);
        const top = el ? el.getBoundingClientRect().top + window.scrollY : Number.POSITIVE_INFINITY;
        return { label: item.label, top };
      }).sort((a, b) => a.top - b.top);

      let current = 'Capabilities';
      for (const item of positioned) {
        if (item.top <= offset) {
          current = item.label;
        }
      }
      setActiveLink(current);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleLinkClick = (item: { label: string; target: string }) => {
    setActiveLink(item.label);
    setMobileMenuOpen(false);
    const el = document.getElementById(item.target);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-200 ${
        scrolled || mobileMenuOpen
          ? 'bg-black/88 border-b border-white/[0.08]'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <nav
        id="healix-floating-navbar"
        aria-label="Main Navigation"
        className="max-w-6xl mx-auto h-18 px-5 sm:px-8 flex items-center justify-between gap-8"
      >
        {/* Zone 1: Crisp Geometric Brand Wordmark (COSMOQ style) */}
        <a
          href="#hero-section"
          onClick={(e) => {
            e.preventDefault();
            setMobileMenuOpen(false);
            setActiveLink('Capabilities');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="text-lg font-semibold tracking-[0.14em] uppercase text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
        >
          HEALIX
        </a>

        {/* Zone 2: COSMOQ Centered Dark Pill Navigation Bar */}
        <div className="hidden md:flex items-center gap-7 px-6 py-2.5 rounded-full border border-white/[0.16] bg-black/55 text-xs sm:text-sm text-zinc-400">
          {navLinks.map((item) => {
            const isActive = activeLink === item.label;
            return (
              <button
                key={item.label}
                type="button"
                id={`nav-link-${item.label.toLowerCase().replace(/\s+/g, '-')}`}
                onClick={() => handleLinkClick(item)}
                className={`relative py-0.5 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive ? 'text-white font-medium' : 'font-normal'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-[1px] bg-white/85 rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        {/* Zone 3: Quiet Sign In + Restrained High-Contrast Primary CTA */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            id="nav-signin-cta"
            onClick={onOpenLogin}
            className="hidden sm:inline-flex items-center justify-center h-9 px-3.5 rounded-lg text-sm font-medium text-zinc-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign In
          </button>
          <button
            type="button"
            id="nav-primary-cta"
            onClick={onOpenRegister}
            className="hidden sm:inline-flex items-center justify-center h-9 px-4.5 rounded-lg text-sm font-semibold text-black bg-white hover:bg-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Get Started
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden w-10 h-10 rounded-xl border border-white/15 bg-black/70 flex items-center justify-center text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </nav>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#05060A] border-t border-white/[0.08] px-5 py-5 space-y-4">
          <div className="flex flex-col space-y-1">
            {navLinks.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleLinkClick(item)}
                className="w-full text-left py-2.5 text-base font-medium text-zinc-200 hover:text-white transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="pt-3 border-t border-white/[0.08] flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenRegister();
              }}
              className="w-full h-11 rounded-xl bg-[#07080D] text-white text-sm font-semibold cursor-pointer"
              style={{
                border: '1px solid rgba(147, 197, 253, 0.5)',
                boxShadow:
                  '-6px 0 18px -4px rgba(245, 158, 11, 0.45), 6px 0 20px -4px rgba(37, 99, 235, 0.6)',
              }}
            >
              Get Started
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenLogin();
              }}
              className="w-full h-11 rounded-xl border border-white/15 text-zinc-200 text-sm font-medium hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
