import React, { useState } from "react";
import { ChevronDown, BookOpen } from "lucide-react";

interface TopicSummaryCardProps {
  certTitle: string;
  topic: string;
  count: number;
}

/**
 * Static topic overview card. This intentionally never calls AI — the
 * description is generated from data we already have on hand, so it renders
 * immediately with no loading/pending state.
 */
function staticTopicDescription(certTitle: string, topic: string, count: number): string {
  return `${topic} is one of the core domains tested on the ${certTitle} exam. Expect scenario-based questions that check whether you can apply ${topic.toLowerCase()} concepts correctly, not just recall definitions. Work through the ${count} practice question${count === 1 ? "" : "s"} in this domain, then revisit any you missed before moving on.`;
}

export default function TopicSummaryCard({
  certTitle,
  topic,
  count,
}: TopicSummaryCardProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex justify-between items-center p-3 text-left hover:bg-slate-100/60 dark:hover:bg-slate-800/60 transition-colors"
      >
        <span className="font-medium text-slate-700 dark:text-slate-200">
          {topic}
        </span>
        <span className="flex items-center gap-3 shrink-0">
          <span className="text-xs text-slate-400">{count} questions</span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </span>
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-500 mb-2 mt-2">
            <BookOpen className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Topic Overview
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {staticTopicDescription(certTitle, topic, count)}
          </p>
        </div>
      )}
    </div>
  );
}
