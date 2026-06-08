import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  useListConversations,
  useCreateConversation,
  useGetConversation,
  useDeleteConversation,
  getListConversationsQueryKey,
  getGetConversationQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Plus,
  Send,
  Trash2,
  Loader2,
  MessageSquare,
  Sparkles,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import Markdown from "@/components/Markdown";
import { useCoachChat } from "@/hooks/useCoachChat";

const SUGGESTED_PROMPTS = [
  "Explain the shared responsibility model in simple terms.",
  "What is the difference between IaaS, PaaS, and SaaS?",
  "Give me a study plan to pass my next exam.",
  "Quiz me on identity and access management.",
];

export default function Coach() {
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: conversations, isLoading: loadingList } = useListConversations({
    query: { queryKey: getListConversationsQueryKey() },
  });

  const { data: detail, isLoading: loadingDetail } = useGetConversation(
    activeId ?? 0,
    {
      query: {
        enabled: !!activeId,
        queryKey: getGetConversationQueryKey(activeId ?? 0),
      },
    },
  );

  const createConversation = useCreateConversation();
  const deleteConversation = useDeleteConversation();
  const { sendMessage, streamingText, isStreaming, error, stop } =
    useCoachChat(activeId);

  const messages = detail?.messages ?? [];

  // Auto-select the most recent conversation on first load.
  useEffect(() => {
    if (!activeId && conversations && conversations.length > 0) {
      setActiveId(conversations[0].id);
    }
  }, [conversations, activeId]);

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, streamingText, activeId]);

  const startNewConversation = async (): Promise<number | null> => {
    try {
      const created = await createConversation.mutateAsync({ data: {} });
      await queryClient.invalidateQueries({
        queryKey: getListConversationsQueryKey(),
      });
      setActiveId(created.id);
      return created.id;
    } catch (err) {
      console.error("Failed to create conversation", err);
      return null;
    }
  };

  const handleSend = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || isStreaming) return;

    let convId = activeId;
    if (!convId) {
      convId = await startNewConversation();
      if (!convId) return;
    }

    // Optimistically append the user message so it appears immediately.
    const optimisticMessage = {
      id: Date.now(),
      role: "user",
      content,
      createdAt: new Date().toISOString(),
    };
    queryClient.setQueryData(
      getGetConversationQueryKey(convId),
      (prev: typeof detail | undefined) =>
        prev
          ? { ...prev, messages: [...prev.messages, optimisticMessage] }
          : {
              conversation: {
                id: convId,
                title: content.slice(0, 60),
              },
              messages: [optimisticMessage],
            },
    );

    setInput("");
    scrollToBottom();
    await sendMessage(content, { conversationId: convId });
  };

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteConversation.mutateAsync({ id });
      await queryClient.invalidateQueries({
        queryKey: getListConversationsQueryKey(),
      });
      if (activeId === id) setActiveId(null);
    } catch (err) {
      console.error("Failed to delete conversation", err);
    }
  };

  const hasMessages = messages.length > 0 || isStreaming;

  const emptyState = useMemo(
    () => (
      <div className="flex flex-col items-center justify-center h-full text-center px-6 py-12">
        <div className="w-16 h-16 rounded-2xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center mb-6">
          <Bot className="w-8 h-8 text-blue-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50 mb-2">
          Your AI Learning Coach
        </h2>
        <p className="text-slate-500 max-w-md mb-8">
          Ask anything about your certifications. The coach draws on your study
          library to give grounded, exam-focused answers.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl">
          {SUGGESTED_PROMPTS.map((p) => (
            <button
              key={p}
              onClick={() => handleSend(p)}
              className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-300 hover:bg-blue-50/50 dark:hover:bg-blue-900/10 transition-colors text-sm text-slate-700 dark:text-slate-300"
            >
              <Sparkles className="w-4 h-4 text-blue-500 mb-2" />
              {p}
            </button>
          ))}
        </div>
      </div>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <div className="flex h-[calc(100vh-4rem)] md:h-screen">
      {/* Conversation sidebar */}
      <aside className="hidden md:flex flex-col w-72 border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 shrink-0">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <Button
            onClick={() => {
              setActiveId(null);
              setInput("");
            }}
            className="w-full bg-blue-600 hover:bg-blue-700 font-semibold"
          >
            <Plus className="w-4 h-4 mr-2" /> New Conversation
          </Button>
        </div>
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {loadingList ? (
              <div className="space-y-2 p-2">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-12 rounded-lg" />
                ))}
              </div>
            ) : conversations && conversations.length > 0 ? (
              conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActiveId(c.id)}
                  className={`group w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-start gap-2 ${
                    activeId === c.id
                      ? "bg-blue-100 dark:bg-blue-900/30 text-blue-900 dark:text-blue-100"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  <MessageSquare className="w-4 h-4 mt-0.5 shrink-0 opacity-60" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium truncate">
                      {c.title}
                    </span>
                    {c.certificationTitle && (
                      <span className="block text-xs opacity-60 truncate">
                        {c.certificationTitle}
                      </span>
                    )}
                  </span>
                  <span
                    onClick={(e) => handleDelete(c.id, e)}
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-opacity shrink-0"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="w-4 h-4" />
                  </span>
                </button>
              ))
            ) : (
              <p className="text-sm text-slate-400 text-center px-4 py-8">
                No conversations yet. Start one below.
              </p>
            )}
          </div>
        </ScrollArea>
      </aside>

      {/* Thread */}
      <div className="flex-1 flex flex-col min-w-0">
        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          {!activeId && !hasMessages ? (
            emptyState
          ) : loadingDetail && messages.length === 0 ? (
            <div className="max-w-3xl mx-auto p-6 space-y-4">
              <Skeleton className="h-16 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
            </div>
          ) : (
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6">
              {messages.map((m) => (
                <MessageBubble key={m.id} role={m.role} content={m.content} />
              ))}
              {isStreaming && (
                <MessageBubble
                  role="assistant"
                  content={streamingText}
                  pending={!streamingText}
                />
              )}
              {error && (
                <div className="max-w-[85%] rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4">
          <div className="max-w-3xl mx-auto">
            <div className="relative flex items-end gap-2">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Ask the coach anything..."
                rows={1}
                className="resize-none min-h-[48px] max-h-40 pr-12"
              />
              {isStreaming ? (
                <Button
                  onClick={stop}
                  size="icon"
                  variant="outline"
                  className="h-12 w-12 shrink-0"
                  aria-label="Stop"
                >
                  <Square className="w-4 h-4" />
                </Button>
              ) : (
                <Button
                  onClick={() => void handleSend()}
                  size="icon"
                  disabled={!input.trim() || createConversation.isPending}
                  className="h-12 w-12 shrink-0 bg-blue-600 hover:bg-blue-700"
                  aria-label="Send"
                >
                  {createConversation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </Button>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-2 text-center">
              The coach can make mistakes. Verify important details against
              official documentation.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({
  role,
  content,
  pending,
}: {
  role: string;
  content: string;
  pending?: boolean;
}) {
  const isUser = role === "user";
  return (
    <div className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center shrink-0">
          <Bot className="w-5 h-5 text-blue-600" />
        </div>
      )}
      <div
        className={`rounded-2xl px-4 py-3 max-w-[85%] ${
          isUser
            ? "bg-blue-600 text-white"
            : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
        }`}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap leading-relaxed">{content}</p>
        ) : pending ? (
          <div className="flex items-center gap-1 py-1">
            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
          </div>
        ) : (
          <Markdown>{content}</Markdown>
        )}
      </div>
    </div>
  );
}
