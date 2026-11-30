export type Co2Level = {
  label: string;
  hint: string;
  /** Tailwind classes (kept as full strings so Tailwind can detect them). */
  text: string;
  badge: string;
  /** Hex color for charts. */
  color: string;
};

export const CO2_THRESHOLDS = { moderate: 800, poor: 1200, unhealthy: 2000 } as const;

export function getCo2Level(ppm: number): Co2Level {
  if (ppm < CO2_THRESHOLDS.moderate) {
    return {
      label: "Good",
      hint: "Fresh air",
      text: "text-emerald-600 dark:text-emerald-400",
      badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      color: "#10b981",
    };
  }
  if (ppm < CO2_THRESHOLDS.poor) {
    return {
      label: "Moderate",
      hint: "Consider ventilating",
      text: "text-yellow-600 dark:text-yellow-400",
      badge: "bg-yellow-500/10 text-yellow-700 dark:text-yellow-300",
      color: "#eab308",
    };
  }
  if (ppm < CO2_THRESHOLDS.unhealthy) {
    return {
      label: "Poor",
      hint: "Ventilate soon",
      text: "text-orange-600 dark:text-orange-400",
      badge: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
      color: "#f97316",
    };
  }
  return {
    label: "Unhealthy",
    hint: "Ventilate now",
    text: "text-red-600 dark:text-red-400",
    badge: "bg-red-500/10 text-red-700 dark:text-red-300",
    color: "#ef4444",
  };
}
