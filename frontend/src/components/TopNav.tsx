import { Link } from 'react-router-dom';

type NavItem = {
  label: string;
  href?: string;
  to?: string;
  active?: boolean;
  onClick?: () => void;
};

interface TopNavProps {
  items: NavItem[];
}

export default function TopNav({ items }: TopNavProps) {
  return (
    <nav className="portal-navbar">
      <div className="portal-brand-wrap">
        <div className="portal-logo" aria-hidden="true">
          <span className="portal-logo-glow" />
          <span className="portal-logo-orbit" />
          <span className="portal-logo-core">UP</span>
        </div>
        <div className="portal-brand-copy">
          <div className="portal-brand">Университетский портал</div>
          <div className="portal-brand-subtitle">Академическая система</div>
        </div>
      </div>

      <div className="portal-nav-links">
        {items.map((item) =>
          item.to ? (
            <Link key={`${item.label}-${item.to}`} to={item.to} className={`portal-nav-link ${item.active ? 'active' : ''}`}>
              {item.label}
            </Link>
          ) : item.href ? (
            <a key={`${item.label}-${item.href}`} href={item.href} className={`portal-nav-link ${item.active ? 'active' : ''}`}>
              {item.label}
            </a>
          ) : (
            <button
              key={item.label}
              className={`portal-nav-link ${item.active ? 'active' : ''}`}
              onClick={item.onClick}
              type="button"
            >
              {item.label}
            </button>
          ),
        )}
      </div>
    </nav>
  );
}
