
import { useState, useEffect, useCallback } from "react";

import {
  getCurrentUser,
  getProfile,
  signOut,
} from "./lib/auth";

import { supabase } from "./lib/supabase";

import type { User } from "./lib/store";

import Login from "./views/Login";
import ResetPassword from "./views/ResetPassword";
import Dashboard from "./views/Dashboard";
import CreateChallan from "./views/CreateChallan";
import ChallanDetail from "./views/ChallanDetail";
import Admin from "./views/Admin";

type View =
  | { name: "login" }
  | { name: "dashboard" }
  | { name: "create" }
  | { name: "detail"; id: string }
  | { name: "admin" };

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>({ name: "login" });
  const [dashRefresh, setDashRefresh] = useState(0);

  const [authReady, setAuthReady] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    let active = true;

    // Restore the existing Supabase session.
    getCurrentUser()
      .then((currentUser) => {
        if (!active) return;

        setUser(currentUser);
        setView(
          currentUser ? { name: "dashboard" } : { name: "login" }
        );
      })
      .catch((error) => {
        if (!active) return;

        setAuthError(
          error instanceof Error
            ? error.message
            : "Unable to restore session."
        );
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });

    // Listen for login, logout, token refresh and recovery events.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      if (event === "PASSWORD_RECOVERY") {
        setPasswordRecovery(true);
        setAuthReady(true);
        return;
      }

      if (event === "SIGNED_OUT" || !session) {
        setUser(null);
        setView({ name: "login" });
        setPasswordRecovery(false);
        setAuthReady(true);
        return;
      }

      // Do not await a database call inside the auth callback.
      if (session.user) {
        queueMicrotask(() => {
          getProfile(session.user)
            .then((profile) => {
              if (!active) return;

              setUser(profile);
              setView((current) =>
                current.name === "login"
                  ? { name: "dashboard" }
                  : current
              );
            })
            .catch((error) => {
              if (!active) return;

              setAuthError(
                error instanceof Error
                  ? error.message
                  : "Unable to load profile."
              );
            })
            .finally(() => {
              if (active) setAuthReady(true);
            });
        });
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleLogin = useCallback((loggedInUser: User) => {
    setAuthError("");
    setUser(loggedInUser);
    setView({ name: "dashboard" });
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await signOut();
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : "Logout failed."
      );
    }
  }, []);

  const handleRecoveryComplete = useCallback(async () => {
    setPasswordRecovery(false);

    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
      setView(currentUser ? { name: "dashboard" } : { name: "login" });
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : "Unable to load account."
      );
    }
  }, []);

  const goToDashboard = useCallback(() => {
    setDashRefresh((n) => n + 1);
    setView({ name: "dashboard" });
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-500">
          Loading SecureChallan...
        </p>
      </div>
    );
  }

  if (passwordRecovery) {
    return <ResetPassword onComplete={handleRecoveryComplete} />;
  }

  if (authError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md text-center">
          <p className="text-red-600 mb-4">{authError}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-[#1e3a5f] text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!user || view.name === "login") {
    return <Login onLogin={handleLogin} />;
  }

  if (view.name === "dashboard") {
    return (
      <Dashboard
        user={user}
        refreshKey={dashRefresh}
        onView={(id) => setView({ name: "detail", id })}
        onCreate={() => setView({ name: "create" })}
        onAdmin={() => setView({ name: "admin" })}
        onLogout={handleLogout}
      />
    );
  }

  if (view.name === "create") {
    return (
      <CreateChallan
        user={user}
        onCreated={(id) => {
          setDashRefresh((n) => n + 1);
          setView({ name: "detail", id });
        }}
        onCancel={goToDashboard}
      />
    );
  }

  if (view.name === "detail") {
    return (
      <ChallanDetail
        id={view.id}
        user={user}
        onBack={goToDashboard}
      />
    );
  }

  if (view.name === "admin") {
    return (
      <Admin
        user={user}
        onBack={goToDashboard}
        onView={(id) => setView({ name: "detail", id })}
      />
    );
  }

  return null;
}
