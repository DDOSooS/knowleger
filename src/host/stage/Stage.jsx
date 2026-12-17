import LobbyStage from "./LobbyStage.jsx";
import GetReadyStage from "./GetReadyStage.jsx";
import QuestionStage from "./QuestionStage.jsx";
import Top3Stage from "./Top3Stage.jsx";
import PodiumStage from "./PodiumStage.jsx";

/**
 * What the projector shows (H1, H4 to H8). Sizes use container units (cqw, cqh), so
 * the same stage fills a projector in Present mode or fits in a card as a preview.
 * The stage only displays; the controls are on the dashboard.
 */
export default function Stage({ view, className = "" }) {
  let stage;
  switch (view.phase) {
    case "get_ready":
      stage = <GetReadyStage view={view} />;
      break;
    case "question":
    case "reveal":
      stage = <QuestionStage view={view} />;
      break;
    case "top3":
      stage = <Top3Stage view={view} />;
      break;
    case "podium":
      stage = <PodiumStage view={view} />;
      break;
    default:
      stage = <LobbyStage view={view} />;
  }
  return (
    <div className={`relative isolate overflow-hidden bg-night-950 text-white [container-type:size] ${className}`}>
      <div
        className="pointer-events-none absolute -top-[30cqh] left-1/2 -z-10 h-[90cqh] w-[90cqw] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,rgba(82,221,140,0.13),transparent_62%)]"
        aria-hidden="true"
      />
      <div className="flex h-full flex-col px-[3.2cqw] py-[2.6cqw]">{stage}</div>
    </div>
  );
}
