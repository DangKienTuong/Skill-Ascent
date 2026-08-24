import React from "react";
import { Link } from "wouter";
import { AlertCircle, ArrowRight, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface FocusTopicItem {
  topic: string;
  certificationId: number;
  /** Short AI-written analysis / suggested learning action for this topic, if available. */
  analysis?: string | null;
}

/**
 * Shared "Focus Areas" renderer used on Results, Dashboard, and
 * Journey/Goal detail: an optional short overall analysis, then one row per
 * weak topic with its suggested action and a button linking straight into a
 * practice session pre-filtered to that topic.
 */
export function FocusAreaList({
  topics,
  summary,
  emptyTitle = "Excellent balance!",
  emptyBody = "You don't have any major weak areas.",
}: {
  topics: FocusTopicItem[];
  summary?: string | null;
  emptyTitle?: string;
  emptyBody?: string;
}) {
  if (!topics || topics.length === 0) {
    return (
      <div className="text-center py-8">
        <Trophy className="w-12 h-12 text-yellow-400 mx-auto mb-3" />
        <p className="text-slate-900 font-medium">{emptyTitle}</p>
        <p className="text-sm text-slate-500">{emptyBody}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {summary && (
        <p className="text-sm text-slate-600 bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 rounded-lg p-3">
          {summary}
        </p>
      )}
      <ul className="space-y-3">
        {topics.map((t, i) => (
          <li
            key={`${t.topic}-${i}`}
            className="flex items-start gap-3 p-3 bg-red-50 dark:bg-red-950/30 rounded-lg border border-red-100 dark:border-red-900/40"
          >
            <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-red-900 dark:text-red-200">{t.topic}</p>
              <p className="text-xs text-red-700 dark:text-red-300/80 mt-1">
                {t.analysis || "Review this topic in practice to reinforce it."}
              </p>
            </div>
            <Link
              href={`/certifications/${t.certificationId}?topic=${encodeURIComponent(t.topic)}`}
              className="shrink-0"
            >
              <Button
                size="sm"
                variant="outline"
                className="gap-1 border-red-200 text-red-700 hover:bg-red-100 dark:border-red-900 dark:text-red-300"
              >
                Practice <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
