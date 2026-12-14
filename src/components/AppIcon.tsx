import React from 'react';
import {
  Activity,
  ArrowLeftRight,
  BookOpen,
  Brush,
  Calculator,
  Camera,
  CheckSquare,
  Clock,
  CloudSun,
  Code2,
  Cpu,
  Download,
  FileText,
  FolderOpen,
  Gamepad2,
  Globe,
  Image,
  Mic,
  Package,
  PlayCircle,
  Settings,
  ShoppingBag,
  Table,
  Terminal,
  Calendar,
} from 'lucide-react';
import type { AppId } from '../types/os';
import { APP_MAP } from '../core/ApplicationManager/appRegistry';

const ICON_COMPONENTS: Record<string, React.ComponentType<{ className?: string }>> = {
  FolderOpen,
  Code2,
  FileText,
  Globe,
  Terminal,
  Package,
  Calculator,
  PlayCircle,
  Image,
  BookOpen,
  Settings,
  ShoppingBag,
  Calendar,
  Clock,
  Download,
  Activity,
  CloudSun,
  Cpu,
  Camera,
  Brush,
  Mic,
  CheckSquare,
  ArrowLeftRight,
  Table,
  Gamepad2,
};

export function LuraxLogo({ className = 'w-8 h-8' }: { className?: string }) {
  const gradId = React.useId();
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="40" height="40" rx="12" fill={`url(#${gradId})`} fillOpacity="0.16" stroke={`url(#${gradId})`} strokeWidth="2.2" />
      <path d="M16 14V32H30" stroke={`url(#${gradId})`} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="31" cy="17" r="3.5" fill="#38bdf8" />
    </svg>
  );
}

export function AppIcon({
  appId,
  size = 'md',
}: {
  appId: AppId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const app = APP_MAP[appId];
  const Icon = ICON_COMPONENTS[app?.iconName ?? 'FolderOpen'] ?? FolderOpen;

  const boxSizes = {
    xs: 'w-5 h-5 rounded-md',
    sm: 'w-7 h-7 rounded-lg',
    md: 'w-9 h-9 rounded-xl',
    lg: 'w-12 h-12 rounded-2xl',
  };

  const iconSizes = {
    xs: 'w-3 h-3',
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-6 h-6',
  };

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 border border-white/15 shadow-sm ${boxSizes[size]}`}
      style={{
        background: `linear-gradient(135deg, ${app?.accentTint ?? '#3b82f6'}33, ${app?.accentTint ?? '#3b82f6'}18)`,
        color: app?.accentTint ?? '#3b82f6',
      }}
    >
      <Icon className={iconSizes[size]} />
    </span>
  );
}
