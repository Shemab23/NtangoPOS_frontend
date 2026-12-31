"use client";

// Two small motion primitives built on `motion/react`. Kept intentionally
// light (opacity + a few pixels of travel, short durations, no layout
// animations) and they respect the user's reduced-motion preference.
//
//   <Reveal>  enter / render: fades and settles content in when it mounts.
//   <Leave>   exit: wraps AnimatePresence so content can animate out before
//             it is removed (notices, inline forms, confirmation rows).

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

const EASE = [0.22, 1, 0.36, 1] as const;

export function Reveal({
  children,
  delay = 0,
  y = 12,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0.12 } : { duration: 0.4, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

export function Leave({
  show,
  children,
  className,
}: {
  show: boolean;
  children: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show ? (
        <motion.div
          className={className}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={reduce ? { duration: 0.1 } : { duration: 0.22, ease: EASE }}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/** Staggered list helper: each item fades in with a small offset. */
export function RevealList({
  children,
  className,
  step = 0.05,
}: {
  children: ReactNode;
  className?: string;
  step?: number;
}) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: step } },
      }}
    >
      {children}
    </motion.div>
  );
}

export function RevealItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={{
        hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 10 },
        show: { opacity: 1, y: 0, transition: reduce ? { duration: 0.12 } : { duration: 0.35, ease: EASE } },
      }}
    >
      {children}
    </motion.div>
  );
}
