import { Link } from "react-router";
import { CardGrid } from "../feed/CardGrid.js";
import { DISH_CARD_HEIGHT, DishCard } from "../feed/DishCard.js";
import { useGroupData } from "../groupData.js";
import { Icon } from "../shell/Icon.js";
import { FeedSkeleton } from "./HomePage.js";

/** Kitchen: a photo wall of the dishes friends cooked at home, newest first. */
export function KitchenPage() {
  const { session, dishes, dishesError, reloadDishes } = useGroupData();
  return (
    <div className="home-layout">
      <section className="feed" aria-label="Dishes friends cooked">
        <header className="feed-head">
          <h1>Kitchen</h1>
          <Link to="/kitchen/new" className="pill-link"><Icon name="plus" size={16} />Share a dish</Link>
        </header>

        {dishesError ? (
          <div className="state-card" role="alert">
            <p>{dishesError}</p>
            <button type="button" className="button secondary" onClick={reloadDishes}>Try again</button>
          </div>
        ) : dishes === null ? (
          <FeedSkeleton />
        ) : dishes.length === 0 ? (
          <div className="state-card">
            <p className="state-title">Share the first dish you cook</p>
            <p>Snap a photo, say how it turned out, and your friends see it here.</p>
            <div className="state-actions">
              <Link to="/kitchen/new" className="button primary dark">Share a dish</Link>
            </div>
          </div>
        ) : (
          <CardGrid
            items={dishes}
            keyOf={(dish) => dish.id}
            heightOf={() => DISH_CARD_HEIGHT}
            render={(dish) => <DishCard dish={dish} myMemberId={session.member.id} />}
          />
        )}
      </section>
    </div>
  );
}
