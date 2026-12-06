import { Link } from "react-router";
import { verdictText } from "../../shared/cookedDishes.js";
import type { CookedDish } from "../../shared/cookedDishes.js";
import { cuisineTint } from "../cuisineArt.js";
import { Avatar } from "../screens/Avatar.js";
import { timeAgo } from "../time.js";
import { ArtPicture, PHOTO_CARD_HEIGHT } from "./PickCard.js";
import { ReactionFaces } from "./ReactionFaces.js";

/** About how tall a dish card is, so the grid can put the next one under the shorter column. */
export const DISH_CARD_HEIGHT = PHOTO_CARD_HEIGHT;

/**
 * A dish someone cooked, as a card: its first photo, how it turned out, its name and who cooked it. Opens the dish's page.
 * `labeled` marks it as home cooked, for Home, where it sits among restaurant ratings.
 */
export function DishCard({ dish, myMemberId, labeled = false }: { dish: CookedDish; myMemberId: string; labeled?: boolean }) {
  const cook = dish.member.id === myMemberId ? "You" : dish.member.name;
  return (
    <Link to={`/kitchen/${dish.id}`} className="pick-card">
      <div className="pick-art dish-art" style={{ background: cuisineTint(dish.cuisine) }}>
        <ArtPicture photo={dish.photoUrls[0]} photoAlt={`${dish.member.name}'s ${dish.name}`} cuisine={dish.cuisine} fallbackEmoji="🍳" />
        <span className="verdict-badge">{verdictText(dish.verdict)}</span>
        {labeled && <span className="news-badge">Home cooked</span>}
      </div>
      <div className="pick-text">
        <strong>{dish.name}</strong>
        <span className="pick-by">
          <Avatar name={dish.member.name} avatar={dish.member.avatar} size={20} />
          <span className="pick-by-name">{cook}</span>
          <span>· {timeAgo(dish.createdAt)}</span>
        </span>
        <ReactionFaces reactions={dish.reactions} myMemberId={myMemberId} />
      </div>
    </Link>
  );
}
