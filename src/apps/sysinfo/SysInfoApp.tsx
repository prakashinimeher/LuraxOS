import { useEffect, useState } from 'react';
import { Cpu } from 'lucide-react';
import { LuraxLogo } from '../../components/AppIcon';
import { formatBytes } from '../../core/FileSystem/vfsLogic';
import {
  getLocalNetworkSnapshot,
  type LocalNetworkSnapshot,
} from '../../services/network/localNetworkInfo';

export default function SysInfoApp() {
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [netInfo, setNetInfo] = useState<LocalNetworkSnapshot | null>(null);

  useEffect(() => {
    if (navigator.storage?.estimate) {
      void navigator.storage.estimate().then((est) => {
        if (typeof est.usage === 'number' && typeof est.quota === 'number') {
          setStorage({ usage: est.usage, quota: est.quota });
        }
      });
    }
    void getLocalNetworkSnapshot().then(setNetInfo);
  }, []);

  const navWithMem = navigator as Navigator & { deviceMemory?: number };

  const specs = [
    { label: 'Operating System', value: 'LuraxOS 0.1.0' },
    { label: 'Creator', value: 'Yashowant Meher' },
    { label: 'Runtime Environment', value: 'Browser Sandbox (Web Engine)' },
    {
      label: 'Client IP Address',
      value: netInfo ? netInfo.clientIp : 'Detecting...',
    },
    ...(netInfo?.localIp
      ? [{ label: 'Local Interface IP', value: netInfo.localIp }]
      : []),
    {
      label: 'Gateway & Host',
      value: netInfo ? `${netInfo.gateway} (${netInfo.host})` : window.location.host,
    },
    {
      label: 'DNS Servers',
      value: netInfo ? netInfo.dnsServers.join(', ') : '8.8.8.8, 1.1.1.1',
    },
    {
      label: 'Link Speed / Type',
      value: netInfo
        ? `${netInfo.effectiveType.toUpperCase()}${netInfo.downlinkMbps ? ` · ${netInfo.downlinkMbps} Mbps` : ''}${netInfo.rttMs !== null ? ` · ${netInfo.rttMs} ms` : ''}`
        : navigator.onLine
          ? 'Online'
          : 'Offline',
    },
    {
      label: 'Logical CPU Threads',
      value: navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} cores` : 'Unavailable',
    },
    {
      label: 'Approximate Device RAM',
      value: navWithMem.deviceMemory ? `${navWithMem.deviceMemory} GB (capped)` : 'Unavailable',
    },
    { label: 'Viewport Resolution', value: `${window.innerWidth} × ${window.innerHeight}` },
    { label: 'Screen Resolution', value: `${window.screen.width} × ${window.screen.height}` },
    { label: 'Language', value: navigator.language },
    { label: 'Network Status', value: navigator.onLine ? 'Online' : 'Offline' },
    {
      label: 'IndexedDB Quota',
      value: storage ? `${formatBytes(storage.usage)} / ${formatBytes(storage.quota)}` : 'Estimating...',
    },
  ];

  return (
    <div className="h-full overflow-y-auto bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-6 space-y-6">
      <div className="flex items-center gap-4">
        <LuraxLogo className="w-12 h-12" />
        <div>
          <h2 className="text-lg font-semibold">LuraxOS System Information</h2>
          <p className="text-xs text-slate-500">Your World. Your Workspace. Your OS.</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
        {specs.map((item) => (
          <div key={item.label} className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-blue-500" />
              {item.label}
            </span>
            <span className="font-mono font-medium text-right tabular-nums">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
