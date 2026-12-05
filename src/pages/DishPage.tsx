import { Link, useNavigate, useParams } from "react-router";
import { DIFFICULTIES, cookingTime, verdictText } from "../../shared/cookedDishes.js";
import { cuisineById } from "../../shared/cuisines.js";
import { PhotoStrip } from "../feed/PhotoStrip.js";
import { DishCard } from "../feed/DishCard.js";
import { DishRecipe } from "../feed/DishRecipe.js";
import { ReactionBar } from "../feed/ReactionBar.js";
import { useGroupData } from "../groupData.js";
import { Avatar } from "../screens/Avatar.js";
import { BackButton } from "../shell/BackButton.js";
import { timeAgo } from "../time.js";

/**
 * One dish a friend cooked: its photos, how it turned out, their thoughts, who cooked it when, how to make it,
 * and friends' own versions of it.
 */
export function DishPage() {
  const { dishId } = useParams();
  const { dishes, dishesError, reloadDishes, session, removeDish, toggleDishReaction } = useGroupData();
  const navigate = useNavigate();

  if (dishesError || dishes === null) {
    return (
      <div className="page-narrow">
        <BackButton />
        {dishesError ? (
          <div className="state-card" role="alert">
            <p>{dishesError}</p>
            <button type="button" className="button secondary" onClick={reloadDishes}>Try again</button>
          </div>
        ) : (
          <div className="review-card skeleton" aria-label="Loading" />
        )}
      </div>
    );
  }

  const dish = dishes.find((candidate) => candidate.id === dishId);
  if (!dish) {
    return (
      <div className="page-narrow">
        <BackButton />
        <div className="state-card">
          <p className="state-title">Dish not found</p>
          <p>It may have been deleted by the friend who shared it.</p>
          <Link to="/kitchen" className="button primary">Back to Kitchen</Link>
        </div>
      </div>
    );
  }

  const isMine = dish.member.id === session.member.id;
  const original = dish.basedOn ? dishes.find((candidate) => candidate.id === dish.basedOn) : undefined;
  const versions = dishes.filter((candidate) => candidate.basedOn === dish.id);
  const details = [
    dish.minutes && cookingTime(dish.minutes),
    DIFFICULTIES.find((option) => option.id === dish.difficulty)?.label,
    cuisineById(dish.cuisine)?.label,
  ].filter(Boolean);

  function remove() {
    if (window.confirm(`Delete your ${dish!.name}?`)) void removeDish(dish!).then(() => navigate("/kitchen", { replace: true }));
  }

  return (
    <div className="page-narrow dish-page">
      <div className="detail-hero">
        <PhotoStrip urls={dish.photoUrls} alt={dish.name} className="detail-hero-photo" />
        <div className="hero-buttons">
          <BackButton look="round" />
        </div>
      </div>

      <header className="detail-header">
        <h1 className="display">{dish.name}</h1>
        <p className="detail-score dish-overall">{verdictText(dish.verdict)}</p>
        {details.length > 0 && <p className="meta">{details.join(" · ")}</p>}
        {original && (
          <p className="meta dish-based-on">
            A version of <Link to={`/kitchen/${original.id}`}>{original.member.id === session.member.id ? "your" : `${original.member.name}'s`} {original.name}</Link>
          </p>
        )}
      </header>

      {dish.note && <p className="dish-note">“{dish.note}”</p>}

      <ReactionBar reactions={dish.reactions} isMine={isMine} onToggle={(reaction) => toggleDishReaction(dish, reaction)} />

      <p className="dish-cook">
        <Avatar name={dish.member.name} avatar={dish.member.avatar} size={32} />
        <span>
          <strong>{isMine ? "You" : dish.member.name}</strong> cooked this · {timeAgo(dish.createdAt)}
        </span>
      </p>

      <DishRecipe key={dish.id} dish={dish} />

      {!isMine && (
        <Link to={`/kitchen/new?basedOn=${dish.id}`} className="button secondary dish-made-too">🍳 I made it too</Link>
      )}

      {versions.length > 0 && (
        <section aria-labelledby="dish-versions-title">
          <h2 id="dish-versions-title" className="section-title">Friends' versions</h2>
          <div className="dish-versions">
            {versions.map((version) => <DishCard key={version.id} dish={version} myMemberId={session.member.id} />)}
          </div>
        </section>
      )}

      {isMine && (
        <button type="button" className="text-action subtle dish-delete" onClick={remove}>Delete this dish</button>
      )}
    </div>
  );
}
