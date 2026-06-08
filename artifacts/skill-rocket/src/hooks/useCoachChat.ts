import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetConversationQueryKey,
  getListConversationsQueryKey,
} from "@workspace/api-client-react";

export interface CoachMessage {
  id: number | string;
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
}

interface SendOptions {
  questionContext?: string;
  /**
   * Explicit conversation id to send against. Needed when a conversation was
   * just created in the same event handler — the hook's own `conversationId`
   * prop is still the stale (pre-creation) value until the next render.
   */
  conversationId?: number;
}

/**
 * Streaming chat against the AI coach. The streaming endpoint is a raw SSE
 * route (not part of the generated client), so we consume it with fetch +
 * ReadableStream. On completion we invalidate the conversation query so the
 * canonical persisted messages are refetched.
 */
export function useCoachChat(conversationId: number | null) {
  const queryClient = useQueryClient();
  const [streamingText, setStreamingText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const sendMessage = useCallback(
    async (message: string, options?: SendOptions) => {
      const convId = options?.conversationId ?? conversationId;
      if (!convId || !message.trim() || isStreaming) return;

      setError(null);
      setStreamingText("");
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch(
          `/api/ai/conversations/${convId}/stream`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              message,
              questionContext: options?.questionContext,
            }),
            signal: controller.signal,
          },
        );

        if (!res.ok || !res.body) {
          let detail = "The coach is unavailable right now.";
          try {
            const data = await res.json();
            if (data?.error) detail = data.error;
          } catch {
            /* ignore */
          }
          throw new Error(detail);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let accumulated = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";

          for (const evt of events) {
            const line = evt.trim();
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload) continue;
            try {
              const parsed = JSON.parse(payload) as {
                token?: string;
                done?: boolean;
                error?: string;
              };
              if (parsed.error) {
                setError(parsed.error);
              } else if (parsed.token) {
                accumulated += parsed.token;
                setStreamingText(accumulated);
              }
            } catch {
              /* ignore malformed chunk */
            }
          }
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError((err as Error).message);
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
        setStreamingText("");
        await queryClient.invalidateQueries({
          queryKey: getGetConversationQueryKey(convId),
        });
        await queryClient.invalidateQueries({
          queryKey: getListConversationsQueryKey(),
        });
      }
    },
    [conversationId, isStreaming, queryClient],
  );

  return { sendMessage, streamingText, isStreaming, error, stop };
}
