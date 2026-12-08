import React, { useState } from 'react';
import { Film } from 'lucide-react';

interface AnimePosterProps {
  src: string;
  alt: string;
  className?: string;
  progressPercent?: number;
}

export const AnimePoster: React.FC<AnimePosterProps> = ({
  src,
  alt,
  className = '',
  progressPercent,
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-slate-200 dark:bg-[#182032] aspect-[3/4] shrink-0 ${className}`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="h-full w-full flex flex-col items-center justify-center p-3 text-center bg-gradient-to-br from-slate-200 to-slate-300 dark:from-[#171f30] dark:to-[#0f1420] text-slate-600 dark:text-slate-400">
          <Film className="w-7 h-7 mb-2 opacity-60" />
          <span className="text-xs font-medium line-clamp-3 leading-snug">{alt}</span>
        </div>
      )}

      {typeof progressPercent === 'number' && progressPercent > 0 && (
        <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/50">
          <div
            className="h-full bg-rose-500 transition-[width] duration-200"
            style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
          />
        </div>
      )}
    </div>
  );
};
