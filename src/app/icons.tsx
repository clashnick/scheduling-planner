const svg = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export const MenuIcon = () => <svg {...svg}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
export const WorkIcon = ({ size = 22 }: { size?: number }) => (
  <svg {...svg} width={size} height={size}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18" /></svg>
);
export const HomeIcon = ({ size = 22 }: { size?: number }) => (
  <svg {...svg} width={size} height={size}><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" /></svg>
);
export const AllIcon = ({ size = 22 }: { size?: number }) => (
  <svg {...svg} width={size} height={size}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>
);
export const CalendarIcon = () => <svg {...svg}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>;
export const TargetIcon = () => <svg {...svg}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="0.8" fill="currentColor" /></svg>;
export const BellIcon = () => <svg {...svg}><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16zM10 20a2 2 0 0 0 4 0" /></svg>;
export const UserIcon = () => <svg {...svg} width={28} height={28}><circle cx="12" cy="8.6" r="3.8" /><path d="M5 20a7 7 0 0 1 14 0" /></svg>;
export const KindIcon = ({ kind, size = 16 }: { kind: 'work' | 'personal'; size?: number }) => (kind === 'work' ? <WorkIcon size={size} /> : <HomeIcon size={size} />);
export const SunIcon = () => <svg {...svg}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg>;
export const MoonIcon = () => <svg {...svg}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>;
export const SyncIcon = () => <svg {...svg}><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" /></svg>;
export const LogoutIcon = () => <svg {...svg}><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h11" /></svg>;
export const LoginIcon = () => <svg {...svg}><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l4 4-4 4M14 12H3" /></svg>;
export const CloudOffIcon = () => <svg {...svg}><path d="M3 3l18 18M8 7.5A6 6 0 0 1 18 11a4 4 0 0 1 2.5 6.8M16 18H7a5 5 0 0 1-1.6-9.7" /></svg>;
/** A page with lines and a folded corner. */
export const NoteIcon = ({ size = 20 }: { size?: number }) => (
  <svg {...svg} width={size} height={size}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5" /></svg>
);
export const UsersIcon = ({ size = 22 }: { size?: number }) => (
  <svg {...svg} width={size} height={size}><path d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.87M15.5 4.13a3.5 3.5 0 0 1 0 6.75" /></svg>
);
export const SearchIcon = () => <svg {...svg}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>;
/** Four-point spark: marks AI features. */
export const SparkIcon = ({ size = 20 }: { size?: number }) => (
  <svg {...svg} width={size} height={size}><path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9zM19 3v3M17.5 4.5h3M5 17v3M3.5 18.5h3" /></svg>
);
