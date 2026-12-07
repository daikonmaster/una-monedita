"use client";

import { useStore } from "./store";
import { StateView } from "./ui";

// Placeholder: la pantalla real llega en la Task 5.
export function HabitosScreen() {
  const { habitsState, loadHabits } = useStore();
  if (habitsState === "error") return <StateView kind="error" onRetry={() => void loadHabits()} />;
  if (habitsState !== "ready") return <StateView kind="loading" />;
  return (
    <div className="app-scroll" style={{ height: "100%", overflowY: "auto", padding: "8px 16px 24px" }}>
      <h2 className="display" style={{ fontSize: 26, margin: 0 }}>Hábitos</h2>
    </div>
  );
}
