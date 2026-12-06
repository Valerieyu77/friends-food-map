import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { useGroupData } from "../groupData.js";
import { Avatar } from "../screens/Avatar.js";
import { AddChooser } from "./AddChooser.js";
import { GroupSwitcher } from "./GroupSwitcher.js";
import { Icon } from "./Icon.js";
import { SampleBanner } from "./SampleBanner.js";
import type { IconName } from "./Icon.js";

const SECTIONS: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Home", icon: "home" },
  { to: "/activity", label: "Activity", icon: "bell" },
  { to: "/places", label: "Places", icon: "plate" },
  { to: "/kitchen", label: "Kitchen", icon: "chef" },
  { to: "/explore", label: "Map", icon: "map" },
  { to: "/saved", label: "Saved", icon: "bookmark" },
  { to: "/group", label: "Group", icon: "users" },
];

/** Shown on the bell; more than this reads as "9+". */
const MAX_COUNT_SHOWN = 9;

const navClass = ({ isActive }: { isActive: boolean }) => (isActive ? "nav-item active" : "nav-item");

/** Left navigation on wide screens; a top bar and bottom tabs on phones. */
export function AppShell() {
  const { account, notice, newActivityCount } = useGroupData();
  const countText = newActivityCount > MAX_COUNT_SHOWN ? `${MAX_COUNT_SHOWN}+` : String(newActivityCount);
  const activityLabel = newActivityCount > 0 ? `Activity, ${newActivityCount} new` : "Activity";
  const { pathname } = useLocation();
  const [choosing, setChoosing] = useState(false);
  const closeChooser = useCallback(() => setChoosing(false), []);
  // A new page starts at its top, not where the last page was scrolled. Only the path counts, so
  // choosing a place on the Explore map (which changes ?place=) does not jump.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="shell">
      <aside className="side-nav" aria-label="Main">
        <NavLink to="/" className="brand">Friends Food Map</NavLink>
        <GroupSwitcher />
        <nav className="nav-list">
          {SECTIONS.map((section) => (
            <NavLink
              key={section.to}
              to={section.to}
              end={section.to === "/"}
              className={navClass}
              aria-label={section.to === "/activity" ? activityLabel : undefined}
            >
              <Icon name={section.icon} />
              {section.label}
              {section.to === "/activity" && newActivityCount > 0 && <span className="nav-count">{countText}</span>}
            </NavLink>
          ))}
        </nav>
        <button type="button" className="button primary nav-add" aria-haspopup="dialog" onClick={() => setChoosing(true)}>
          <Icon name="plus" size={18} />
          Add
        </button>
        <NavLink to="/profile" className={({ isActive }) => (isActive ? "nav-profile active" : "nav-profile")}>
          <Avatar name={account.user.name} avatar={account.user.avatar} size={32} />
          <span>
            <strong>{account.user.name}</strong>
            <small>Profile</small>
          </span>
        </NavLink>
      </aside>

      <header className="top-bar">
        <GroupSwitcher />
        <div className="top-bar-actions">
          <NavLink to="/activity" className="bell-link" aria-label={activityLabel}>
            <Icon name="bell" size={24} />
            {newActivityCount > 0 && <span className="bell-dot" aria-hidden="true" />}
          </NavLink>
          <NavLink to="/profile" aria-label="Profile">
            <Avatar name={account.user.name} avatar={account.user.avatar} size={34} />
          </NavLink>
        </div>
      </header>

      <main className="shell-main">
        <SampleBanner />
        <Outlet />
      </main>

      <nav className="tab-bar" aria-label="Main">
        <NavLink to="/" end className={navClass}><Icon name="home" /><span>Home</span></NavLink>
        <NavLink to="/places" className={navClass}><Icon name="plate" /><span>Places</span></NavLink>
        <button type="button" className="tab-add" aria-label="Add" aria-haspopup="dialog" onClick={() => setChoosing(true)}>
          <Icon name="plus" size={24} />
        </button>
        <NavLink to="/kitchen" className={navClass}><Icon name="chef" /><span>Kitchen</span></NavLink>
        {/* Phones reach the group page from the group menu at the top, and the full map from Home. */}
        <NavLink to="/saved" className={navClass}><Icon name="bookmark" /><span>Saved</span></NavLink>
      </nav>

      {choosing && <AddChooser onClose={closeChooser} />}
      {notice && <p className="toast" role="status">{notice}</p>}
    </div>
  );
}
