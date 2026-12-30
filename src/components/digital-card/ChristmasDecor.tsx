"use client";

import React from "react";

const HEADER_FLAKES = [
  { left: "6%", size: 5, delay: "0s", duration: "6.5s" },
  { left: "16%", size: 4, delay: "1.4s", duration: "7.8s" },
  { left: "26%", size: 6, delay: "0.7s", duration: "6.1s" },
  { left: "38%", size: 4, delay: "2.5s", duration: "8.2s" },
  { left: "50%", size: 5, delay: "0.3s", duration: "7.1s" },
  { left: "62%", size: 6, delay: "1.9s", duration: "6.8s" },
  { left: "74%", size: 4, delay: "0.9s", duration: "7.9s" },
  { left: "84%", size: 5, delay: "2.1s", duration: "6.4s" },
  { left: "93%", size: 4, delay: "1.1s", duration: "7.5s" },
];

const PAGE_FLAKES = [
  { left: "4%", size: 5, delay: "0s", duration: "12s" },
  { left: "12%", size: 7, delay: "3s", duration: "14s" },
  { left: "21%", size: 4, delay: "1.5s", duration: "11s" },
  { left: "31%", size: 6, delay: "4.5s", duration: "15s" },
  { left: "43%", size: 4, delay: "2s", duration: "13s" },
  { left: "55%", size: 6, delay: "0.8s", duration: "12.5s" },
  { left: "67%", size: 5, delay: "3.7s", duration: "14.5s" },
  { left: "78%", size: 7, delay: "1.2s", duration: "13.5s" },
  { left: "87%", size: 4, delay: "2.8s", duration: "11.5s" },
  { left: "94%", size: 6, delay: "4.1s", duration: "15.5s" },
];

const BULB_COLORS = [
  { color: "#ef4444", glow: "rgba(239, 68, 68, 0.85)", delay: "0s" },
  { color: "#fbbf24", glow: "rgba(251, 191, 36, 0.85)", delay: "0.4s" },
  { color: "#22c55e", glow: "rgba(34, 197, 94, 0.85)", delay: "0.8s" },
  { color: "#fef3c7", glow: "rgba(254, 243, 199, 0.9)", delay: "1.2s" },
  { color: "#ef4444", glow: "rgba(239, 68, 68, 0.85)", delay: "1.6s" },
  { color: "#fbbf24", glow: "rgba(251, 191, 36, 0.85)", delay: "0.3s" },
  { color: "#22c55e", glow: "rgba(34, 197, 94, 0.85)", delay: "0.9s" },
  { color: "#fef3c7", glow: "rgba(254, 243, 199, 0.9)", delay: "1.4s" },
  { color: "#ef4444", glow: "rgba(239, 68, 68, 0.85)", delay: "0.6s" },
  { color: "#fbbf24", glow: "rgba(251, 191, 36, 0.85)", delay: "1.1s" },
  { color: "#22c55e", glow: "rgba(34, 197, 94, 0.85)", delay: "1.7s" },
];

export function ChristmasSnowfall({ variant = "header" }: { variant?: "header" | "page" }) {
  const flakes = variant === "page" ? PAGE_FLAKES : HEADER_FLAKES;
  const animClass = variant === "page" ? "animate-snowfall-page" : "animate-snowfall";

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden pointer-events-none select-none z-10"
    >
      {flakes.map((flake, i) => (
        <span
          key={i}
          className={`absolute -top-3 rounded-full bg-white/90 ${animClass}`}
          style={{
            left: flake.left,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
            boxShadow: "0 0 6px rgba(255, 255, 255, 0.85)",
          }}
        />
      ))}
    </div>
  );
}

export function ChristmasLightsBar() {
  return (
    <div
      aria-hidden="true"
      className="absolute top-0 left-0 right-0 h-8 pointer-events-none select-none z-20 overflow-hidden"
    >
      {/* Delicate wire */}
      <svg
        viewBox="0 0 420 28"
        preserveAspectRatio="none"
        className="w-full h-full opacity-75"
      >
        <path
          d="M0,4 Q35,16 70,5 T140,6 T210,5 T280,6 T350,5 T420,4"
          fill="none"
          stroke="rgba(15, 23, 42, 0.45)"
          strokeWidth="1.5"
        />
      </svg>
      {/* Twinkling fairy bulbs */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-around px-2">
        {BULB_COLORS.map((bulb, idx) => (
          <span
            key={idx}
            className="animate-twinkle rounded-full"
            style={{
              width: "7px",
              height: "9px",
              marginTop: idx % 2 === 0 ? "5px" : "9px",
              backgroundColor: bulb.color,
              boxShadow: `0 0 8px 2px ${bulb.glow}`,
              animationDelay: bulb.delay,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function ChristmasGreetingBadge() {
  return (
    <div
      aria-hidden="true"
      className="absolute bottom-3 left-3 z-20 pointer-events-none select-none"
    >
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-950/75 border border-amber-300/60 backdrop-blur-sm text-[10px] font-semibold tracking-wide text-amber-50 shadow-md">
        <span>🎄</span>
        <span>Merry Christmas</span>
      </span>
    </div>
  );
}

export function ChristmasHollyAccent() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 44 36"
      className="absolute -top-2 -right-2 w-9 h-8 z-30 pointer-events-none select-none drop-shadow-md"
    >
      {/* Left holly leaf */}
      <path
        d="M21 19 C13 18 7 12 4 6 C11 7 18 10 21 16 Z"
        fill="#15803d"
        stroke="#052e16"
        strokeWidth="1"
      />
      {/* Right holly leaf */}
      <path
        d="M23 19 C28 11 35 8 41 10 C36 16 30 20 23 20 Z"
        fill="#16a34a"
        stroke="#052e16"
        strokeWidth="1"
      />
      {/* Three bright crimson berries */}
      <circle cx="20" cy="18" r="3.6" fill="#dc2626" stroke="#7f1d1d" strokeWidth="0.7" />
      <circle cx="25" cy="17.5" r="3.4" fill="#ef4444" stroke="#7f1d1d" strokeWidth="0.7" />
      <circle cx="22.5" cy="22" r="3.4" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="0.7" />
      {/* Tiny highlights on berries */}
      <circle cx="19" cy="16.8" r="1" fill="#fecaca" />
      <circle cx="24.2" cy="16.4" r="0.9" fill="#fecaca" />
      <circle cx="21.7" cy="20.8" r="0.9" fill="#fecaca" />
    </svg>
  );
}
