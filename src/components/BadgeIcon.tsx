import { Award, Cpu, FlaskConical, Network, SlidersHorizontal, Zap } from 'lucide-react';
import type { BadgeDef } from '../engine/scoring';

export function BadgeIcon({
  icon,
  className = 'h-5 w-5',
  style,
}: {
  icon: BadgeDef['icon'];
  className?: string;
  style?: React.CSSProperties;
}) {
  switch (icon) {
    case 'network':
      return <Network className={className} style={style} aria-hidden="true" />;
    case 'sliders':
      return <SlidersHorizontal className={className} style={style} aria-hidden="true" />;
    case 'cpu':
      return <Cpu className={className} style={style} aria-hidden="true" />;
    case 'zap':
      return <Zap className={className} style={style} aria-hidden="true" />;
    case 'flask':
      return <FlaskConical className={className} style={style} aria-hidden="true" />;
    case 'award':
    default:
      return <Award className={className} style={style} aria-hidden="true" />;
  }
}
