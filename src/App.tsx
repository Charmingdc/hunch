import { useRef } from "react";
import { useHunch, type Screen } from "./state/HunchContext";
import { AgentScreen } from "./components/AgentScreen";
import { FeedScreen } from "./components/FeedScreen";
import { SettingsScreen } from "./components/SettingsScreen";
import { DetailOverlay } from "./components/DetailOverlay";
import { IconAgent, IconFeed, IconSettings } from "./components/Icons";

const TABS: { id: Screen; label: string; Icon: typeof IconAgent }[] = [
  { id: "agent", label: "Agent", Icon: IconAgent },
  { id: "feed", label: "Discoveries", Icon: IconFeed },
  { id: "settings", label: "Settings", Icon: IconSettings },
];

export default function App() {
  const { screen, setScreen, prefs, discoveries, detailId } = useHunch();
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);

  const unreadCount = discoveries.filter((d) => !prefs.dismissedDiscoveries.includes(d.id) && !prefs.seenDiscoveries.includes(d.id)).length;

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY, t: Date.now() };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || detailId) return;
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, .segmented, .keyword-rail")) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && screen === "agent") setScreen("feed");
    if (dx > 0 && screen === "feed") setScreen("agent");
  };

  return (
    <div className="app">
      <div className="frame">
        <main className="viewport" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <div key={screen} className="screen-transition">
            {screen === "agent" && <AgentScreen />}
            {screen === "feed" && <FeedScreen />}
            {screen === "settings" && <SettingsScreen />}
          </div>
        </main>

        <nav className="tabbar" aria-label="Main navigation">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} className={`tab ${screen === id ? "tab-on" : ""}`} onClick={() => setScreen(id)} aria-current={screen === id ? "page" : undefined}>
              <span className="tab-icon-wrap">
                <Icon size={22} />
                {id === "feed" && unreadCount > 0 && <span className="tab-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>}
              </span>
              <span className="tab-label">{label}</span>
            </button>
          ))}
        </nav>
      </div>
      {detailId && <DetailOverlay />}
    </div>
  );
}
