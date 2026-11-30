export default function LoadingPage() {
  return (
    <div role="status" className="muted flex flex-col items-center gap-3 py-20">
      <span className="spin" aria-hidden="true" style={{ width: 28, height: 28 }} />
      불러오는 중…
    </div>
  );
}
