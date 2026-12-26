'use client';

import { MotionConfig, motion } from 'framer-motion';

const FROM = { up: { y: 56 }, down: { y: -72 }, left: { x: -64 }, right: { x: 64 }, zoom: { scale: 0.9 } };

/** Brings its content in the first time it is scrolled into view. With reduced motion it only fades. */
export function Reveal({ children, from = 'up', delay = 0, className }: { children: React.ReactNode; from?: keyof typeof FROM; delay?: number; className?: string }) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, ...FROM[from] }}
        whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
        viewport={{ once: true, margin: '0px 0px -18% 0px' }}
        transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
        className={className}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
