'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AdminIcon, type IconName } from './AdminIcon';

type NavLink = { href: string; label: string; icon: IconName };

export const NAV_GROUPS: { title: string; links: NavLink[] }[] = [
  {
    title: 'Overview',
    links: [
      { href: '/admin', label: 'Dashboard', icon: 'dashboard' },
      { href: '/admin/enquiries', label: 'Enquiries', icon: 'inbox' },
    ],
  },
  {
    title: 'Home page',
    links: [
      { href: '/admin/home', label: 'Hero & home blocks', icon: 'home' },
      { href: '/admin/testimonials', label: 'Customer reviews', icon: 'star' },
      { href: '/admin/popup-poster', label: 'Pop-up poster', icon: 'megaphone' },
    ],
  },
  {
    title: 'Content',
    links: [
      { href: '/admin/vehicles', label: 'Vehicles', icon: 'vehicles' },
      { href: '/admin/packages', label: 'Packages', icon: 'packages' },
      { href: '/admin/services', label: 'Services', icon: 'services' },
      { href: '/admin/gallery', label: 'Gallery', icon: 'gallery' },
      { href: '/admin/destinations', label: 'Destinations', icon: 'destinations' },
      { href: '/admin/about', label: 'About', icon: 'about' },
      { href: '/admin/media', label: 'Images', icon: 'folder' },
    ],
  },
  {
    title: 'Settings',
    links: [
      { href: '/admin/contact', label: 'Contact settings', icon: 'contact' },
      { href: '/admin/contact#top-bar', label: 'Header & top bar', icon: 'phone' },
      { href: '/admin/account', label: 'Account', icon: 'account' },
    ],
  },
];

/** Whether a nav link is the current page (links to a section of a page are never "current"). */
export function isCurrent(href: string, path: string): boolean {
  if (href.includes('#')) return false;
  return href === '/admin' ? path === '/admin' : path === href || path.startsWith(`${href}/`);
}

/** Title of the current admin page for the top bar (the nav label of the section it belongs to). */
export function pageTitle(path: string): string {
  for (const g of NAV_GROUPS) for (const l of g.links) if (isCurrent(l.href, path)) return l.label;
  return 'Admin';
}

export function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav className="adm-nav" aria-label="Admin">
      {NAV_GROUPS.map((g) => (
        <div key={g.title} className="adm-nav-section" role="group" aria-labelledby={`adm-nav-${g.title.replace(/\W+/g, '-')}`}>
          <span className="adm-nav-group" id={`adm-nav-${g.title.replace(/\W+/g, '-')}`}>
            {g.title}
          </span>
          {g.links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={isCurrent(l.href, path) ? 'page' : undefined} onClick={onNavigate}>
              <AdminIcon name={l.icon} />
              <span>{l.label}</span>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
