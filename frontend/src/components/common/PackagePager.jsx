import { useEffect, useState } from "react";
export function usePackagePage(items, selectedId) {
  const [page, setPage] = useState(() => Math.max(0, Math.floor(items.findIndex(p => p.id === selectedId) / 4)));
  const pages = Math.max(1, Math.ceil(items.length / 4));
  const current = Math.min(page, pages - 1);
  useEffect(() => { if (page !== current) setPage(current); }, [page, current]);
  return { page: current, pages, setPage, visible: items.slice(current * 4, current * 4 + 4) };
}
export default function PackagePager({ pagination, onBrowse }) {
  const { page, pages, setPage } = pagination;
  if (pages <= 1) return null;
  function move(n) { setPage(n); onBrowse?.(); }
  return <nav className="pp-package-pagination" aria-label="Package pages"><button type="button" disabled={page === 0} onClick={e => { move(page - 1); if (e.detail > 0) e.currentTarget.blur(); }}>← Previous packages</button><span aria-live="polite">Page {page + 1} of {pages}</span><button type="button" disabled={page + 1 >= pages} onClick={e => { move(page + 1); if (e.detail > 0) e.currentTarget.blur(); }}>Next packages →</button></nav>;
}
