import Link from "next/link";

import styles from "../app/page.module.css";
import Logo from "@/components/Logo";
import { liftPagesEnabled } from "@/lib/features";
import { POLL_MINUTES } from "@/lib/polling";

export function SiteHeader({ active }: { active: "gondola" | "lifts" }) {
  // With the lift pages hidden there's nothing to navigate to, so the header
  // keeps its single-page look: the logo centered, at full size on phones.
  const showNav = liftPagesEnabled();
  return (
    <>
      <div className={styles.notice}>
        Unofficial tracker. Not affiliated with or endorsed by Palisades Tahoe.
      </div>
      <header
        className={`${styles.topbar} ${showNav ? "" : styles.topbarSolo}`}
      >
        <div className={styles.wrap}>
          <Link href="/" className={styles.brand}>
            <Logo size={46} />
            <span className={styles.wordmark}>
              GoneDown<span>La</span>
            </span>
          </Link>
          {showNav && (
            <nav className={styles.nav} aria-label="Pages">
              <Link
                href="/"
                aria-current={active === "gondola" ? "page" : undefined}
              >
                Gondola
              </Link>
              <Link
                href="/lifts"
                aria-current={active === "lifts" ? "page" : undefined}
              >
                All lifts
              </Link>
            </nav>
          )}
        </div>
      </header>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.wrap}>
        <p>
          GoneDownLa is an unofficial fan project, not affiliated with Palisades
          Tahoe. Status is checked every {POLL_MINUTES} minutes from the
          resort&apos;s public lift feed.
        </p>
      </div>
    </footer>
  );
}
