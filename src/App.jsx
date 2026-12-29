import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import NuovaPasswordScreen from "./components/NuovaPasswordScreen";
import { ToastProvider } from "./contexts/ToastContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";
import FinanzaLayout from "./components/FinanzaLayout";
import { C } from "./theme";

const LoginPage = lazy(() => import("./pages/LoginPage"));
const LegalePage = lazy(() => import("./pages/LegalePage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const CalendarioPage = lazy(() => import("./pages/CalendarioPage"));
const AttivitaPage = lazy(() => import("./pages/AttivitaPage"));
const ImpostazioniPage = lazy(() => import("./pages/ImpostazioniPage"));
const HomePage = lazy(() => import("./pages/HomePage"));
const MesiPage = lazy(() => import("./pages/MesiPage"));
const FuturoPage = lazy(() => import("./pages/FuturoPage"));
const DetrazioniPage = lazy(() => import("./pages/DetrazioniPage"));
const AbbonamentiPage = lazy(() => import("./pages/AbbonamentiPage"));
const ContiPage = lazy(() => import("./pages/ContiPage"));
const PatrimonioPage = lazy(() => import("./pages/PatrimonioPage"));
const CapitoliPage = lazy(() => import("./pages/CapitoliPage"));
const StoricoPage = lazy(() => import("./pages/StoricoPage"));
const FinanzaCategorieTab = lazy(() => import("./pages/FinanzaCategorieTab"));
const RisparmiPage = lazy(() => import("./pages/RisparmiPage"));
const ScadenzePage = lazy(() => import("./pages/ScadenzePage"));

function PageFallback() {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, padding: "60px 0" }}>
      <img src="/icon-192.png" alt="Quadra" style={{ width: 32, height: 32, borderRadius: 9, opacity: 0.7 }} />
      <span style={{ color: C.muted, fontSize: 12 }}>Caricamento...</span>
    </div>
  );
}

// Dal link "password dimenticata" si sceglie subito la nuova password, prima di ogni altra pagina.
function RecuperoPassword({ children }) {
  const { recupero } = useAuth();
  return recupero ? <NuovaPasswordScreen /> : children;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <RecuperoPassword>
        <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/privacy" element={<LegalePage tipo="privacy" />} />
            <Route path="/termini" element={<LegalePage tipo="termini" />} />
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="calendario" element={<CalendarioPage />} />
              <Route path="attivita" element={<AttivitaPage />} />
              <Route path="impostazioni" element={<ImpostazioniPage />} />
              <Route path="risparmi" element={<RisparmiPage />} />
              <Route path="scadenze" element={<ScadenzePage />} />

              <Route path="finanza" element={<FinanzaLayout />}>
                <Route index element={<HomePage />} />
                <Route path="futuro" element={<FuturoPage />} />
                <Route path="730" element={<DetrazioniPage />} />
                <Route path="abbonamenti" element={<AbbonamentiPage />} />
                <Route path="tra-voi" element={<ContiPage />} />
                <Route path="patrimonio" element={<PatrimonioPage />} />
                <Route path="mesi" element={<MesiPage />} />
                <Route path="capitoli" element={<CapitoliPage />} />
                <Route path="storico" element={<StoricoPage />} />
                <Route path="categorie" element={<FinanzaCategorieTab />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
        </RecuperoPassword>
      </ToastProvider>
    </AuthProvider>
  );
}
