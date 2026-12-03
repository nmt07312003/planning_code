import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";

export default function TasksPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const homeTab = user?.preferences?.homeTab ?? "board";

  React.useEffect(() => {
    if (homeTab === "tasks") {
      void navigate({ to: "/app/tasks", replace: true });
      return;
    }
    if (homeTab === "calendar") {
      void navigate({ to: "/app/calendar", replace: true });
      return;
    }
    // Default home is the Life Planner dashboard.
    void navigate({ to: "/app/dashboard", replace: true });
  }, [homeTab, navigate]);

  return null;
}
