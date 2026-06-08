import React, { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateConversation,
  useGetConversation,
  getGetConversationQueryKey,
  getListConversationsQueryKey,
} from "@workspace/api-client-react";
import { Bot, Send, Loader2, Square } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import Markdown from "@/components/Markdown";
import { useCoachChat } from "@/hooks/useCoachChat";

interface CoachPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  certificationId?: number | null;
  certificationTitle?: string;
  questionContext?: string;
}

/**
 * Inline coach panel for practice sessions. It lazily creates a dedicated
 * conversation the first time it is opened and threads the current question in
 * as RAG context. Opening it never touches the exam state — the parent keeps
 * all session state and simply toggles `open`.
 */
export default function CoachPanel({
  open,
  onOpenChange,
  certificationId,
  certificationTitle,
  questionContext,
}: CoachPanelProps) {
  const queryClient = useQueryClient();
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const createConversation = useCreateConversation();

  const { data: detail } = useGetConversation(conversationId ?? 0, {
    query: {
      enabled: !!conversationId,
      queryKey: getGetConversationQueryKey(conversationId ?? 0),
    },
  });

  const { sendMessage, streamingText, isStreaming, error, stop } =
    useCoachChat(conversationId);

  const messages = detail?.messages ?? [];

  // Create the conversation the first time the panel opens.
  useEffect(() => {
    if (open && !conversationId && !createConversation.isPending) {
      createConversation
        .mutateAsync({
          data: {
            certificationId: certificationId ?? undefined,
            title: certificationTitle
              ? `Practice help — ${certificationTitle}`
              : "Practice help",
          },
        })
        .then((created) => {
          setConversationId(created.id);
          void queryClient.invalidateQueries({
            queryKey: getListConversationsQueryKey(),
          });
        })
        .catch((err) => console.error("Failed to start coach panel", err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, streamingText]);

  const handleSend = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || !conversationId || isStreaming) return;

    queryClient.setQueryData(
      getGetConversationQueryKey(conversationId),
      (prev: typeof detail | undefined) =>
        prev
          ? {
              ...prev,
              messages: [
                ...prev.messages,
                {
                  id: Date.now(),
                  role: "user",
                  content,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : prev,
    );

    setInput("");
    scrollToBottom();
    await sendMessage(content, { questionContext });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-md p-0 flex flex-col"
      >
        <SheetHeader className="p-4 border-b border-slate-200 dark:border-slate-800">
          <SheetTitle className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
              <Bot className="w-5 h-5 text-blue-600" />
            </div>
            Ask the Coach
          </SheetTitle>
          <SheetDescription>
            The coach can see the current question. Ask for a hint or a deeper
            explanation without losing your place.
          </SheetDescription>
        </SheetHeader>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !isStreaming ? (
            <div className="text-center py-10 px-4">
              <Bot className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm text-slate-500 mb-4">
                Stuck on this question? Ask for a hint.
              </p>
              <div className="space-y-2">
                {[
                  "Give me a hint without the answer.",
                  "Why are the other options wrong?",
                  "Explain the underlying concept.",
                ].map((p) => (
                  <button
                    key={p}
                    onClick={() => handleSend(p)}
                    disabled={!conversationId}
                    className="block w-full text-left text-sm px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-300 hover:bg-blue-50/50 dark:hover:bg-blue-900/10 transition-colors disabled:opacity-50"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((m) => (
                <Bubble key={m.id} role={m.role} content={m.content} />
              ))}
              {isStreaming && (
                <Bubble
                  role="assistant"
                  content={streamingText}
                  pending={!streamingText}
                />
              )}
              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2">
                  {error}
                </div>
              )}
            </>
          )}
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 p-3">
          <div className="flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Ask a question..."
              rows={1}
              disabled={!conversationId}
              className="resize-none min-h-[44px] max-h-32"
            />
            {isStreaming ? (
              <Button
                onClick={stop}
                size="icon"
                variant="outline"
                className="h-11 w-11 shrink-0"
                aria-label="Stop"
              >
                <Square className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                onClick={() => void handleSend()}
                size="icon"
                disabled={!input.trim() || !conversationId}
                className="h-11 w-11 shrink-0 bg-blue-600 hover:bg-blue-700"
                aria-label="Send"
              >
                {!conversationId ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </Button>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Bubble({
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
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`rounded-2xl px-3 py-2 max-w-[90%] ${
          isUser
            ? "bg-blue-600 text-white"
            : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
        }`}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap text-sm leading-relaxed">
            {content}
          </p>
        ) : pending ? (
          <div className="flex items-center gap-1 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
          </div>
        ) : (
          <Markdown className="text-sm">{content}</Markdown>
        )}
      </div>
    </div>
  );
}
