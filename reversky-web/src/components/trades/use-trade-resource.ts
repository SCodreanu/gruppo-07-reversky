import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { gameFetch, problemMessage } from "@/lib/api/browser";

export function useTradeResource<T>(path: string) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    void gameFetch<T>(path, { signal: controller.signal }).then((response) => {
      if (controller.signal.aborted) return;
      if (!response.ok && response.status === 401) {
        router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      setResult(response.ok ? { data: response.data } : { error: problemMessage(response.problem) });
    });
    return () => controller.abort();
  }, [path, attempt, router]);
  return { ...result, reload() { setResult({}); setAttempt((n) => n + 1); } };
}
