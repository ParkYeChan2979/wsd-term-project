interface Props {
  page: number;
  size: number;
  total: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, size, total, onChange }: Props) {
  const last = Math.max(1, Math.ceil(total / size));
  if (last <= 1) return null;
  return (
    <nav className="pagination" aria-label="페이지">
      <button className="btn btn-secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        이전
      </button>
      <span className="muted small">
        {page} / {last}
      </span>
      <button
        className="btn btn-secondary"
        disabled={page >= last}
        onClick={() => onChange(page + 1)}
      >
        다음
      </button>
    </nav>
  );
}
