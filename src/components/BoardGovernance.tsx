import { useEffect, useState } from 'react';

type Profile = { name: string; sections: { label: string; text: string }[] };
type Person = { profileId: string; role: string; entity: string; status: string; education: string; overThree: string; accepted: string; article4: string };
type GovernanceData = {
  version: 1;
  boardGovernance: Record<string, { boardMeeting?: string; agmMeeting?: string; sourceNote?: string; people: Person[] }>;
  executiveProfiles: Record<string, Profile>;
};

const headings = ['نام و نام خانوادگی', 'سمت', 'عضو حقوقی بالادستی', 'وضعیت اجرایی', 'مقطع و رشته تحصیلی', 'عضویت در بیش از ۳ شرکت', 'قبولی سمت و ماده ۴'];

export default function BoardGovernance({ issuerId }: { issuerId: string }) {
  const [data, setData] = useState<GovernanceData>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const response = await fetch(import.meta.env.BASE_URL + 'data/board_governance.json', { signal: controller.signal });
      if (!response.ok) throw new Error('Governance data unavailable');
      const result = await response.json() as GovernanceData;
      if (result.version !== 1 || !result.boardGovernance || !result.executiveProfiles) throw new Error('Invalid governance data');
      if (!controller.signal.aborted) setData(result);
    }
    void load().catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  const board = data?.boardGovernance[issuerId];
  return <main className="mx-auto max-w-7xl px-4 py-7 md:px-6" dir="rtl">
    <h2 className="text-xl font-bold">اطلاعات اشخاص حقیقی مهم شرکت</h2>
    {!board ? <p className="mt-4" role="status">{failed ? 'بارگذاری اطلاعات اشخاص ناموفق بود.' : data
      ? 'اطلاعات اشخاص حقیقی این نماد هنوز بارگذاری نشده است' : 'در حال بارگذاری اطلاعات اشخاص…'}</p> : <>
      <p className="mt-3 text-sm">{[board.boardMeeting && 'جلسه هیئت‌مدیره ' + board.boardMeeting,
        board.agmMeeting && 'مجمع عمومی ' + board.agmMeeting].filter(Boolean).join(' · ')}</p>
      {board.sourceNote && <p className="mt-1 text-sm opacity-75">{board.sourceNote}</p>}
      <div className="my-5 overflow-x-auto rounded-xl border border-current/20">
        <table className="min-w-[860px] w-full text-right text-sm">
          <thead className="bg-emerald-500/10"><tr>{headings.map(title => <th className="p-3" scope="col" key={title}>{title}</th>)}</tr></thead>
          <tbody>{board.people.map(person => <tr key={person.profileId} className="border-t border-current/15">
            {[data?.executiveProfiles[person.profileId]?.name, person.role, person.entity, person.status,
              person.education, person.overThree, [person.accepted, person.article4].filter(Boolean).join(' / ')]
              .map((value, index) => <td key={headings[index]} className="p-3 align-top">{value || '—'}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <div className="space-y-4">{board.people.map((person, index) => {
        const profile = data?.executiveProfiles[person.profileId];
        if (!profile) return null;
        return <article key={person.profileId} className="rounded-xl border border-current/20 p-5">
          <h3 className="font-bold">{(index + 1).toLocaleString('fa-IR')}. {person.role}</h3>
          <p className="mt-1 text-sm opacity-80">{profile.name}</p>
          <dl className="mt-4 grid gap-4 md:grid-cols-2">{profile.sections.map(({label, text}) =>
            <div key={label}><dt className="font-bold">{label}</dt><dd className="mt-1 text-sm leading-7">{text}</dd></div>)}</dl>
        </article>;
      })}</div>
    </>}
  </main>;
}
