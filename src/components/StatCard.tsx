export default function StatCard({ title, value, sub, tone = 'default' }: { title: string; value: string; sub?: string; tone?: 'default'|'green'|'red'|'amber'|'blue' }) {
  const toneMap: Record<string,string> = {
    default: 'bg-white border-slate-200',
    green: 'bg-emerald-50 border-emerald-200',
    red: 'bg-rose-50 border-rose-200',
    amber: 'bg-amber-50 border-amber-200',
    blue: 'bg-sky-50 border-sky-200',
  };
  const valueTone: Record<string,string> = {
    default: 'text-slate-900', green: 'text-emerald-700', red: 'text-rose-700', amber: 'text-amber-700', blue: 'text-sky-700',
  };
  return (
    <div className={`rounded-xl border p-5 shadow-sm ${toneMap[tone]}`}>
      <div className="text-sm font-medium text-slate-600">{title}</div>
      <div className={`mt-2 text-2xl font-bold tracking-tight ${valueTone[tone]}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}
