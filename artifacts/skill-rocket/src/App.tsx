import React, { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, UserProfile, Show, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { Switch, Route, useLocation, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useGetMe } from "@workspace/api-client-react";

import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";

import LandingPage from "@/pages/LandingPage";
import Dashboard from "@/pages/Dashboard";
import Certifications from "@/pages/Certifications";
import CertificationDetail from "@/pages/CertificationDetail";
import PracticeSession from "@/pages/PracticeSession";
import Coach from "@/pages/Coach";
import Journey from "@/pages/Journey";
import JourneyDetail from "@/pages/JourneyDetail";
import ExamSession from "@/pages/ExamSession";
import Results from "@/pages/Results";
import Library from "@/pages/Library";
import Coding from "@/pages/Coding";
import CodingChallenge from "@/pages/CodingChallenge";
import Labs from "@/pages/Labs";
import LabSimulation from "@/pages/LabSimulation";
import Team from "@/pages/Team";
import ContentSources from "@/pages/ContentSources";
import AppShell from "@/components/layout/AppShell";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "hsl(221, 83%, 53%)",
    colorForeground: "hsl(222, 47%, 11%)",
    colorMutedForeground: "hsl(215, 16%, 47%)",
    colorDanger: "hsl(0, 84%, 60%)",
    colorBackground: "hsl(0, 0%, 100%)",
    colorInput: "hsl(0, 0%, 100%)",
    colorInputForeground: "hsl(222, 47%, 11%)",
    colorNeutral: "hsl(214, 32%, 91%)",
    fontFamily: "'Inter', sans-serif",
    borderRadius: "0.5rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-white rounded-2xl w-[440px] max-w-full overflow-hidden shadow-xl border border-slate-200",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-slate-900 font-bold",
    headerSubtitle: "text-slate-500",
    socialButtonsBlockButtonText: "text-slate-700 font-medium",
    formFieldLabel: "text-slate-700 font-medium",
    footerActionLink: "text-blue-600 hover:text-blue-700 font-medium",
    footerActionText: "text-slate-500",
    dividerText: "text-slate-400",
    identityPreviewEditButton: "text-blue-600 hover:text-blue-700",
    formFieldSuccessText: "text-green-600",
    alertText: "text-red-600",
    logoBox: "h-12",
    logoImage: "h-12",
    socialButtonsBlockButton: "border-slate-200 hover:bg-slate-50",
    formButtonPrimary: "bg-blue-600 hover:bg-blue-700 shadow-sm",
    formFieldInput: "border-slate-200 focus:border-blue-600 focus:ring-1 focus:ring-blue-600",
    footerAction: "bg-slate-50 border-t border-slate-100",
    dividerLine: "bg-slate-200",
    alert: "bg-red-50 border border-red-200",
    otpCodeFieldInput: "border-slate-200 focus:border-blue-600 focus:ring-1 focus:ring-blue-600",
    formFieldRow: "mb-4",
    main: "px-8 py-10",
  },
};

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <Redirect to="/dashboard" />
      </Show>
      <Show when="signed-out">
        <LandingPage />
      </Show>
    </>
  );
}

function ProtectedRoute({ component: Component, ...rest }: any) {
  return (
    <Route {...rest}>
      {(params) => (
        <>
          <Show when="signed-in">
            <AppShell>
              <Component params={params} />
            </AppShell>
          </Show>
          <Show when="signed-out">
            <Redirect to="/" />
          </Show>
        </>
      )}
    </Route>
  );
}

function ManagerGate({ children }: { children: React.ReactNode }) {
  const { data: dbUser, isLoading } = useGetMe();
  if (isLoading) {
    return (
      <div className="p-8 max-w-7xl mx-auto">
        <Skeleton className="h-10 w-64 mb-8" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }
  if (dbUser?.role !== "manager") {
    return <Redirect to="/dashboard" />;
  }
  return <>{children}</>;
}

function ManagerRoute({ component: Component, ...rest }: any) {
  return (
    <Route {...rest}>
      {(params) => (
        <>
          <Show when="signed-in">
            <AppShell>
              <ManagerGate>
                <Component params={params} />
              </ManagerGate>
            </AppShell>
          </Show>
          <Show when="signed-out">
            <Redirect to="/" />
          </Show>
        </>
      )}
    </Route>
  );
}

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function ProfilePage() {
  return (
    <div className="p-4 sm:p-8 flex justify-center">
      <UserProfile routing="path" path={`${basePath}/profile`} />
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClientLocal = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        queryClientLocal.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClientLocal]);

  return null;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Welcome to Mission Control",
            subtitle: "Sign in to resume your practice",
          },
        },
        signUp: {
          start: {
            title: "Launch Your Career",
            subtitle: "Create your account to start practicing",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Switch>
            <Route path="/" component={HomeRedirect} />
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            
            <ProtectedRoute path="/dashboard" component={Dashboard} />
            <ProtectedRoute path="/journey" component={Journey} />
            <ProtectedRoute path="/journey/:certId" component={JourneyDetail} />
            <ProtectedRoute path="/coach" component={Coach} />
            <ProtectedRoute path="/certifications" component={Certifications} />
            <ProtectedRoute path="/certifications/:id" component={CertificationDetail} />
            <ProtectedRoute path="/practice/:sessionId" component={PracticeSession} />
            <ProtectedRoute path="/exam/:sessionId" component={ExamSession} />
            <ProtectedRoute path="/results/:sessionId" component={Results} />
            <ProtectedRoute path="/library" component={Library} />
            <ProtectedRoute path="/coding" component={Coding} />
            <ProtectedRoute path="/coding/:id" component={CodingChallenge} />
            <ProtectedRoute path="/labs" component={Labs} />
            <ProtectedRoute path="/labs/:id" component={LabSimulation} />
            <ManagerRoute path="/team" component={Team} />
            <ManagerRoute path="/content-sources" component={ContentSources} />
            <ProtectedRoute path="/profile/:rest*?" component={ProfilePage} />

            <Route component={NotFound} />
          </Switch>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
