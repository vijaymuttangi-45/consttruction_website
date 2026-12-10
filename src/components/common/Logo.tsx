import { HardHat } from 'lucide-react';

interface LogoProps {
  collapsed?: boolean;
  light?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function Logo({ collapsed = false, light = false, size = 'md' }: LogoProps) {
  const iconBox =
    size === 'lg' ? 'h-11 w-11 rounded-xl' : size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl';
  const textSize = size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${iconBox} flex shrink-0 items-center justify-center bg-gradient-to-br from-navy-800 to-navy-950 text-white shadow-sm ring-1 ring-white/10`}
      >
        <HardHat className={size === 'sm' ? 'h-4 w-4 text-accent-400' : 'h-5 w-5 text-accent-400'} />
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span
            className={`${textSize} font-extrabold tracking-tight ${
              light ? 'text-white' : 'text-navy-900 dark:text-white'
            }`}
          >
            BUILD<span className="text-accent-500">TRACK</span>
          </span>
          <span
            className={`mt-0.5 text-[10px] font-medium tracking-wider uppercase ${
              light ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Smart Construction
          </span>
        </div>
      )}
    </div>
  );
}
