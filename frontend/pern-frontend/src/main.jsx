import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import "./index.css";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <Toaster
          position="top-right"
          gutter={10}
          toastOptions={{
            duration: 3500,
            style: {
              background: "var(--color-ink-900)",
              color: "var(--color-surface)",
              fontSize: "14px",
              borderRadius: "12px",
              padding: "10px 14px",
              boxShadow: "var(--shadow-lift)",
            },
            success: {
              iconTheme: {
                primary: "var(--color-success-600)",
                secondary: "var(--color-ink-900)",
              },
            },
            error: {
              iconTheme: {
                primary: "var(--color-danger-600)",
                secondary: "var(--color-ink-900)",
              },
              duration: 5000,
            },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
