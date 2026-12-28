"use client";

// Sidebar "Library" item: already on the library, so it takes you back to the
// top level (all folders, no search/filter) instead of doing nothing.
export default function LibraryNavButton({ className, title, children }: { className?: string; title?: string; children?: React.ReactNode }) {
  return (
    <button type="button" className={className} title={title} onClick={() => window.dispatchEvent(new Event("spk:library-reset"))}>
      {children}
    </button>
  );
}
