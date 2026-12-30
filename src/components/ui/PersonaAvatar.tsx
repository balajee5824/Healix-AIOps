import React, { useEffect, useState } from 'react';
import { UserRole } from '../../types';
import { getPersonaAvatarMeta, resolveAvatarSrc } from '../../lib/personaAvatars';

export interface PersonaAvatarProps {
  role?: UserRole | null;
  photoUrl?: string | null;
  engineerId?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showRing?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PersonaAvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-[11px]',
  md: 'w-9 h-9 text-[12px]',
  lg: 'w-11 h-11 text-xs',
  xl: 'w-14 h-14 text-sm',
};

export const PersonaAvatar: React.FC<PersonaAvatarProps> = ({
  role,
  photoUrl,
  engineerId,
  name,
  size = 'md',
  showRing = true,
  className = '',
}) => {
  const meta = getPersonaAvatarMeta(role);
  const src = resolveAvatarSrc(role, photoUrl, engineerId);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const computedName = name || meta.displayName;
  const initials = computedName
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || meta.initials;

  return (
    <span
      className={`relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 select-none bg-gradient-to-tr ${meta.gradientClass} ${SIZE_CLASSES[size]} ${
        showRing ? 'ring-1 ring-white/15 border border-[var(--hx-border-strong)]' : ''
      } ${className}`}
      title={`${computedName} · ${meta.title}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={`${computedName} (${meta.title})`}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span className="font-bold text-white leading-none">{initials}</span>
      )}
    </span>
  );
};
