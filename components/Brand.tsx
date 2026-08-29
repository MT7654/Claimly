import Link from "next/link";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link className="brand" href="/" aria-label="Claimly home">
      <span className="brand-mark" aria-hidden="true"><span>C</span></span>
      {!compact && <span>Claimly</span>}
    </Link>
  );
}

export function AppHeader({ action }: { action?: React.ReactNode }) {
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Brand />
        <div className="header-action">{action}</div>
      </div>
    </header>
  );
}

