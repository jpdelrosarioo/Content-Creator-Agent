export default function Loading() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="space-y-2.5">
        <div className="h-3 w-20 rounded-full bg-black/[0.07]" />
        <div className="h-8 w-52 rounded-xl bg-black/[0.08]" />
        <div className="h-4 w-96 max-w-full rounded-lg bg-black/[0.05]" />
      </div>

      <div className="space-y-5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-36 rounded-3xl border border-black/[0.06] bg-white"
          />
        ))}
      </div>
    </div>
  );
}
