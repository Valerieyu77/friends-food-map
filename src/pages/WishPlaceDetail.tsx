import { Link, useNavigate } from "react-router";
import { stickerUrl } from "../../shared/avatars.js";
import { cuisineById } from "../../shared/cuisines.js";
import { formatMiles, milesBetween } from "../../shared/distance.js";
import { placeKindById } from "../../shared/placeKinds.js";
import { cuisineSticker, cuisineTint } from "../cuisineArt.js";
import { PhotoStrip } from "../feed/PhotoStrip.js";
import { SaveButton } from "../feed/SaveButton.js";
import { useGroupData } from "../groupData.js";
import { chatGptUrl, googleMapsUrl } from "../placeLinks.js";
import { wishPhotos } from "../saved.js";
import type { WishItem } from "../saved.js";
import { Avatar } from "../screens/Avatar.js";
import { LazyFoodMap } from "../screens/LazyFoodMap.js";
import { WebsiteLink } from "../screens/WebsiteLink.js";
import { BackButton } from "../shell/BackButton.js";
import { Icon } from "../shell/Icon.js";
import { timeAgo } from "../time.js";

/**
 * A place on the want-to-go list that nobody in the group has rated yet: who wants to go, links to read about it,
 * and where it is. Once someone rates it, its page shows the ratings instead.
 */
export function WishPlaceDetail({ wish }: { wish: WishItem }) {
  const { session, here } = useGroupData();
  const navigate = useNavigate();
  const { place } = wish;
  const kind = placeKindById(place.kind);
  const cuisine = cuisineById(place.cuisine);
  const sticker = cuisineSticker(place.cuisine);
  const spot = place.lat !== undefined && place.lon !== undefined ? { lat: place.lat, lon: place.lon } : undefined;
  const distance = spot && here ? formatMiles(milesBetween(here, spot)) : undefined;
  const photos = wishPhotos(wish);
  const mine = wish.wanters.find((item) => item.memberId === session.member.id);
  const mapLink = `/explore?place=${place.id}`;

  return (
    <div className="detail-layout">
      <div className="detail-main">
        <div
          className={photos.length > 0 ? "detail-hero" : "detail-hero tile"}
          style={photos.length > 0 ? undefined : { background: cuisineTint(place.cuisine) }}
        >
          {photos.length > 0 ? (
            <PhotoStrip urls={photos} alt={`Photo of ${place.name}`} className="detail-hero-photo" />
          ) : sticker ? (
            <img src={stickerUrl(sticker)} alt="" width={120} height={120} />
          ) : (
            <span className="detail-hero-emoji" aria-hidden="true">{kind?.emoji ?? "🍽️"}</span>
          )}
          <div className="hero-buttons">
            <BackButton look="round" />
          </div>
        </div>

        <header className="detail-header">
          <h1 className="display">{place.name}</h1>
          <p className="detail-score wish-not-yet">Nobody has been yet</p>
          <p className="meta">{[kind && `${kind.emoji} ${kind.label}`, cuisine?.label, place.city].filter(Boolean).join(" · ")}</p>
          {(place.address || distance) && (
            <p className="meta detail-where">
              {place.address}
              {place.address && distance && " · "}
              {distance && `${distance} away`}
            </p>
          )}
        </header>

        <div className="detail-actions">
          <Link to={`/add?place=${place.id}&from=saved`} className="button primary dark">
            I went — rate it
          </Link>
          <SaveButton placeId={place.id} look="button" />
          <Link to={`/places/${place.id}/edit`} className="button secondary">
            <Icon name="edit" size={16} />
            Edit
          </Link>
          {spot && (
            <Link to={mapLink} className="button secondary">
              <Icon name="pin" size={16} />
              Map
            </Link>
          )}
        </div>

        <section className="wish-read" aria-labelledby="wish-read-title">
          <h2 id="wish-read-title" className="section-title">Read about it</h2>
          <div className="wish-links">
            <WebsiteLink place={place} />
            <a href={chatGptUrl(place)} target="_blank" rel="noopener noreferrer" className="button secondary small">Ask ChatGPT</a>
            <a href={googleMapsUrl(place)} target="_blank" rel="noopener noreferrer" className="button secondary small">Google Maps</a>
          </div>
        </section>
      </div>

      <aside className="detail-side" aria-label="About this place">
        <section className="panel">
          <header className="panel-head">
            <h2>Who wants to go</h2>
          </header>
          <ul className="wish-wanters">
            {wish.wanters.map((item) => {
              const member = session.members.find((candidate) => candidate.id === item.memberId);
              const isMe = item.memberId === session.member.id;
              const name = isMe ? "You" : (member?.name ?? "A friend");
              return (
                <li key={item.memberId}>
                  <Avatar name={member?.name ?? name} avatar={member?.avatar} size={36} />
                  <span>
                    <strong>{name}</strong>
                    <small className="meta">saved it {timeAgo(item.savedAt)}</small>
                  </span>
                </li>
              );
            })}
          </ul>
          {!mine && <p className="panel-empty">Tap Want to go to add yourself.</p>}
        </section>

        {spot && (
          <section className="panel map-panel">
            <header className="panel-head">
              <h2>Where it is</h2>
              <Link to={mapLink} className="panel-link">Open map <Icon name="arrow" size={14} /></Link>
            </header>
            <div className="map-preview">
              <LazyFoodMap
                pins={[]}
                wishes={[{ place: { ...place, ...spot }, wanters: [] }]}
                here={undefined}
                selectedPlaceId={place.id}
                preview
                onSelect={() => navigate(mapLink)}
              />
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}
