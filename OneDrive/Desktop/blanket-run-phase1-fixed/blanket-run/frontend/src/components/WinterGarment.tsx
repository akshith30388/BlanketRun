import { motion, useReducedMotion } from 'framer-motion';
import { WinterGarmentArt } from './WinterGarmentArt';

export type GarmentKind = 'hero' | 'blanket' | 'sweater' | 'scarf' | 'gloves' | 'cap' | 'jacket';

interface WinterGarmentProps {
  kind: GarmentKind;
  size?: 'sm' | 'md' | 'lg' | 'hero';
  floatDelay?: number;
  className?: string;
  lazy?: boolean;
  caption?: string;
}

export function WinterGarment({
  kind,
  size = 'md',
  floatDelay = 0,
  className = '',
  caption,
}: WinterGarmentProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      className={`garment-stage garment-${size} ${className}`}
      initial={prefersReduced ? false : { opacity: 0, scale: 0.92 }}
      animate={{
        opacity: 1,
        scale: 1,
        y: prefersReduced ? 0 : [0, size === 'hero' ? -12 : -7, 0],
        rotateZ: prefersReduced ? 0 : [0, size === 'hero' ? 1.1 : 1.5, 0, -0.8, 0],
      }}
      transition={{
        opacity: { duration: 0.65, ease: 'easeOut' },
        scale: { duration: 0.65, ease: 'easeOut' },
        y: {
          duration: size === 'hero' ? 6.4 : 5 + floatDelay * 0.4,
          repeat: Infinity,
          ease: 'easeInOut',
          delay: floatDelay,
        },
        rotateZ: {
          duration: 8 + floatDelay * 0.6,
          repeat: Infinity,
          ease: 'easeInOut',
          delay: floatDelay,
        },
      }}
      whileHover={prefersReduced ? undefined : { scale: 1.05, rotateY: 8, rotateX: -5 }}
    >
      <div className="garment-glow" aria-hidden="true" />
      <div className="garment-image-frame">
        <WinterGarmentArt kind={kind} />
      </div>
      {caption && <span className="garment-caption">{caption}</span>}
    </motion.div>
  );
}
