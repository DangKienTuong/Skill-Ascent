import React, { useState } from "react";
import {
  useGetTopicSummary,
  getGetTopicSummaryQueryKey,
} from "@workspace/api-client-react";
import { ChevronDown, Loader2, Sparkles } from "lucide-react";
import Markdown from "@/components/Markdown";

interface TopicSummaryCardProps {
  certificationId: number;
  topic: string;
  count: number;
}

/**
 * Collapsible topic card. The AI summary is only fetched the first time the
 * card is expanded (lazy), and the backend caches results per cert+topic so
 * repeat opens are instant.
 */
export default function TopicSummaryCard({
  certificationId,
  topic,
  count,
}: TopicSummaryCardProps) {
  const [open, setOpen] = useState(false);
  const [requested, setRequested] = useState(false);

  const { data, isLoading, isError } = useGetTopicSummary(
    { certificationId, topic },
    {
      query: {
        enabled: requested,
        queryKey: getGetTopicSummaryQueryKey({ certificationId, topic }),
        // A "pending" response means the Content Agent was just asked to
        // generate this summary in the background; poll briefly until it's
        // ready instead of caching the empty result forever.
        staleTime: (query) =>
          query.state.data?.status === "pending" ? 0 : Infinity,
        refetchInterval: (query) =>
          query.state.data?.status === "pending" ? 3000 : false,
      },
    },
  );

  const toggle = () => {
    if (!open && !requested) setRequested(true);
    setOpen((v) => !v);
  };

  return (
    <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 overflow-hidden">
      <button
        onClick={toggle}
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
          <div className="flex items-center gap-2 text-blue-700 mb-2 mt-2">
            <Sparkles className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-wider">
              AI Topic Overview
            </span>
          </div>
          {isLoading || data?.status === "pending" ? (
            <div className="flex items-center gap-2 text-sm text-slate-500 py-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Preparing overview...
            </div>
          ) : isError || data?.status === "unavailable" ? (
            <p className="text-sm text-red-600">
              Could not load the overview. Please try again later.
            </p>
          ) : data?.summary ? (
            <Markdown>{data.summary}</Markdown>
          ) : null}
        </div>
      )}
    </div>
  );
}
