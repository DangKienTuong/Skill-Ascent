import React from "react";
import { Link } from "wouter";
import { Rocket, Target, Zap, Shield, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans flex flex-col">
      {/* Navigation */}
      <header className="border-b border-slate-100 bg-white/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Rocket className="w-6 h-6 text-blue-600" />
            <span className="font-bold text-xl tracking-tight">Skills Rocket</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/sign-in" className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors">
              Sign In
            </Link>
            <Link href="/sign-up" className="inline-flex h-9 items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow transition-colors hover:bg-blue-700">
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative pt-24 pb-32 overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-blue-100/50 via-white to-white -z-10" />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
            <div className="max-w-3xl">
              <h1 className="text-5xl sm:text-6xl font-extrabold text-slate-900 tracking-tight mb-8 leading-[1.1]">
                Mission Control for your <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">IT Certifications</span>
              </h1>
              <p className="text-xl text-slate-600 mb-10 leading-relaxed max-w-2xl">
                Stop guessing your readiness. Practice with AI-generated questions, take timed mock exams, and get instant feedback. Cloud certification prep that actually builds confidence.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link href="/sign-up" className="inline-flex h-12 items-center justify-center rounded-md bg-blue-600 px-8 py-2 text-base font-medium text-white shadow-lg shadow-blue-600/20 transition-all hover:bg-blue-700 hover:-translate-y-0.5">
                  Launch Your Practice
                  <ChevronRight className="ml-2 w-5 h-5" />
                </Link>
                <Link href="/sign-in" className="inline-flex h-12 items-center justify-center rounded-md border border-slate-200 bg-white px-8 py-2 text-base font-medium text-slate-900 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900">
                  Sign In to Dashboard
                </Link>
              </div>
            </div>
            
            {/* Hero Image/Abstract Graphic */}
            <div className="absolute right-0 top-0 hidden lg:block -z-10 translate-x-1/4 translate-y-12 opacity-80 pointer-events-none">
              <svg width="600" height="600" viewBox="0 0 600 600" xmlns="http://www.w3.org/2000/svg">
                <circle cx="300" cy="300" r="250" fill="none" stroke="#e2e8f0" strokeWidth="2" strokeDasharray="10 10" />
                <circle cx="300" cy="300" r="180" fill="none" stroke="#bfdbfe" strokeWidth="2" />
                <circle cx="300" cy="300" r="100" fill="#3b82f6" opacity="0.1" />
                <path d="M300 100 L300 500 M100 300 L500 300" stroke="#e2e8f0" strokeWidth="1" />
                <circle cx="450" cy="150" r="8" fill="#3b82f6" />
                <circle cx="200" cy="400" r="12" fill="#818cf8" />
                <circle cx="380" cy="450" r="6" fill="#6366f1" />
              </svg>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section className="py-24 bg-slate-50 border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-3xl font-bold text-slate-900 mb-4">Everything you need to pass, first try.</h2>
              <p className="text-lg text-slate-600">Built for modern cloud and IT certifications. Azure, AWS, Google Cloud, and more.</p>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-100">
                <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center mb-6">
                  <Target className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-3">Adaptive Practice</h3>
                <p className="text-slate-600 leading-relaxed">
                  Focus on your weak areas. Our AI generates endless practice questions targeted exactly where you need improvement.
                </p>
              </div>

              <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-100">
                <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center mb-6">
                  <Zap className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-3">Instant AI Feedback</h3>
                <p className="text-slate-600 leading-relaxed">
                  Don't just know you're wrong, understand why. Get deep, contextual explanations for every option in real-time.
                </p>
              </div>

              <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-100">
                <div className="w-12 h-12 bg-sky-100 text-sky-600 rounded-xl flex items-center justify-center mb-6">
                  <Shield className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-3">Mock Exams</h3>
                <p className="text-slate-600 leading-relaxed">
                  Simulate the real thing. Timed exams, no instant feedback, and a comprehensive readiness score at the end.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white py-12 border-t border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between">
          <div className="flex items-center gap-2 mb-4 md:mb-0">
            <Rocket className="w-5 h-5 text-slate-400" />
            <span className="font-semibold text-slate-900">Skills Rocket</span>
          </div>
          <p className="text-slate-500 text-sm">© {new Date().getFullYear()} Skills Rocket. Prepare with confidence.</p>
        </div>
      </footer>
    </div>
  );
}
