import Avatar from "../../components/Avatar.jsx";
import { LogoMark } from "../../components/Logo.jsx";
import QrCode from "../../components/QrCode.jsx";
import { formatNumber, plural } from "../../lib/format.js";

// H1: QR code, join address, and the accepted players.
export default function LobbyStage({ view }) {
  const accepted = view.players.accepted;
  const quiz = view.quizzes.find((q) => q.id === view.quizId);
  return (
    <div className="grid flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-[4cqw]">
      <div className="rounded-[2.2cqw] bg-night-850 p-[1.2cqw] shadow-2xl ring-1 ring-white/5">
        <div className="rounded-[1.4cqw] bg-white p-[1cqw]">
          <QrCode text={window.location.origin} className="size-[min(28cqw,58cqh)]" />
        </div>
        <p className="mt-[1cqw] text-center font-mono text-[1.8cqw] font-bold break-all text-leaf-300">{window.location.host}</p>
      </div>

      <div className="flex min-w-0 flex-col gap-[1.6cqw]">
        <div>
          <p className="flex items-center gap-[0.8cqw] text-[1.3cqw] font-bold text-night-300">
            <LogoMark className="h-[1.4cqw] w-[2.2cqw]" />
            Knowlers · {view.quizTitle}
          </p>
          <h1 className="mt-[0.6cqw] text-[4cqw] leading-tight font-black text-balance">Scan to join the quiz</h1>
        </div>

        <div className="flex flex-wrap items-center gap-[1cqw]">
          <span className="rounded-full bg-leaf-400 px-[1.4cqw] py-[0.5cqw] text-[1.5cqw] font-extrabold text-night-950 tabular-nums">
            {formatNumber(accepted.length)} {accepted.length === 1 ? "player" : "players"} joined
          </span>
          {quiz && (
            <span className="rounded-full bg-night-800 px-[1.4cqw] py-[0.5cqw] text-[1.4cqw] font-semibold text-night-200 tabular-nums">
              {plural(quiz.count, "question")} · {quiz.seconds} s each
            </span>
          )}
        </div>

        <ul className="flex max-h-[34cqh] flex-wrap gap-[0.7cqw] overflow-hidden">
          {accepted.map((p) => (
            <li
              key={p.pid}
              className="flex animate-pop items-center gap-[0.6cqw] rounded-full bg-night-850 py-[0.4cqw] pr-[1.2cqw] pl-[0.4cqw] text-[1.4cqw] font-bold ring-1 ring-white/5 motion-reduce:animate-none"
            >
              <Avatar name={p.name} className="size-[2.8cqw] rounded-full text-[1cqw]" />
              <span className="max-w-[16cqw] truncate">{p.name}</span>
            </li>
          ))}
        </ul>
        {accepted.length === 0 && <p className="text-[1.6cqw] text-night-300">Waiting for players…</p>}
      </div>
    </div>
  );
}
