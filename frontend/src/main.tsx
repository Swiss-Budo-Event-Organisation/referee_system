import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./styles/main.scss";
import "./i18n";
import App from "./App.tsx";
import QueryDevtools from "./components/QueryDevtools.tsx";

const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <App />
            <QueryDevtools />
        </QueryClientProvider>
    </StrictMode>,
);
