import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="empty">
      <h1>페이지를 찾을 수 없어요</h1>
      <Link to="/">도움 요청 목록으로</Link>
    </div>
  );
}
