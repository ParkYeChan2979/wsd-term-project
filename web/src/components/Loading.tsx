export function Loading({ text = '불러오는 중...' }: { text?: string }) {
  return <p className="empty">{text}</p>;
}
