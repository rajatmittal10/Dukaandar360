import { useEffect, useRef } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';

// Small motion building blocks. Every animation here explains a change:
// a number moving to its new value, a choice sliding to where you tapped,
// a sheet coming from where it will be dismissed to.

/** Apple-like easing: quick start, long gentle settle. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const SPRING = { type: 'spring', stiffness: 520, damping: 40, mass: 0.9 } as const;

/** Counts from the previous value to the new one, so changes are easy to follow. */
export function AnimatedNumber({ value, format, duration = 0.7 }: { value: number; format: (v: number) => string; duration?: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => format(Math.round(v)));
  const first = useRef(true);

  useEffect(() => {
    // On first show, count up from zero; afterwards, move from the old value.
    if (first.current) {
      first.current = false;
      if (!reduce) mv.set(0);
    }
    const controls = animate(mv, value, { duration: reduce ? 0 : duration, ease: EASE_OUT });
    return () => controls.stop();
  }, [value, duration, reduce, mv]);

  return <motion.span className="ax-num">{text}</motion.span>;
}

/** A tick that draws itself: confirms a bill was saved. */
export function SuccessCheck({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 72 72" aria-hidden>
      <motion.circle
        cx="36"
        cy="36"
        r="32"
        fill="none"
        stroke="var(--color-green-700)"
        strokeWidth="4"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.45, ease: EASE_OUT }}
      />
      <motion.path
        d="M22 37 L32 47 L51 27"
        fill="none"
        stroke="var(--color-green-700)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.35, delay: 0.35, ease: EASE_OUT }}
      />
    </svg>
  );
}

/** Children rise into place one after another when a screen opens. */
export const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.04 } },
};
export const riseIn = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE_OUT } },
};
