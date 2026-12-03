import { useEffect, useRef } from "react";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

let scriptPromise = null;
const loadGsi = () => {
  if (window.google?.accounts?.id) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.defer = true;
    s.onload = () => resolve(true);
    s.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.head.appendChild(s);
  });

  return scriptPromise;
};

// Google renders its own cross-origin iframe, which cannot show a CSS focus
// ring. We keep the iframe for pointer users but take it out of the tab order
// and put a native, keyboard-focusable button over it. Enter or Space opens
// Google's account chooser through the same initialized callback.
export default function GoogleSignInButton({ onCredential }) {
  const containerRef = useRef(null);
  const callbackRef = useRef(onCredential);

  // Always call the latest callback without re-initializing Google
  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let cancelled = false;
    let observer = null;

    if (!CLIENT_ID) {
      console.error("VITE_GOOGLE_CLIENT_ID is missing. Add it to frontend/.env and restart Vite.");
      return;
    }

    const hideFromTabOrder = () => {
      const frame = containerRef.current?.querySelector("iframe");
      if (!frame) return false;
      frame.tabIndex = -1;
      frame.setAttribute("aria-hidden", "true");
      return true;
    };

    loadGsi().then((ok) => {
      if (!ok || cancelled || !containerRef.current) return;

      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: (response) => callbackRef.current?.(response.credential),
        ux_mode: "popup",
      });

      const available = containerRef.current.clientWidth || 320;
      window.google.accounts.id.renderButton(containerRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        logo_alignment: "center",
        width: Math.max(200, Math.min(320, available)),
      });

      if (!hideFromTabOrder() && containerRef.current) {
        observer = new MutationObserver(() => {
          if (hideFromTabOrder()) observer?.disconnect();
        });
        observer.observe(containerRef.current, { childList: true, subtree: true });
      }
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, []);

  const handleKeyboard = () => {
    try {
      window.google?.accounts?.id?.prompt?.();
    } catch {
      containerRef.current?.querySelector("iframe")?.focus();
    }
  };

  return (
    <div className="relative mx-auto w-full max-w-[320px]">
      <div
        ref={containerRef}
        className="flex min-h-[44px] w-full justify-center overflow-hidden rounded-field"
      />
      <button
        type="button"
        onClick={handleKeyboard}
        aria-label="Continue with Google"
        className="pointer-events-none absolute inset-0 rounded-field focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
      />
    </div>
  );
}
